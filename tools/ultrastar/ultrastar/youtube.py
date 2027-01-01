import re
from pathlib import Path

from yt_dlp import YoutubeDL
from yt_dlp.utils import sanitize_filename

# "(Video Oficial)", "[Official Lyric Video]"...
VIDEO_LABEL = re.compile(r"\s*[(\[][^)\]]*\b(?:video|audio|official|oficial|lyrics?|letra)\b[^)\]]*[)\]]", re.IGNORECASE)


def song_name(info: dict) -> str:
    """`Artist - Title [video id]`, from the music data that YouTube has or from the title of the video."""
    title = VIDEO_LABEL.sub("", info["title"])
    if info.get("track") and info.get("artists"):
        name = f"{info['artists'][0]} - {info['track']}"
    elif " - " in title:
        name = title
    else:
        name = f"{info['uploader']} - {title}"
    return sanitize_filename(f"{name} [{info['id']}]")


def download(links: tuple[str, ...], folder: Path) -> bool:
    """Saves the audio of each video that is not in the folder yet, even if its file was renamed.

    Returns whether the folder has them all.
    """

    def saved(info: dict) -> bool:
        return any(f"[{info['id']}]" in file.name for file in folder.iterdir())

    def skip(info: dict) -> str | None:
        return "ya está en la carpeta" if saved(info) else None

    options = {
        "format": "bestaudio[ext=m4a]/bestaudio",
        "outtmpl": str(folder / "%(id)s.%(ext)s"),
        "noplaylist": True,
        "match_filter": skip,
        "js_runtimes": {"deno": {}, "node": {}, "bun": {}},
        "quiet": True,
        # Prints the error and goes on with the next link
        "ignoreerrors": True,
    }
    worked = True
    with YoutubeDL(options) as youtube:
        for link in links:
            info = youtube.extract_info(link)
            if not info:
                worked = False
                continue
            # A skipped video has no file
            for path in [Path(file["filepath"]) for file in info.get("requested_downloads", []) if "filepath" in file]:
                path.rename(folder / f"{song_name(info)}{path.suffix}")
            worked = worked and saved(info)
    return worked
