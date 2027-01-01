import Peer, { type DataConnection } from 'peerjs';
import { makeToken, NAME_LENGTH, storedId, TOKEN_LENGTH } from './ids';
import { deviceLanguage, type AppLanguage } from './language';
import type { PhoneMessage, TvInfo, TvMessage } from './protocol';
import { STORAGE_KEYS } from './storageKeys';

const RETRY_MS = 3000;
const SILENCE_MS = 8000;
const FAREWELL_MS = 1000;
const ATTEMPT_MS = 2000;
/** Adds the voice to the connection that is already open, so it does not need the pairing service. */
type VoiceOffer = { type: 'voiceOffer'; sdp: string };
type VoiceAnswer = { type: 'voiceAnswer'; sdp: string };

const peerIdFor = (roomId: string) => `kory-karaoke-${roomId}`;

/** `elsewhere`: another tab of this browser holds the room. */
export type RoomStatus = 'connecting' | 'ready' | 'elsewhere' | 'unsupported';

export type ConnectedPhone = { id: string; name: string; language: AppLanguage; favorite?: string };

export type Room = {
  send(phoneId: string, message: TvMessage): void;
  /** Tells every phone to leave for good, then closes the room. */
  end(): void;
  close(): void;
};

/** TV side. Retries on its own if the pairing service goes down. */
export function openRoom(
  roomId: string,
  handlers: {
    onStatus(status: RoomStatus): void;
    onMessage(phoneId: string, message: PhoneMessage): void;
    onPhones(phones: ConnectedPhone[]): void;
    /** Lets a phone in by its token, or by the PIN, which returns a fresh token to send back. */
    authorize(phoneId: string, credentials: { pin?: string; token?: string }): Promise<{ ok: boolean; token?: string }>;
    /** Returns how to stop it. */
    playVoice(receiver: RTCRtpReceiver): () => void;
  },
  tv: () => TvInfo,
): Room {
  const phones = new Map<string, Omit<ConnectedPhone, 'id'> & { connection: DataConnection }>();
  let peer: Peer | undefined;
  let retry: number | undefined;
  let closed = false;

  const reportPhones = () => handlers.onPhones(Array.from(phones, ([id, { connection, ...phone }]) => ({ id, ...phone })));

  if (!('RTCPeerConnection' in window)) {
    handlers.onStatus('unsupported');
    return { send() {}, end() {}, close() {} };
  }

  // Tabs of one browser share the room, and the pairing service hands it to the last one that asks with the same token.
  // Without an owner they would take it from each other forever, and a frozen tab would keep it without answering.
  const tab = makeToken();
  const ownsRoom = () => localStorage.getItem(STORAGE_KEYS.roomTab) === tab;
  const claimWhenSeen = () => {
    if (document.hidden || ownsRoom()) return;
    localStorage.setItem(STORAGE_KEYS.roomTab, tab);
    handlers.onStatus('connecting');
    clearTimeout(retry);
    start();
  };

  const start = () => {
    peer?.destroy();
    const current = new Peer(peerIdFor(roomId), { token: storedId(STORAGE_KEYS.roomToken, TOKEN_LENGTH) });
    peer = current;

    // A tab opened before rooms had a token keeps this one until it is closed
    let taken = false;
    current.on('open', () => handlers.onStatus('ready'));
    current.on('disconnected', () => {
      if (closed || peer !== current) return;
      handlers.onStatus(taken || !ownsRoom() ? 'elsewhere' : 'connecting');
      // Its phones go to the tab that has the room now
      if (!ownsRoom()) return current.destroy();
      // Phones already connected keep working, so the Peer is kept. PeerJS destroys it if the room was taken from the start
      retry = window.setTimeout(() => (current.destroyed ? start() : current.reconnect()), RETRY_MS);
    });
    current.on('error', (error) => {
      if (error.type === 'browser-incompatible') {
        stop();
        handlers.onStatus('unsupported');
      }
      taken = error.type === 'unavailable-id';
    });
    current.on('connection', (connection) => {
      let phoneId: string | undefined;
      let stopVoice: (() => void) | undefined;
      let lastHeard = Date.now();
      // A phone that turns off says nothing, but its pings stop
      const watchdog = window.setInterval(() => {
        if (Date.now() - lastHeard < SILENCE_MS) return;
        clearInterval(watchdog);
        connection.close();
      }, 1000);
      // Pings get this answer too, so the phone knows the TV is there while someone types the PIN
      const lock = (wrongPin: boolean) => connection.send({ type: 'locked', tv: tv(), wrongPin } satisfies TvMessage);
      const answerVoice = async (sdp: string) => {
        const { peerConnection } = connection;
        await peerConnection.setRemoteDescription({ type: 'offer', sdp });
        stopVoice = handlers.playVoice(peerConnection.getReceivers()[0]);
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);
        connection.send({ type: 'voiceAnswer', sdp: answer.sdp! } satisfies VoiceAnswer);
      };
      connection.on('data', async (data) => {
        if (closed) return;
        lastHeard = Date.now();
        const message = data as PhoneMessage | VoiceOffer;
        if (message.type === 'hello') {
          const { ok, token } = await handlers.authorize(message.phoneId, { pin: message.pin, token: message.token });
          if (closed || !connection.open) return;
          if (!ok) return lock(message.pin !== undefined);
          phoneId = message.phoneId;
          phones.set(phoneId, { connection, name: message.name.slice(0, NAME_LENGTH), language: message.language, favorite: message.favorite });
          if (token) connection.send({ type: 'paired', token } satisfies TvMessage);
          reportPhones();
        }
        if (!phoneId) return lock(false);
        if (message.type === 'voiceOffer') return answerVoice(message.sdp);
        handlers.onMessage(phoneId, message);
      });
      connection.on('close', () => {
        clearInterval(watchdog);
        stopVoice?.();
        if (closed || !phoneId || phones.get(phoneId)?.connection !== connection) return;
        phones.delete(phoneId);
        reportPhones();
      });
    });
  };
  claimWhenSeen();
  document.addEventListener('visibilitychange', claimWhenSeen);
  // Two windows side by side are both visible
  window.addEventListener('focus', claimWhenSeen);

  const stop = () => {
    closed = true;
    clearTimeout(retry);
    document.removeEventListener('visibilitychange', claimWhenSeen);
    window.removeEventListener('focus', claimWhenSeen);
  };

  return {
    send(phoneId, message) {
      const connection = phones.get(phoneId)?.connection;
      if (connection?.open) connection.send(message);
    },
    end() {
      stop();
      for (const { connection } of phones.values()) if (connection.open) connection.send({ type: 'ended' } satisfies TvMessage);
      // Closing right away would drop messages not sent yet
      setTimeout(() => peer?.destroy(), FAREWELL_MS);
    },
    close() {
      stop();
      peer?.destroy();
    },
  };
}

