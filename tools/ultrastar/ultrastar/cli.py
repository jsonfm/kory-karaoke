import re
import sys
import unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated
from zipfile import ZIP_DEFLATED, ZipFile

import tyro

from .chart import to_ultrastar
from .lyrics import correct, search_lyrics
from .youtube import download

MEDIA = {".aac", ".aiff", ".flac", ".m4a", ".mkv", ".mov", ".mp3", ".mp4", ".ogg", ".opus", ".wav", ".webm"}
NAME = re.compile(r"(?P<artist>.+?) - (?P<title>.+) \[(?P<video>[\w-]{11})\]")


@dataclass(frozen=True)
class Song:
    media: Path
    artist: str
    title: str
    video: str

    @property
    def chart(self) -> Path:
        return self.media.with_suffix(".txt")


def find_songs(folder: Path) -> list[Song]:
    files = sorted(file for file in folder.iterdir() if file.suffix.lower() in MEDIA and not file.name.startswith("."))
    names = {file: NAME.fullmatch(unicodedata.normalize("NFC", file.stem)) for file in files}
    if wrong := [file.name for file, name in names.items() if not name]:
        sys.exit("Estos archivos deben llamarse «Artista - Título [id del video]»:\n  " + "\n  ".join(wrong))
    return [Song(file, **name.groupdict()) for file, name in names.items()]


def create_charts(songs: list[Song]) -> bool:
    """Returns whether every song worked. The GPU takes one song at a time while the CPU reads the next one."""
    # Takes seconds to load, and a run that only updates the .zip does not need it
    try:
        from .models import Models
    except ImportError as error:
        if "libcuda" not in str(error):
            raise
        sys.exit("En Linux hace falta una tarjeta NVIDIA con su driver")

    models = Models()
    with ThreadPoolExecutor(1) as gpu, ThreadPoolExecutor(2) as workers:

        def create(song: Song) -> str:
            versions = search_lyrics(song.artist, song.title)
            voice = gpu.submit(models.isolate_voice, models.load(song.media)).result()
            pitches = models.find_pitches(voice)
            if not pitches:
                raise ValueError("no se encontró ninguna voz")
            languages = gpu.submit(models.likely_languages, voice).result()
            heard = gpu.submit(models.transcribe, voice, pitches[0].start, languages[0]).result()
            words = correct(heard, versions, pitches)
            if versions and not words:
                # In the wrong language, Whisper translates the song, and no lyrics match
                words = correct(gpu.submit(models.transcribe, voice, pitches[0].start, languages[1]).result(), versions, pitches)
            chart = to_ultrastar(song.title, song.artist, song.video, words or heard, pitches)
            song.chart.write_text(chart, encoding="utf-8")
            return "lista" if words else "lista, pero LRCLIB no tiene su letra: revísala"

        jobs = {workers.submit(create, song): song for song in songs}
        failed = False
        for done, job in enumerate(as_completed(jobs), 1):
            error = job.exception()
            failed = failed or error is not None
            print(f"[{done}/{len(jobs)}] {jobs[job].media.stem}: {error or job.result()}", flush=True)
    return not failed


def create_zip(folder: Path, songs: list[Song]) -> None:
    charts = [song.chart for song in songs if song.chart.exists()]
    path = folder.parent / f"{folder.name}.zip"
    with ZipFile(path, "w", ZIP_DEFLATED) as file:
        for chart in charts:
            file.write(chart, chart.name)
    print(f"{path}: {len(charts)} canciones")


def run(folder: Annotated[Path, tyro.conf.Positional], links: Annotated[tuple[str, ...], tyro.conf.Positional] = ()) -> None:
    """Crea canciones UltraStar para Kory Karaoke y las junta en un .zip al lado de la carpeta.

    Una canción que ya tiene su .txt no se procesa otra vez, así que puedes corregirlo a mano.
    Para rehacerla, borra su .txt.

    Args:
        folder: Carpeta con audios o videos llamados «Artista - Título [id del video]».
        links: Videos de YouTube para descargar antes en la carpeta.
    """
    folder = folder.resolve()
    downloaded = True
    if links:
        folder.mkdir(exist_ok=True)
        downloaded = download(links, folder)
    songs = find_songs(folder) if folder.is_dir() else []
    if not songs:
        sys.exit(f"No hay audios ni videos en {folder}")
    pending = [song for song in songs if not song.chart.exists()]
    worked = not pending or create_charts(pending)
    create_zip(folder, songs)
    sys.exit(not (downloaded and worked))


def main() -> None:
    tyro.cli(run)
