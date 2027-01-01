import { createEffect, createSignal, on, onCleanup } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import { parseChart, type Chart } from '../game/chart';
import { withPitchHints } from '../game/pitchHints';
import { openRoom, type ConnectedPhone, type Room, type RoomStatus } from '../shared/connection';
import { announceTv } from '../shared/discovery';
import type { Library } from '../shared/createLibrary';
import { ROOM_CODE_LENGTH, storedId } from '../shared/ids';
import { deviceLanguage, language, setLanguage, t, type AppLanguage } from '../shared/language';
import { isImported } from '../shared/library';
import { chooseMotion, motion, motionChoice, startLow } from '../shared/motion';
import { deviceModel, deviceName, isComputer } from '../shared/names';
import { DRUM_ROLL_MS, initialTvState, type HostControls, type HostMessage, type MicrophoneStatus, type NewTurn, type Person, type PhoneMessage, type TvState, type VideoError, type VoiceLevel } from '../shared/protocol';
import { STORAGE_KEYS } from '../shared/storageKeys';
import { createCast } from './cast';
import type { Effects } from './effects';
import { createPairing } from './pairing';
import { createReactions } from './Reactions';
import { readGame, saveGame, type QueuedTurn, type SavedTurn } from './savedGame';
import { createSinging } from './singing';
import { createVideoPlayer, PLAYER_FAILED, type VideoPlayer } from './youtube';

const TICK_MS = 1000;
const JOIN_NOTICE_MS = 6000;
const CALIBRATION_NOTICE_MS = 7000;
/** The browser's player can fail in the middle of a song and work again after loading the video once more. */
const MAX_RETRIES = 3;
const RETRY_STEP_MS = 2000;
/** Failures further apart than this are not counted together. */
const CALM_MS = 60000;
/** Browsers that YouTube does not trust only get this much of each video. TV Bro is one, because it pretends to be Chrome on a tablet. */
const CUT_SECONDS = 60;
const CUT_MARGIN = 1.5;
/** The voices already play as loud as they can without distortion, so the music makes room for them: 6 and 12 dB. */
const MUSIC_VOLUME: Record<VoiceLevel, number> = { off: 100, normal: 100, high: 50, max: 25 };

function browserName() {
  const match = navigator.userAgent.match(/(?:Chrome|Firefox|Version)\/[\d.]+/);
  const tv = navigator.userAgent.match(/Tizen [\d.]+|Web0S|Android [\d.]+|CrKey/);
  return [match?.[0] ?? navigator.userAgent, tv?.[0]].filter(Boolean).join(', ');
}

/** Some TVs, and browsers that already know the site, allow sound without a press. */
function onSoundAllowed(callback: () => void) {
  if (!('AudioContext' in window)) return;
  const context = new AudioContext();
  context.onstatechange = () => {
    if (context.state !== 'running') return;
    context.onstatechange = null;
    context.close();
    callback();
  };
}

const readRoomCode = () => storedId(STORAGE_KEYS.roomCode, ROOM_CODE_LENGTH);

