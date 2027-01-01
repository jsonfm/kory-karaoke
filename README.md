# Kory Karaoke

Karaoke for your TV, with phones as microphones.

1. Open [the site](https://jsonfm.github.io/kory-karaoke/) on a TV and press OK to allow sound.
2. Scan the QR code with your phone.
3. Enter your name and the PIN on the TV.

The phone sends the notes you sing, not your voice. If you turn on **Voice on the TV**, it also sends your voice during songs. Nothing is recorded.

The app speaks English and Spanish. It starts in the language of the phone in control, or of the TV while there is none. To change it, open **Songs** > **Settings**.

## Run it

You need [Bun](https://bun.sh).

```bash
bun install
bun run build && bun run preview
```

Open http://localhost:4173 and scan the QR code with a phone on the same network. Accept the certificate warning.

Run the tests with `bun run test`, not `bun test`.

## Add songs

On the TV, or the phone in control, open **Songs** > **Settings** and choose [UltraStar](https://usdx.eu/format) `.txt` files, or a `.zip` of them. Each one needs a YouTube link:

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

## Create songs

`tools/ultrastar` creates those files from audio or video. It needs a Mac with Apple Silicon or a Linux PC with an NVIDIA card, [uv](https://docs.astral.sh/uv/) and [ffmpeg](https://ffmpeg.org).

1. Name each file `Artist - Title [YouTube video id].mp3` and put them in a folder, such as `songs`.
2. Run this. The first time, it downloads about 1.7 GB of models.

   ```bash
   uv run --project tools/ultrastar ultrastar songs
   ```

3. Correct the `.txt` files by hand. They are drafts.
4. Run it again to update `songs.zip`. It keeps your corrections.

## Score the public songs

The public catalog has no notes. For each song, it says which ones are used every 15 seconds, in no order, and about how high the voice is every two seconds. With that, the TV scores the voices and draws bars that go up and down with the song, without publishing the melody. Some of those ups and downs are made up, and they do not change the score. This updates it from the UltraStar files of a folder:

```bash
bun tools/pitch-hints.ts songs
```

## Code

- `src/game`: songs, lyrics and scoring
- `src/tv`: the TV screen
- `src/phone`: the phone screen
- `src/shared`: code used by both
- `tools/ultrastar`: creates songs from audio
- `tools/pitch-hints.ts`: adds to the catalog what scores the songs without notes
- `tools/show-music`: composes the music of the results
- `tools/characters`: builds the 3D models of the singers. Run `bun tools/characters/build.ts` after changing a shape, and then `bun tools/characters/photos.ts`, which needs Chrome, to draw their pictures, the icon and the logo again

There is no backend. The TV and phones connect over WebRTC, paired by [PeerJS](https://peerjs.com). Every push to `main` publishes the site to GitHub Pages.

Inspired by [AllKaraoke](https://github.com/Asvarox/allkaraoke).

## License

The [MIT license](LICENSE) covers the code. Songs, lyrics, videos and cover images belong to their owners.
