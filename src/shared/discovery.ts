import Peer from 'peerjs';
import type { TvInfo } from './protocol';

const MAX_TVS = 4;
const SEARCH_MS = 8000;
const RETRY_MS = 3000;
const ADDRESS_MS = 3000;
const peerIdFor = (address: string, slot: number) => `kory-karaoke-red-${address.replace(/\./g, '-')}-${slot}`;

export type NearbyTv = TvInfo & { roomId: string };

/** Browsers cannot search the local network. But devices on the same router share a public address, and a STUN server reveals it. */
function publicAddress(): Promise<string | null> {
  return new Promise((resolve) => {
    const connection = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    const finish = (address: string | null) => {
      clearTimeout(timeout);
      connection.close();
      resolve(address);
    };
    const timeout = setTimeout(finish, ADDRESS_MS, null);
    connection.onicecandidate = ({ candidate }) => {
      // candidate:<id> <component> <protocol> <priority> <address> <port> typ <type>
      const fields = candidate?.candidate.split(' ') ?? [];
      // Each device has its own IPv6 address, so only IPv4 is useful
      if (fields[7] === 'srflx' && fields[4].includes('.')) finish(fields[4]);
    };
    connection.createDataChannel('');
    connection.createOffer().then((offer) => connection.setLocalDescription(offer));
  });
}

/** A page stays open after its server stops. Its TV then works by halves, and it would keep a slot that another TV needs. */
const isServed = () => fetch(location.href, { method: 'HEAD', cache: 'no-store' }).then(() => true, () => false);

/** TV side. Tells the phones on this network which room to join. Each TV takes the first free slot. */
export function announceTv(tv: () => NearbyTv) {
  let peer: Peer | undefined;
  let retry: number | undefined;
  let closed = false;
  let slot = 0;

  const start = async () => {
    const address = (await isServed()) && (await publicAddress());
    if (closed) return;
    const restart = () => {
      clearTimeout(retry);
      if (!closed) retry = window.setTimeout(start, RETRY_MS);
    };
    if (!address) return restart();
    const current = new Peer(peerIdFor(address, slot));
    peer = current;
    current.on('connection', (connection) =>
      connection.on('open', async () => {
        if (await isServed()) connection.send(tv());
        else current.disconnect();
      }),
    );
    current.on('error', (error) => {
      if (error.type === 'unavailable-id') slot = (slot + 1) % MAX_TVS;
    });
    // The network may have changed, so it starts over with a new address
    current.on('disconnected', () => {
      current.destroy();
      restart();
    });
  };
  if ('RTCPeerConnection' in window) start();

  return () => {
    closed = true;
    clearTimeout(retry);
    peer?.destroy();
  };
}

/** Phone side. Searches in rounds, so TVs that turn off leave the list. */
export function findTvs(onFound: (tvs: NearbyTv[]) => void) {
  let peer: Peer | undefined;
  let closed = false;
  // By room: a TV that reloads may hold two slots for a moment
  let known = new Map<string, NearbyTv>();
  const report = () => onFound(Array.from(known.values()));

  const search = async () => {
    const address = await publicAddress();
    if (closed) return;
    // Without a network no TV can answer
    if (!address) {
      known.clear();
      return report();
    }
    const answers = new Map<string, NearbyTv>();
    const current = new Peer();
    peer = current;
    // An empty slot arrives as an error
    current.on('error', () => {});
    current.on('open', () => {
      for (let slot = 0; slot < MAX_TVS; slot++) {
        current.connect(peerIdFor(address, slot), { reliable: true }).on('data', (data) => {
          const tv = data as NearbyTv;
          answers.set(tv.roomId, tv);
          known.set(tv.roomId, tv);
          report();
        });
      }
    });
    const endRound = () => {
      current.destroy();
      if (closed) return;
      known = answers;
      report();
    };
    setTimeout(endRound, SEARCH_MS - 500);
  };
  search();
  const timer = setInterval(search, SEARCH_MS + ADDRESS_MS);

  return () => {
    closed = true;
    clearInterval(timer);
    peer?.destroy();
  };
}