/** The karaoke itself: the room, the current song, the queue and the scores. The TV owns all of it, and phones only send requests. */
export function createSession(library: Library) {
  const onComputer = isComputer(navigator.userAgent);
  if (!onComputer) startLow();
  const [roomId, setRoomId] = createSignal(readRoomCode());
  const pairing = createPairing();
  const [savedTvName, setSavedTvName] = createSignal(localStorage.getItem(STORAGE_KEYS.tvName));
  const [model, setModel] = createSignal('');
  deviceModel().then(setModel);
  const tvName = () => savedTvName() || deviceName(navigator.userAgent, model(), roomId(), deviceLanguage);
  const tvInfo = () => ({ name: tvName(), origin: location.origin });
  const [status, setStatus] = createSignal<RoomStatus>('connecting');
  const [phones, setPhones] = createSignal<ConnectedPhone[]>([]);
  const [justJoined, setJustJoined] = createSignal<string[]>([]);
  const [host, setHost] = createSignal(localStorage.getItem(STORAGE_KEYS.host));
  /** Kept after the host leaves, so the room does not change language when their phone locks. */
  const [hostLanguage, setHostLanguage] = createSignal(localStorage.getItem(STORAGE_KEYS.hostLanguage) as AppLanguage | null);
  /** Picked in the settings, over the one of the host. */
  const [chosenLanguage, setChosenLanguage] = createSignal(localStorage.getItem(STORAGE_KEYS.language) as AppLanguage | null);
  createEffect(() => {
    const spoken = phones().find(({ id }) => id === host())?.language;
    if (!spoken) return;
    localStorage.setItem(STORAGE_KEYS.hostLanguage, spoken);
    setHostLanguage(spoken);
  });
  createEffect(() => setLanguage(chosenLanguage() ?? hostLanguage() ?? deviceLanguage));
  const [chart, setChart] = createSignal<Chart | null>(null);
  const [soundReady, setSoundReady] = createSignal(false);
  const [videoVisible, setVideoVisible] = createSignal(false);
  /** The page was reloaded while paused, or the video failed too many times: it does not load until someone continues. */
  const [parked, setParked] = createSignal(false);
  const [state, setState] = createStore<TvState>({
    ...initialTvState(),
    light: (localStorage.getItem(STORAGE_KEYS.light) ?? (onComputer ? 'high' : 'low')) === 'low',
    // Not with the saved game, which is lost when the TV's browser closes: the voices would go silent for no visible reason
    voiceLevel: (localStorage.getItem(STORAGE_KEYS.voiceLevel) as VoiceLevel | null) ?? 'off',
    diagnostics: {
      ...initialTvState().diagnostics,
      browser: browserName(),
      screen: `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}`,
    },
  });

  createEffect(() => setState('graphics', { choice: motionChoice(), level: motion() }));

  const needsPress = () => state.error === 'needsPress';

  let player: VideoPlayer | undefined;
  let playerError: VideoError | null = null;
  let failures = 0;
  let failedAt = -Infinity;
  let loadedUntil = 0;
  let cutByYouTube = false;
  let room: Room | undefined;
  let current: NewTurn | undefined;
  let queue: QueuedTurn[] = [];
  let nextTurnId = 0;

  /** Phones that have joined this session. The position is the number the others know them by. */
  const members: string[] = [];
  const cast = createCast(() => phones().map(({ id }) => id));
  const { colorOf } = cast;
  const voices = createSinging(() => player?.videoTime(), colorOf);
  /** Includes people who already left, for the results. */
  const names = new Map<string, string>();
  const namesOf = (singers: number[]) => singers.map((id) => names.get(members[id]) ?? '');

  const { reactions, react } = createReactions((phoneId) => names.get(phoneId) ?? '', colorOf);

  /** By phone. Apart from `state`, because whoever knows a phone's id can control the karaoke. */
  const [microphones, setMicrophones] = createStore<Record<string, MicrophoneStatus>>({});
  /** The people of this turn who are not singing, because their microphone is not open. */
  const [missing, setMissing] = createStore<{ name: string; color: string; microphone: MicrophoneStatus }[]>([]);

  const people = (): Person[] =>
    phones().map(({ id, name }) => ({ id: members.indexOf(id), name, color: colorOf(id), isHost: id === host() }));

  const broadcast = () => {
    const singerIds = voices.views().map((singer) => singer.phoneId);
    for (const { id } of phones()) {
      const position = singerIds.indexOf(id);
      room?.send(id, {
        type: 'state',
        isHost: id === host(),
        language: language(),
        people: people(),
        color: colorOf(id),
        freeColors: cast.freeFor(id),
        me: state.singers[position] ?? null,
        award: state.awards[position] ?? null,
        canSing: !current?.singers.length || current.singers.includes(members.indexOf(id)),
        state: { ...state },
      });
    }
  };

  const updateSingers = () => {
    setMicrophones(reconcile(Object.fromEntries(phones().map(({ id }) => [id, voices.microphoneOf(id)]))));
    const singing = voices.active().map(({ phoneId }) => phoneId);
    const absent = (current?.singers ?? []).map((id) => members[id]).filter((id) => !singing.includes(id));
    setMissing(reconcile(absent.map((id) => ({ name: names.get(id) ?? '', color: colorOf(id), microphone: voices.microphoneOf(id) }))));
    setState('singers', reconcile(voices.views().map(({ phoneId, ...singer }) => ({ ...singer, name: names.get(phoneId) ?? '' }))));
    broadcast();
  };

  const updatePhones = (connected: ConnectedPhone[]) => {
    for (const { id } of phones()) if (!connected.some((phone) => phone.id === id)) voices.closeMicrophone(id);
    // A locked phone reconnects when it is opened again: only its first arrival is announced
    const arrived = connected.map(({ id }) => id).filter((id) => !members.includes(id));
    members.push(...arrived);
    for (const { id, name, favorite } of connected) {
      names.set(id, name);
      if (!phones().some((phone) => phone.id === id)) cast.arrive(id, favorite);
    }
    setPhones(connected);
    updateSingers();
    for (const id of arrived) {
      setJustJoined((ids) => [...ids, id]);
      setTimeout(() => setJustJoined((ids) => ids.filter((other) => other !== id)), JOIN_NOTICE_MS);
    }
  };

  const sendSongs = (phoneId: string) => room?.send(phoneId, { type: 'songs', songs: library.own().map(({ song }) => song) });
  createEffect(on(library.own, () => host() && sendSongs(host()!), { defer: true }));

  const giveControl = (phoneId: string) => {
    sendSongs(phoneId);
    localStorage.setItem(STORAGE_KEYS.host, phoneId);
    setHost(phoneId);
    broadcast();
  };

  const refresh = () => {
    if (player && state.song) {
      const position = player.position();
      // It goes back to 0 when the video fails
      loadedUntil = player.loadedUntil() || loadedUntil;
      // Before it starts, YouTube reports 0, which would erase the point to resume from
      setState(videoVisible() ? position : { playing: position.playing });
    }
    updateSingers();
  };

  /** If YouTube has not loaded yet, `start` loads the video once it is ready. */
  const startVideo = () => {
    setParked(false);
    loadedUntil = 0;
    player?.load(state.song!.youtube_video_id, state.time);
  };

  const setLight = (on: boolean) => {
    localStorage.setItem(STORAGE_KEYS.light, on ? 'low' : 'high');
    setState('light', on);
  };

  const recoverVideo = () => {
    const now = performance.now();
    failures = now - failedAt > CALM_MS ? 1 : failures + 1;
    failedAt = now;
    setState('diagnostics', 'videoFailures', (count) => count + 1);
    setVideoVisible(false);
    cutByYouTube ||= state.duration > CUT_SECONDS + CUT_MARGIN && Math.abs(loadedUntil - CUT_SECONDS) < CUT_MARGIN;
    if (cutByYouTube) {
      // Loading it again would stop at the same second
      setParked(true);
      setState('error', 'cutByYouTube');
      return refresh();
    }
    if (!state.light) setLight(true);
    if (failures > MAX_RETRIES) {
      failures = 0;
      setParked(true);
      setState('error', PLAYER_FAILED);
    } else {
      const turn = current;
      setTimeout(() => current === turn && startVideo(), (failures - 1) * RETRY_STEP_MS);
    }
    refresh();
  };

  const startTurn = (turn: NewTurn, resumed?: SavedTurn) => {
    current = turn;
    const chart = turn.chart ? parseChart(turn.chart) : null;
    const parsed = chart && turn.song.pitch_hints ? withPitchHints(chart, turn.song.pitch_hints) : chart;
    voices.setShift(turn.shift);
    voices.start(parsed, turn.singers.map((id) => members[id]), resumed);
    if (resumed?.finished) voices.finish();
    setVideoVisible(false);
    setParked(resumed?.paused ?? false);
    setChart(parsed);
    setState({
      song: turn.song,
      shift: turn.shift,
      hasChart: parsed !== null,
      invited: namesOf(turn.singers),
      awards: resumed?.awards ?? [],
      finished: resumed?.finished ?? false,
      revealed: resumed?.finished ?? false,
      error: playerError,
      playing: false,
      time: resumed?.time ?? 0,
      duration: resumed?.duration ?? 0,
    });
    if (!resumed) startVideo();
    updateSingers();
  };

  const exitSong = () => {
    player?.stop();
    current = undefined;
    voices.start(null);
    setVideoVisible(false);
    setParked(false);
    setChart(null);
    setState({
      song: null, hasChart: false, invited: [], awards: [], finished: false, revealed: false, error: null, playing: false, time: 0, duration: 0,
    });
    updateSingers();
  };

  const changeQueue = (next: QueuedTurn[]) => {
    queue = next;
    setState('turns', reconcile(queue.map(({ id, song, names }) => ({ id, song, singers: names }))));
    broadcast();
  };

  const nextTurn = () => {
    const [turn, ...rest] = queue;
    if (!turn) return exitSong();
    startTurn(turn);
    changeQueue(rest);
  };

  /** The current turn plus what changed since it started: the lyrics shift and the title YouTube gave. */
  const currentTurn = (): NewTurn => ({ ...current!, song: { ...state.song! }, shift: state.shift });

  const play = () => {
    if (state.finished) startTurn(currentTurn());
    else if (parked()) {
      setState('error', playerError);
      startVideo();
    } else player?.play();
  };
  const togglePlay = () => (state.playing ? player?.pause() : play());

  const finishSong = () => {
    voices.finish();
    if (!chart() || !voices.views().length) return nextTurn();
    setVideoVisible(false);
    // Someone who closed their microphone comes back for the results, and can be the winner
    updateSingers();
    setState({ finished: true, playing: false, awards: voices.awards() });
    broadcast();
    const turn = current;
    setTimeout(() => {
      if (current !== turn) return;
      setState('revealed', true);
      broadcast();
    }, DRUM_ROLL_MS);
  };

  const save = () =>
    saveGame({
      members: members.map((id) => ({ id, name: names.get(id)!, color: colorOf(id) })),
      queue,
      effects: state.effects,
      current: state.song && {
        turn: currentTurn(),
        time: videoVisible() ? voices.resumeAt(state.time) : state.time,
        duration: state.duration,
        paused: parked() || (videoVisible() && !state.playing),
        finished: state.finished,
        awards: state.awards,
        singers: voices.saved(),
      },
    });

  const restore = () => {
    const game = readGame();
    if (!game) return;
    for (const { id, name, color } of game.members) {
      members.push(id);
      names.set(id, name);
      cast.give(id, color);
    }
    nextTurnId = Math.max(-1, ...game.queue.map(({ id }) => id)) + 1;
    setState('effects', game.effects);
    changeQueue(game.queue);
    if (game.current) startTurn(game.current.turn, game.current);
  };

  const showCalibration = (notice: string | null) => {
    setState('calibration', notice);
    broadcast();
  };

  const measureDelays = async () => {
    if (!soundReady()) return t().microphoneDelay.pressFirst;
    if (!state.singers.length) return t().microphoneDelay.openFirst;
    showCalibration(t().microphoneDelay.measuring);
    const results = await voices.calibrate();
    return Array.from(results, ([phoneId, delay]) => {
      const name = names.get(phoneId) ?? t().microphoneDelay.unnamed;
      return delay === null ? t().microphoneDelay.unheard(name) : t().microphoneDelay.measured(name, delay);
    }).join(' ');
  };

  const calibrate = async () => {
    if (state.calibration) return;
    player?.pause();
    showCalibration(await measureDelays());
    setTimeout(() => showCalibration(null), CALIBRATION_NOTICE_MS);
  };

  const setMusicVolume = () => {
    player?.setVolume(MUSIC_VOLUME[state.voiceLevel]);
    voices.musicChanged();
  };
  createEffect(on(() => state.voiceLevel, setMusicVolume));

  const speakers = new Map<RTCRtpReceiver, HTMLAudioElement>();
  /** Repeated on every tick: browsers reject them until someone presses OK, and do not say when that changes. */
  const playSpeakers = () => {
    for (const speaker of speakers.values()) if (speaker.paused) speaker.play().catch(() => {});
  };
  const playVoice = (receiver: RTCRtpReceiver) => {
    const speaker = new Audio();
    speaker.srcObject = new MediaStream([receiver.track]);
    speakers.set(receiver, speaker);
    playSpeakers();
    return () => {
      speaker.srcObject = null;
      speakers.delete(receiver);
    };
  };

  const connect = () => {
    room = openRoom(
      roomId(),
      { onStatus: setStatus, onMessage: handleMessage, onPhones: updatePhones, authorize: pairing.authorize, playVoice },
      tvInfo,
    );
  };

  // Without reloading the page: the browser would ask for another press to allow sound
  const endSession = () => {
    room?.end();
    updatePhones([]);
    if (state.song) exitSong();
    changeQueue([]);
    localStorage.removeItem(STORAGE_KEYS.voiceLevel);
    setState('voiceLevel', 'off');
    localStorage.removeItem(STORAGE_KEYS.language);
    setChosenLanguage(null);
    localStorage.removeItem(STORAGE_KEYS.hostLanguage);
    setHostLanguage(null);
    members.length = 0;
    names.clear();
    cast.clear();
    save();
    localStorage.removeItem(STORAGE_KEYS.host);
    setHost(null);
    localStorage.removeItem(STORAGE_KEYS.roomCode);
    setRoomId(readRoomCode());
    pairing.reset();
    connect();
  };

  const handleMessage = (phoneId: string, message: PhoneMessage) => {
    switch (message.type) {
      case 'ping':
        return room?.send(phoneId, { type: 'pong', sentAt: message.sentAt, tvTime: performance.now() });
      case 'hello':
        if (!host()) return giveControl(phoneId);
        if (phoneId === host()) sendSongs(phoneId);
        return broadcast();
      case 'takeControl':
        if (!phones().some(({ id }) => id === host())) giveControl(phoneId);
        return;
      case 'character':
        cast.choose(phoneId, message.color);
        // Open microphones keep their color until the next start, which only a song needs
        if (!state.song) voices.start(null);
        return updateSingers();
      case 'voice':
        return voices.hear(phoneId, message);
      case 'microphone':
        if (message.open) voices.openMicrophone(phoneId);
        else voices.closeMicrophone(phoneId, message.problem);
        return updateSingers();
      case 'power':
        voices.usePower(phoneId);
        return updateSingers();
      case 'reaction':
        return react(phoneId, message.index);
      default:
        if (phoneId === host()) handleHostMessage(message);
    }
  };

  const handleHostMessage = (message: HostMessage) => {
    switch (message.type) {
      case 'addTurn': {
        const { type, now, ...sent } = message;
        const turn = isImported(sent.song) ? { ...sent, chart: library.own().find(({ song }) => song.id === sent.song.id)?.text ?? null } : sent;
        if (now) return startTurn(turn);
        return changeQueue([...queue, { ...turn, id: nextTurnId++, names: namesOf(turn.singers) }]);
      }
      case 'moveTurn': {
        const turn = queue.find(({ id }) => id === message.id);
        if (!turn) return;
        const others = queue.filter((other) => other !== turn);
        return changeQueue([...others.slice(0, message.to), turn, ...others.slice(message.to)]);
      }
      case 'removeTurn':
        return changeQueue(queue.filter(({ id }) => id !== message.id));
      case 'next':
        return nextTurn();
      case 'exit':
        return exitSong();
      case 'calibrate':
        return void calibrate();
      case 'handOver': {
        const next = phones().find(({ id }) => id === members[message.to]);
        if (next) giveControl(next.id);
        return;
      }
      case 'addSongs':
        return library.add(message.songs);
      case 'clearSongs':
        return library.clearImported();
      case 'end':
        return endSession();
      case 'play':
        play();
        break;
      case 'pause':
        player?.pause();
        break;
      case 'seek':
        if (!parked()) player?.seekTo(message.time);
        setState('time', message.time);
        break;
      case 'shift':
        voices.setShift(message.ms);
        setState('shift', message.ms);
        break;
      case 'effects':
        setState('effects', message.level);
        break;
      case 'graphics':
        chooseMotion(message.choice);
        break;
      case 'light':
        setLight(message.on);
        break;
      case 'voiceLevel':
        localStorage.setItem(STORAGE_KEYS.voiceLevel, message.level);
        setState('voiceLevel', message.level);
        break;
      case 'language':
        localStorage.setItem(STORAGE_KEYS.language, message.language);
        setChosenLanguage(message.language);
        break;
    }
    broadcast();
  };

  /** Restores the saved game and opens the room. Must run inside a component. */
  const start = (videoElement: HTMLElement, effects: Effects) => {
    setState('diagnostics', 'gpu', effects.gpu);
    restore();
    connect();
    onCleanup(announceTv(() => ({ roomId: roomId(), ...tvInfo() })));
    const ticker = setInterval(() => {
      playSpeakers();
      // A paused singer keeps their speaker, but sends nothing
      const received = Array.from(speakers).filter(([receiver]) => receiver.getSynchronizationSources().length);
      const loudest = Math.max(...received.map(([receiver]) => receiver.getSynchronizationSources()[0].audioLevel ?? 0));
      setState('diagnostics', {
        ...effects.takeStats(),
        quality: player?.quality() ?? '',
        voicesReceived: received.length,
        voicesPlaying: received.filter(([, speaker]) => !speaker.paused).length,
        voicesDb: loudest > 0 ? Math.round(20 * Math.log10(loudest)) : null,
      });
      if (needsPress()) player?.retryWithPress();
      refresh();
      save();
    }, TICK_MS);
    onCleanup(() => {
      clearInterval(ticker);
      room?.close();
    });

    onSoundAllowed(() => setSoundReady(true));

    const showError = (error: VideoError) => {
      setVideoVisible(false);
      setState('error', error);
      refresh();
    };
    createVideoPlayer(videoElement, {
      onError(error) {
        if (error === PLAYER_FAILED) recoverVideo();
        else showError(error);
      },
      onBlocked() {
        setSoundReady(false);
        showError('needsPress');
      },
      onStalled: () => showError(!soundReady() ? 'needsPress' : cutByYouTube ? 'cutByYouTube' : 'stalled'),
      onPlaying(video) {
        setSoundReady(true);
        setVideoVisible(true);
        // YouTube remembers the volume of another day
        setMusicVolume();
        if (!state.song?.id) setState('song', (song) => song && { ...song, title: video.title, artist: video.author });
        setState('error', null);
        refresh();
      },
      onChange: refresh,
      onEnded: finishSong,
    }).then(
      (created) => {
        player = created;
        if (state.song && !state.finished && !parked()) startVideo();
      },
      () => setState('error', (playerError = 'noYouTube')),
    );
  };

  return {
    state,
    roomId,
    tvName,
    /** An empty name brings back the one of the device. */
    renameTv(name: string) {
      localStorage.setItem(STORAGE_KEYS.tvName, name.trim());
      setSavedTvName(name.trim());
    },
    pin: pairing.pin,
    status,
    phones,
    people,
    colorOf,
    justJoined,
    microphones,
    missing,
    host,
    chart,
    voices,
    reactions,
    soundReady,
    /** The browser blocked the video until someone presses OK. */
    needsPress,
    /** The video is on screen. YouTube draws its own buttons over it when paused, so it is covered then. */
    singing: () => videoVisible() && state.playing,
    /** The video has started, or waits for someone to continue it. */
    videoReady: () => videoVisible() || parked(),
    start,
    /** Whoever is at the TV can do the same as the host, even before any phone joins. */
    controls: { tv: { isHost: true, state }, send: handleHostMessage } satisfies HostControls,
    giveControl,
    updateSingers,
    nextTurn,
    exitSong,
    togglePlay,
    /** Most browsers only allow video with sound after a press on the TV itself. */
    unlockSound() {
      setSoundReady(true);
    },
    /** Plays the song that was waiting for sound. */
    resume() {
      if (state.song && !state.finished) play();
    },
  };
}
export type Session = ReturnType<typeof createSession>;
