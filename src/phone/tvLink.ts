import { createEffect, createSignal, on, onCleanup } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import type { Song } from '../game/songs';
import { joinRoom } from '../shared/connection';
import { deviceLanguage, setLanguage } from '../shared/language';
import { initialTvState, type PhoneMessage, type PhoneView, type TvInfo, type TvState } from '../shared/protocol';
import { STORAGE_KEYS } from '../shared/storageKeys';
import { favorite, pairToken, phoneId, phoneName, saveFavorite, savePairToken, savePhoneName } from './identity';
import { JOIN_HASH } from './Join';
import { createMicrophone } from './microphone';

const FAREWELL_MS = 300;
const PING_MS = 2000;
const CLOCK_SAMPLES = 8;

/** This phone's end of the room: what the TV reports, the microphone, and the messages back. */
export function createTvLink(roomId: string, onJoined: (state: TvState) => void) {
  const [connected, setConnected] = createSignal(false);
  const [joined, setJoined] = createSignal(false);
  const [ended, setEnded] = createSignal(false);
  const [locked, setLocked] = createSignal(false);
  const [tvInfo, setTvInfo] = createSignal<TvInfo>();
  const [pinCheck, setPinCheck] = createSignal<'idle' | 'checking' | 'wrong'>('idle');
  const [roundTrip, setRoundTrip] = createSignal<number | null>(null);
  const [tv, setTv] = createStore<PhoneView>({
    isHost: false,
    language: deviceLanguage,
    people: [],
    color: '#fff',
    freeColors: [],
    me: null,
    award: null,
    canSing: true,
    state: initialTvState(),
  });
  const [songs, setSongs] = createSignal<Song[] | null>(null);
  let clocks: { roundTrip: number; offset: number }[] = [];

  const id = phoneId();
  const [token, setToken] = createSignal(pairToken(roomId));
  const room = joinRoom(roomId, id, phoneName, favorite, token, {
    onConnected(isConnected) {
      setConnected(isConnected);
      if (!isConnected) return setSongs(null);
      setPinCheck('idle');
      // If the TV was reloaded, its clock started from zero
      clocks = [];
      ping();
      sendMicrophone();
    },
    onMessage(message) {
      switch (message.type) {
        case 'ended':
          return end();
        case 'locked':
          setTvInfo(message.tv);
          if (message.wrongPin) setPinCheck('wrong');
          return setLocked(true);
        case 'songs':
          return setSongs(message.songs);
        case 'paired':
          savePairToken(roomId, message.token);
          return setToken(message.token);
        case 'pong': {
          const now = performance.now();
          const elapsed = now - message.sentAt;
          clocks = [...clocks.slice(1 - CLOCK_SAMPLES), { roundTrip: elapsed, offset: message.tvTime + elapsed / 2 - now }];
          return setRoundTrip(Math.round(elapsed));
        }
        case 'state': {
          const { type, ...view } = message;
          if (!joined()) {
            localStorage.setItem(STORAGE_KEYS.lastRoom, roomId);
            onJoined(view.state);
          }
          // The TV ignores everything sent before the PIN, and the microphone may have been open since before
          if (locked()) sendMicrophone();
          setLanguage(view.language);
          setTv(reconcile(view));
          setJoined(true);
          setLocked(false);
          room.shareVoice(tv.state.voiceLevel !== 'off' && tv.state.playing && tv.me ? microphone.voice() : undefined);
        }
      }
    },
  });
  const send = (message: PhoneMessage) => room.send(message);
  const ping = () => send({ type: 'ping', sentAt: performance.now() });
  const pinger = setInterval(ping, PING_MS);

  const microphone = createMicrophone(({ time, ...sound }) => {
    if (!clocks.length) return;
    // The fastest reply gives the best comparison between the phone's clock and the TV's
    const { offset } = clocks.reduce((best, sample) => (sample.roundTrip < best.roundTrip ? sample : best));
    send({ type: 'voice', time: time + offset, ...sound });
  });
  const sendMicrophone = () => send({ type: 'microphone', open: microphone.open(), problem: microphone.problem() });
  createEffect(on([microphone.open, microphone.problem], sendMicrophone, { defer: true }));

  const disconnect = () => {
    clearInterval(pinger);
    room.close();
  };
  onCleanup(disconnect);

  const end = () => {
    disconnect();
    microphone.close();
    localStorage.removeItem(STORAGE_KEYS.lastRoom);
    setEnded(true);
  };

  return {
    tv,
    /** The imported songs that the TV holds, or null until it says so. It only tells the host. */
    songs,
    microphone,
    roundTrip,
    send,
    status: () => {
      if (ended()) return 'ended';
      if (!connected()) return 'searching';
      if (locked()) return 'locked';
      return joined() ? 'connected' : 'searching';
    },
    tvInfo,
    pinCheck,
    /** Goes back to the list of TVs, after giving control to the person `next`. */
    leave(next?: number) {
      if (next !== undefined) send({ type: 'handOver', to: next });
      microphone.close();
      // Closing right away would drop messages not sent yet
      setTimeout(() => {
        disconnect();
        location.hash = JOIN_HASH;
      }, FAREWELL_MS);
    },
    pair(name: string, pin: string) {
      savePhoneName(name);
      setPinCheck('checking');
      send({ type: 'hello', phoneId: id, name: phoneName(), language: deviceLanguage, favorite: favorite(), pin, token: token() });
    },
    /** This phone's singer while their song is playing. */
    performer: () => (tv.state.hasChart && tv.state.playing ? tv.me : null),
    rename(name: string) {
      savePhoneName(name);
      send({ type: 'hello', phoneId: id, name: phoneName(), language: deviceLanguage, token: token() });
    },
    chooseCharacter(color: string) {
      saveFavorite(color);
      send({ type: 'character', color });
    },
    // These two show the change right away, without waiting for the TV
    seek(time: number) {
      setTv('state', 'time', time);
      send({ type: 'seek', time });
    },
    shiftLyrics(ms: number) {
      setTv('state', 'shift', ms);
      send({ type: 'shift', ms });
    },
  };
}
export type TvLink = ReturnType<typeof createTvLink>;