export type RoomLink = {
  send(message: PhoneMessage): void;
  /** Sends this voice to the TV, or none. Repeat it after reconnecting: it does nothing if the TV already gets it. */
  shareVoice(voice: MediaStream | undefined): void;
  close(): void;
};

/** Phone side. The TV talks every second, so a long silence counts as a lost connection. */
export function joinRoom(
  roomId: string,
  phoneId: string,
  name: () => string,
  favorite: () => string | undefined,
  token: () => string | undefined,
  handlers: { onConnected(connected: boolean): void; onMessage(message: TvMessage): void },
): RoomLink {
  let peer: Peer | undefined;
  let connection: DataConnection | undefined;
  let lastHeard = 0;
  let attempt: number | undefined;
  let voiceSender: RTCRtpSender | undefined;

  const start = () => {
    lastHeard = Date.now();
    connection = undefined;
    peer?.destroy();
    const current = new Peer();
    peer = current;
    current.on('error', () => {});
    // The service does not always report that the TV is still reloading: keep trying until a connection opens
    const connect = () => {
      if (peer !== current || current.disconnected) return;
      clearTimeout(attempt);
      attempt = window.setTimeout(connect, ATTEMPT_MS);
      const next = current.connect(peerIdFor(roomId), { reliable: true });
      next.on('open', () => {
        clearTimeout(attempt);
        connection = next;
        voiceSender = undefined;
        next.send({ type: 'hello', phoneId, name: name(), language: deviceLanguage, favorite: favorite(), token: token() } satisfies PhoneMessage);
        handlers.onConnected(true);
      });
      next.on('data', (data) => {
        lastHeard = Date.now();
        const message = data as TvMessage | VoiceAnswer;
        if (message.type === 'voiceAnswer') return void next.peerConnection.setRemoteDescription({ type: 'answer', sdp: message.sdp });
        handlers.onMessage(message);
      });
      next.on('close', () => {
        // Skip the silence timeout: the watchdog reconnects on its next pass
        if (connection === next) lastHeard = 0;
      });
    };
    current.on('open', connect);
  };
  start();

  const watchdog = window.setInterval(() => {
    if (Date.now() - lastHeard < SILENCE_MS) return;
    handlers.onConnected(false);
    start();
  }, 1000);

  return {
    send(message) {
      if (connection?.open) connection.send(message);
    },
    async shareVoice(voice) {
      const track = voice?.getAudioTracks()[0] ?? null;
      if (voiceSender) {
        if (voiceSender.track !== track) await voiceSender.replaceTrack(track);
        return;
      }
      if (!voice || !track || !connection?.open) return;
      const { peerConnection } = connection;
      voiceSender = peerConnection.addTrack(track, voice);
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);
      connection.send({ type: 'voiceOffer', sdp: offer.sdp! } satisfies VoiceOffer);
    },
    close() {
      clearInterval(watchdog);
      clearTimeout(attempt);
      peer?.destroy();
    },
  };
}
