# Kory Karaoke

Karaoke for your TV, with phones as microphones.

Open the site on a TV and scan the QR code with your phone. The phone detects the notes you sing and sends only numbers to the TV, never your voice.

## Run it

You need [Bun](https://bun.sh).

```bash
bun install
bun run build && bun run preview
```

Open http://localhost:4173 on the same computer, then scan the QR code. Phones must be on the same network. The browser will warn about the local certificate, so accept it to continue.

Run the tests with `bun run test`, not `bun test`.

## Add songs

Songs are [UltraStar](https://usdx.eu/format) `.txt` files with a YouTube link:

```
#TITLE:My song
#ARTIST:My band
#VIDEOURL:https://youtu.be/CODE
#BPM:300
#GAP:12000
: 0 4 0 Hel
: 6 4 2 lo
- 24
* 30 12 5 World
E
```

1. Put your `.txt` files in a `.zip`.
2. On the phone that controls the session, open **Ajustes** (Settings).
3. Tap **Elegir archivos** (Choose files) and select the `.zip`.

The songs stay on that phone.

## Code

- `src/game`: songs, lyrics and scoring
- `src/tv`: the TV screen
- `src/phone`: the phone screen
- `src/shared`: code used by both

The TV and phones connect over WebRTC, and [PeerJS](https://peerjs.com) pairs them. There is no backend. Every push to `main` publishes the site to GitHub Pages.

Inspired by [AllKaraoke](https://github.com/Asvarox/allkaraoke).
