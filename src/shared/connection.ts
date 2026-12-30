import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import type { PhoneMessage, TvInfo, TvMessage } from './protocol';

const RETRY_MS = 3000;
const SILENCE_MS = 8000;
const FAREWELL_MS = 1000;
const ATTEMPT_MS = 2000;
const CALL_MS = 5000;
const peerIdFor = (roomId: string) => `kory-karaoke-${roomId}`;

export type RoomStatus = 'connecting' | 'ready' | 'unsupported';

export type ConnectedPhone = { id: string; name: string };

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
    isPaired(phoneId: string): boolean;
    pair(phoneId: string, pin: string): Promise<boolean>;
    /** Returns how to stop it. */
    playVoice(voice: MediaStream): () => void;
  },
  tv: () => TvInfo,
): Room {
  const phones = new Map<string, { connection: DataConnection; name: string }>();
  let peer: Peer | undefined;
  let retry: number | undefined;
  let closed = false;

  const reportPhones = () => handlers.onPhones(Array.from(phones, ([id, { name }]) => ({ id, name })));

  if (!('RTCPeerConnection' in window)) {
    handlers.onStatus('unsupported');
    return { send() {}, end() {}, close() {} };
  }

  const start = () => {
    handlers.onStatus('connecting');
    peer?.destroy();
    const current = new Peer(peerIdFor(roomId));
    peer = current;
    const calls = new Map<string, MediaConnection>();

    const restart = () => {
      if (closed || peer !== current) return;
      clearTimeout(retry);
      retry = window.setTimeout(start, RETRY_MS);
    };

    current.on('open', () => handlers.onStatus('ready'));
    current.on('disconnected', () => {
      if (closed || peer !== current) return;
      handlers.onStatus('connecting');
      // Phones already connected keep working, so the Peer is not destroyed
      retry = window.setTimeout(() => {
        if (!current.destroyed) current.reconnect();
      }, RETRY_MS);
    });
    current.on('error', (error) => {
      if (error.type === 'browser-incompatible') handlers.onStatus('unsupported');
      else if (error.type === 'unavailable-id' || current.destroyed) restart();
    });
    current.on('call', (call) => {
      // Anyone who knows the room's code can call, even without the PIN
      if (![...phones.values()].some(({ connection }) => connection.peer === call.peer)) return call.close();
      // A phone that hangs up before the call connects leaves it open here
      calls.get(call.peer)?.close();
      calls.set(call.peer, call);
      call.on('stream', (voice) => call.on('close', handlers.playVoice(voice)));
      call.answer();
    });
    current.on('connection', (connection) => {
      let phoneId: string | undefined;
      let lastHeard = Date.now();
      // A phone that turns off says nothing, but its pings stop
      const watchdog = window.setInterval(() => {
        if (Date.now() - lastHeard < SILENCE_MS) return;
        clearInterval(watchdog);
        connection.close();
      }, 1000);
      // Pings get this answer too, so the phone knows the TV is there while someone types the PIN
      const lock = (wrongPin: boolean) => connection.send({ type: 'locked', tv: tv(), wrongPin } satisfies TvMessage);
      connection.on('data', async (data) => {
        if (closed) return;
        lastHeard = Date.now();
        const message = data as PhoneMessage;
        if (message.type === 'hello') {
          if (!handlers.isPaired(message.phoneId)) {
            if (message.pin === undefined) return lock(false);
            const right = await handlers.pair(message.phoneId, message.pin);
            if (closed || !connection.open) return;
            if (!right) return lock(true);
          }
          phoneId = message.phoneId;
          phones.set(phoneId, { connection, name: message.name });
          reportPhones();
        }
        if (!phoneId) return lock(false);
        handlers.onMessage(phoneId, message);
      });
      connection.on('close', () => {
        clearInterval(watchdog);
        calls.get(connection.peer)?.close();
        if (closed || !phoneId || phones.get(phoneId)?.connection !== connection) return;
        phones.delete(phoneId);
        reportPhones();
      });
    });
  };
  start();

  return {
    send(phoneId, message) {
      const connection = phones.get(phoneId)?.connection;
      if (connection?.open) connection.send(message);
    },
    end() {
      closed = true;
      clearTimeout(retry);
      for (const { connection } of phones.values()) if (connection.open) connection.send({ type: 'ended' } satisfies TvMessage);
      // Closing right away would drop messages not sent yet
      setTimeout(() => peer?.destroy(), FAREWELL_MS);
    },
    close() {
      closed = true;
      clearTimeout(retry);
      peer?.destroy();
    },
  };
}

export type RoomLink = {
  send(message: PhoneMessage): void;
  /** Sends this voice to the TV, or none. Repeat it to recover a lost call: it does nothing while the call works. */
  shareVoice(voice: MediaStream | undefined): void;
  close(): void;
};

/** Phone side. The TV talks every second, so a long silence counts as a lost connection. */
export function joinRoom(
  roomId: string,
  phoneId: string,
  name: () => string,
  handlers: { onConnected(connected: boolean): void; onMessage(message: TvMessage): void },
): RoomLink {
  let peer: Peer | undefined;
  let connection: DataConnection | undefined;
  let lastHeard = 0;
  let attempt: number | undefined;
  let call: MediaConnection | undefined;
  let shared: MediaStream | undefined;
  let calledAt = 0;

  const start = () => {
    lastHeard = Date.now();
    connection = undefined;
    peer?.destroy();
    const current = new Peer();
    peer = current;
    current.on('error', () => {});
    // The service does not always report that the TV is still reloading: keep trying until a connection opens
    const connect = () => {
      if (peer !== current || current.disconnected || connection?.open) return;
      clearTimeout(attempt);
      attempt = window.setTimeout(connect, ATTEMPT_MS);
      const next = current.connect(peerIdFor(roomId), { reliable: true });
      next.on('open', () => {
        clearTimeout(attempt);
        connection = next;
        next.send({ type: 'hello', phoneId, name: name() } satisfies PhoneMessage);
        handlers.onConnected(true);
      });
      next.on('data', (data) => {
        lastHeard = Date.now();
        handlers.onMessage(data as TvMessage);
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
    shareVoice(voice) {
      if (voice === shared && (!voice || call?.open || Date.now() - calledAt < CALL_MS)) return;
      call?.close();
      call = undefined;
      shared = voice;
      if (!voice || !peer || peer.destroyed) return;
      calledAt = Date.now();
      // Losing the pairing service does not cut the connection to the TV, but a call needs it
      if (peer.disconnected) peer.reconnect();
      call = peer.call(peerIdFor(roomId), voice);
    },
    close() {
      clearInterval(watchdog);
      clearTimeout(attempt);
      peer?.destroy();
    },
  };
}
