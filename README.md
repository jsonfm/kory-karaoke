# Kory Karaoke

Karaoke for your TV, with phones as microphones.

Open the site on a TV and scan the QR code with your phone, or open the site on the phone and pick the TV from the list. Press OK once on the TV to allow sound. To skip that press in TV Bro, turn on **Reproducción automática** (Autoplay media) in **Ajustes** > **Sitios** (Settings > Sites) and restart it. The first time, the phone asks for your name and the PIN on the TV. The phone detects the notes you sing and sends only numbers to the TV, not your voice. Whoever controls the session can turn on **Voz en la TV** (Voice on the TV) in **Ajustes** (Settings) to hear the singers on the TV. Then the phone also sends the voice while a song plays, and nothing is recorded.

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
2. On the big screen, open **Canciones** (Songs) and then **Ajustes** (Settings). You can also open **Ajustes** on the phone that controls the session.
3. Tap **Elegir archivos** (Choose files) and select the `.zip`.

The TV keeps the songs, so whoever controls the session sees them. A phone that imports songs also keeps a copy, and sends it again if the TV loses them.

## Create songs

On a Mac with Apple Silicon, `tools/ultrastar` creates that `.zip` from audio or video files. You need [uv](https://docs.astral.sh/uv/) and [ffmpeg](https://ffmpeg.org).

1. Put the files in a folder and name them `Artist - Title [YouTube video id].mp3`.
2. Run:

```bash
uv run --project tools/ultrastar ultrastar songs
```

It writes a `.txt` next to each file and `songs.zip` next to the folder. The first run downloads about 1.7 GB of models.

The words and the start of each line come from [LRCLIB](https://lrclib.net), as in the app, and the rest from the audio. If LRCLIB does not have the song, the words are what Whisper hears.

The result is a draft. Correct the `.txt` files by hand and run it again: songs that have a `.txt` are not processed again, only zipped.

You can also add YouTube links after the folder, and it downloads their audio first. Use only videos you have permission to download.

## Code

- `src/game`: songs, lyrics and scoring
- `src/tv`: the TV screen
- `src/phone`: the phone screen
- `src/shared`: code used by both
- `tools/ultrastar`: creates songs from audio
- `tools/show-music`: composes the music of the results with instruments from [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE)

The TV and phones connect over WebRTC, and [PeerJS](https://peerjs.com) pairs them. There is no backend. Phones list the TVs that share their public IPv4 address, which a STUN server reveals. Every push to `main` publishes the site to GitHub Pages.

Inspired by [AllKaraoke](https://github.com/Asvarox/allkaraoke).
