# ultrastar

Creates [UltraStar](https://usdx.eu/format) songs for Kory Karaoke from audio, video or YouTube links.

It needs [uv](https://docs.astral.sh/uv/), [ffmpeg](https://ffmpeg.org) and a Mac with Apple Silicon or a Linux PC with an NVIDIA card (x86_64, Ubuntu 24.04 or newer, driver 580 or newer). It uses the right GPU by itself. The first time, it downloads about 1.7 GB of models, and on Linux about 3.4 GB of libraries too.

## Use it

Put your `.mp3` files in a folder, such as `songs`. From the root of the repository, run:

```bash
uv run --project tools/ultrastar ultrastar songs
```

Or with YouTube links, which it downloads to the folder first. Use only videos you have permission to download.

```bash
uv run --project tools/ultrastar ultrastar songs "https://youtu.be/CODE"
```

- Each file in `songs` must be named `Artist - Title [YouTube video id].mp3`. Other audio and video formats work too. Downloads get their name from YouTube, so check it: the lyrics search uses the artist and title.
- Each song gets a `.txt` next to its audio, and `songs.zip` next to the folder has them all.
- The `.txt` files are drafts. Correct them by hand and run it again to update the `.zip`.
- A song that already has its `.txt` is not processed again. To redo it, delete its `.txt`.

## How it works

1. [Demucs](https://github.com/adefossez/demucs) isolates the voice.
2. [SwiftF0](https://github.com/lars76/swift-f0) finds the notes.
3. [Whisper](https://github.com/ml-explore/mlx-examples/tree/main/whisper) hears the words and when they are sung.
4. [LRCLIB](https://lrclib.net) corrects the words and the line starts. If it does not have the lyrics, the song keeps what Whisper heard and the tool tells you to review it.
5. `chart.py` joins words and notes into the `.txt`.

## Test it

```bash
uv run --project tools/ultrastar pytest tools/ultrastar
```
