import os
from pathlib import Path
from subprocess import CalledProcessError

# The models are public. An expired Hugging Face login on this computer would block them
os.environ["HF_HUB_DISABLE_IMPLICIT_TOKEN"] = "1"

import mlx_whisper
import numpy as np
import torch
from demucs.api import Separator
from demucs.audio import AudioFile, convert_audio
from swift_f0 import SwiftF0, segment_notes

from .chart import Pitch, Word

# Milliseconds that a new pitch must last to be a note. Lower values turn vibrato into notes
PITCH_HOLD = 120
WHISPER = "mlx-community/whisper-large-v3-turbo"
# Whisper and SwiftF0 both listen at this rate
VOICE_RATE = 16000


class Models:
    def __init__(self) -> None:
        # hf:// has the weights as safetensors. The fallback is a pickle, which can run code
        self.separator = Separator("hf://htdemucs", device="mps")
        self.pitch = SwiftF0()

    def load(self, path: Path) -> torch.Tensor:
        try:
            return AudioFile(path).read(streams=0, samplerate=self.separator.samplerate, channels=2)
        except CalledProcessError:
            raise ValueError("ffmpeg no pudo leer el audio") from None

    def isolate_voice(self, song: torch.Tensor) -> np.ndarray:
        _, stems = self.separator.separate_tensor(song)
        return convert_audio(stems["vocals"], self.separator.samplerate, VOICE_RATE, 1)[0].cpu().numpy()

    def find_pitches(self, voice: np.ndarray) -> list[Pitch]:
        notes = segment_notes(self.pitch.detect(voice, VOICE_RATE), pitch_hold_ms=PITCH_HOLD)
        return [Pitch(note.start, note.end, round(69 + 12 * np.log2(note.pitch_hz / 440))) for note in notes]

    def transcribe(self, voice: np.ndarray, first_note: float) -> list[Word]:
        """Starts at the first note: Whisper picks the language from the first 30 seconds, often an intro."""
        result = mlx_whisper.transcribe(
            voice[int(first_note * VOICE_RATE) :],
            path_or_hf_repo=WHISPER,
            word_timestamps=True,
            condition_on_previous_text=False,
            hallucination_silence_threshold=2,
        )
        return [
            Word(first_note + word["start"], first_note + word["end"], word["word"], word is segment["words"][-1])
            for segment in result["segments"]
            for word in segment["words"]
        ]
