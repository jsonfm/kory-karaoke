# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "soundfile"]
# ///
"""Composes the music of the results: a drum roll, an ending for each of Kory's moods, and a loop to wait for the next song.

The instruments are recordings from VSCO 2 Community Edition (CC0), downloaded the first time.
The audience, the crickets and the room are synthesized.

    uv run tools/show-music/compose.py ~/Downloads/vsco src/tv/music
"""
import functools, subprocess, sys, tempfile, urllib.parse, urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.ndimage import map_coordinates
from scipy.signal import butter, fftconvolve, sosfilt

SOURCE = "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/52ceb8232052f43e60090dbdccc6eff7d0252ac2/"
SAMPLES, OUTPUT = Path(sys.argv[1]), Path(sys.argv[2])
RATE = 44100
ROLL_SECONDS = 3.5  # DRUM_ROLL_MS in src/shared/protocol.ts
LOOP_SECONDS = 48  # LOOP_SECONDS in src/tv/showMusic.ts
LOOP_MARGIN = .4  # The start again after the end, so the player can jump at any point of it
PITCHES = {"C": 0, "C#": 1, "D": 2, "D#": 3, "F": 5, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
rng = np.random.default_rng(7)

TRUMPET = "Brass/Trumpet/{}/Sum_SHTrumpet_{}_{}_v3_rr{}.wav"
TROMBONE = "Brass/Tenor Trombone/{}/tenortbn_{}_{}_v{}.wav"
KITS = {  # path of each recorded note, by name
    "trumpet": {n: [TRUMPET.format("sus", "sus", n, 1)] for n in "A2 C3 D#3 G3 A#3 D4 F4 A4 C5".split()},
    "trumpet short": {n: [TRUMPET.format("stac", "stac", n, i) for i in (1, 2)] for n in "A2 C3 D#3 F3 G3 A#3 D4 F4 A4 C5".split()},
    "muted trumpet": {n: [TRUMPET.format("straightM-sus", "straightM-sus", n, 1)] for n in "A#2 C3 D3 G3 A#3 D4 F4 A4".split()},
    "trombone": {n: [TROMBONE.format("sus", "sus", n, "3_1")] for n in "D#1 F1 A#1 D2 F2 C3 C#3 D#3 F3".split()},
    "trombone short": {n: [TROMBONE.format("stac", "stac", n, f"4_rr{i}") for i in (1, 2)] for n in "F1 A#1 F2 D3 F3".split()},
    "tuba": {n: [f"Brass/Tuba/stac/Tuba3_stac_{n}_v2_rr{i}_Sum.wav" for i in (1, 2)] for n in "A#0 D#1 F1 A#1 D2 F2 A#2 D3".split()},
}
GLOCKENSPIEL = {79.1: "G4", 84.1: "C5", 91.1: "G5", 96.1: "C6"}
TIMPANI = {46.8: 2, 49.5: 3, 52.5: 4, 54.6: 5}


# Sounds

@functools.lru_cache(None)
def sample(path):
    file = SAMPLES / path
    if not file.exists():
        file.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(SOURCE + urllib.parse.quote(path), file)
    sound, rate = sf.read(file, always_2d=True)
    assert rate == RATE
    level = np.abs(sound).max(1)
    sound = sound[max(0, np.argmax(level > level.max() * .1) - 90):]
    body = sound[: int(.3 * RATE)]
    return sound * .1 / np.sqrt((body ** 2).mean())

def seconds(length):
    return np.arange(int(length * RATE)) / RATE

def fade(sound, length, release):
    """Cuts a sound at `length`, and lets it go during `release`."""
    sound = sound[: int((length + release) * RATE)]
    return sound * np.clip((length + release - np.arange(len(sound)) / RATE) / release, 0, 1)[:, None] ** 1.5

def lowpass(sound, cutoff):
    return sosfilt(butter(2, cutoff, fs=RATE, output="sos"), sound, axis=0)

def highpass(sound, cutoff):
    return sosfilt(butter(2, cutoff, "high", fs=RATE, output="sos"), sound, axis=0)

def muffle(sound, opening):
    """Closes and opens a hand on the bell. `opening` goes from 0 to 1 along the sound."""
    cutoffs = np.array([350, 700, 1400, 2800, 5600, 12000])
    where = np.clip(opening, 0, 1) * (len(cutoffs) - 1)
    return sum(lowpass(sound, c) * np.clip(1 - np.abs(where - i), 0, 1)[:, None] for i, c in enumerate(cutoffs))

def pan(sound, side):
    return sound * [np.sqrt(1 - side), np.sqrt(1 + side)]

def resample(sound, semitones):
    """`semitones` can be a curve, for slides and vibrato."""
    at = np.cumsum(2 ** (semitones / 12)) - 1
    at = at[at < len(sound) - 1]
    return np.stack([map_coordinates(channel, [at], order=3, mode="nearest") for channel in sound.T], 1)

turns = {}

def blow(kit, midi, length, bend=lambda t: 0 * t, release=.07):
    """One note of a wind instrument, from its closest recording."""
    name = min(KITS[kit], key=lambda n: abs(midi - pitch_of(n)))
    takes = KITS[kit][name]
    turns[name, kit] = turns.get((name, kit), -1) + 1
    recording = sample(takes[turns[name, kit] % len(takes)])
    t = seconds(length + release)
    return fade(resample(recording, midi - pitch_of(name) + rng.normal(0, .04) + bend(t)), length, release)

def pitch_of(name):
    return PITCHES[name[:-1]] + 12 * (int(name[-1]) + 2)


class Mix:
    def __init__(self, length):
        self.dry = np.zeros((int(length * RATE), 2))
        self.sent = np.zeros_like(self.dry)

    def add(self, at, sound, volume=1., room=.25):
        start = int(at * RATE)
        sound = sound[: len(self.dry) - start]
        self.dry[start : start + len(sound)] += sound * volume
        self.sent[start : start + len(sound)] += sound * volume * room

    # Percussion

    def hit(self, at, path, volume, length=3, room=.25):
        self.add(at, fade(sample(f"Percussion/{path}.wav"), length, length * .5), volume, room)

    def bombo(self, at, volume=1.):
        self.hit(at, f"BDrumNewhit_v{7 if volume > .8 else 5}_rr{rng.integers(1, 3)}_Sum", volume, 1)

    def snare(self, at, volume=1.):
        self.hit(at, f"Snare2-HitSN_v{9 if volume > .6 else 7}_rr{rng.integers(1, 3)}_Sum", volume, .4)

    def crash(self, at, volume=1., length=3.):
        self.hit(at, "cymbal-crash1_ff_rr1", volume, length)

    def tambourine(self, at, volume=.3):
        self.hit(at, f"Tamb1-Hit_v2_rr{rng.integers(1, 3)}_Sum", volume, .3)

    def timpani(self, at, midi, volume=1.):
        root = min(TIMPANI, key=lambda pitch: abs(pitch - midi))
        recording = sample(f"Percussion/Timpani/Timpani{TIMPANI[root]}_Hit_v4_rr1_Sum.wav")
        self.add(at, fade(resample(recording, np.full(int(2 * RATE), midi - root)), 1, .9), volume)

    # Brass

    def tutti(self, at, length, trumpets, trombones, tuba, volume=1., swell=False, fall=False):
        """The whole section. Each trumpet part has two players, who are never exactly together."""
        kind = "" if length > .35 else " short"
        drop = (lambda t: -9 * np.clip((t - length * .72) / (length * .28), 0, 1) ** 2) if fall else (lambda t: 0 * t)
        parts = [("trumpet", midi, volume, side) for i, midi in enumerate(trumpets) for side in (-.45 + .3 * i, .15 + .3 * i)]
        parts += [("trombone", midi, volume * .8, .5 - .35 * i) for i, midi in enumerate(trombones)]
        for kit, midi, level, side in parts:
            sound = blow(kit + kind, midi, length, drop, .12 if fall else .07)
            if swell:  # Strikes, backs off and grows again
                t = np.linspace(0, 1, len(sound))
                shape = np.interp(t, [0, .08, .22, .95, 1], [1, .9, .45, 1.15, 1.1])
                sound = muffle(sound, .35 + .65 * shape) * shape[:, None]
            self.add(at + abs(rng.normal(0, .006)), pan(sound, side), level * .55)
        if tuba:
            self.add(at, blow("tuba", tuba, min(length, .5)), volume * 1.1)

    # Audience

    def applause(self, at, length, people, volume=1.):
        """Everyone claps at their own pace and with their own hands."""
        total = np.zeros((int((length + 1) * RATE), 2))
        for _ in range(people):
            pace, tone = rng.uniform(.19, .3), rng.uniform(700, 2300)
            starts, stops = rng.exponential(.25), length * rng.uniform(.55, 1)
            clap_times = np.arange(starts, stops, pace)
            clap_times = clap_times + rng.normal(0, .018, len(clap_times))
            t = seconds(.05)
            noise = sosfilt(butter(1, [tone * .7, tone * 1.5], "band", fs=RATE, output="sos"), rng.standard_normal((6, len(t))))
            claps = noise * np.exp(-t / rng.uniform(.004, .009))
            near, side = rng.uniform(.3, 1) ** 2, rng.uniform(-.9, .9)
            for i, clap_time in enumerate(clap_times):
                start = max(0, int(clap_time * RATE))
                tired = np.interp(clap_time, [0, stops * .6, stops], [1, 1, .4])
                total[start : start + len(t)] += pan(claps[i % 6][:, None].repeat(2, 1), side) * near * tired * rng.uniform(.6, 1)
        self.add(at, total, volume * 1.3 / np.sqrt(people / 10), .6)

    def cheer(self, at, length, people=36, volume=1.):
        """Many voices that shout "woo", each one with its own slide."""
        t, total = seconds(length), np.zeros((int(length * RATE), 2))
        for _ in range(people):
            top, delay = rng.uniform(52, 72), rng.exponential(.18)
            midi = top - 5 * np.exp(-np.clip(t - delay, 0, None) / .12) - 4 * np.clip((t - length * .5) / length, 0, 1) + .25 * np.sin(2 * np.pi * rng.uniform(4, 6) * t)
            phase = np.cumsum(440 * 2 ** ((midi - 69) / 12)) / RATE
            voice = 2 * (phase % 1) - 1 + .35 * rng.standard_normal(len(t))
            size = rng.uniform(.9, 1.15)
            shaped = sum(level * sosfilt(butter(1, [f * size * .85, f * size * 1.15], "band", fs=RATE, output="sos"), voice) for f, level in ((480, .7), (950, 1), (2600, .5)))
            envelope = np.clip((t - delay) / .1, 0, 1) * np.clip((length * rng.uniform(.6, 1) - t) / (length * .35), 0, 1)
            total += pan((shaped * envelope)[:, None].repeat(2, 1), rng.uniform(-.9, .9))
        self.add(at, total, volume * .3 / np.sqrt(people), .7)

    def whistle(self, at, volume=1., side=.3):
        """Two fingers in the mouth: fiu, fiuuu."""
        for start, notes in ((0, [92, 99, 97]), (.3, [90, 101, 89])):
            t = seconds(.24 if start == 0 else .5)
            midi = np.interp(t / t[-1], [0, .4, 1], notes)
            air = lowpass(highpass(rng.standard_normal((len(t), 1)), 1800), 5000)[:, 0]
            tone = np.sin(2 * np.pi * np.cumsum(440 * 2 ** ((midi - 69) / 12)) / RATE) + .15 * air
            self.add(at + start, pan((tone * np.sqrt(np.abs(np.sin(np.pi * t / t[-1]))))[:, None].repeat(2, 1), side), volume * .05, .8)

    def save(self, name, loudness, loop=False):
        # A medium hall: its echo starts late, and its treble dies first
        t = seconds(1.6)
        room = rng.standard_normal((len(t), 2)) * np.exp(-t / .26)[:, None]
        room = (lowpass(room, 5000) + .6 * lowpass(room, 1500)) * (np.minimum(1, t / .012))[:, None]
        room /= np.sqrt((room ** 2).sum(0))
        echo = np.stack([fftconvolve(self.sent[:, i], room[:, i])[: len(self.dry)] for i in (0, 1)], 1)
        mix = highpass(self.dry + np.roll(echo, int(.02 * RATE), 0), 45)
        if loop:
            length = LOOP_SECONDS * RATE
            mix[: len(mix) - length] += mix[length:]  # The last echoes sound over the start
            mix = np.concatenate([mix[:length], mix[: int(LOOP_MARGIN * RATE)]]).mean(1, keepdims=True)
        else:
            end = int(.5 * RATE)
            mix[-end:] *= np.linspace(1, 0, end)[:, None] ** 2
        mix *= 10 ** (-loudness_of_loudest(mix) / 20) * 10 ** (loudness / 20)
        mix = np.tanh(mix * 1.1) * .84  # Rounds the peaks as a tape does
        with tempfile.NamedTemporaryFile(suffix=".wav") as file:
            sf.write(file.name, mix, RATE, subtype="PCM_24")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", file.name, "-b:a", "64k" if loop else "96k", OUTPUT / f"{name}.mp3"], check=True)

def loudness_of_loudest(mix):
    """RMS in dB of the loudest 400 ms, without the bass a TV does not play."""
    power = (highpass(mix, 150) ** 2).mean(1)
    window = int(.4 * RATE)
    total = np.concatenate([[0], np.cumsum(power)])
    return 10 * np.log10((total[window:] - total[:-window]).max() / window)


# Music

SCALE = [0, 2, 4, 5, 7, 9, 11]
STAGE = {  # trumpets, trombones and tuba
    "C": ([76, 72, 67], [64, 60, 55], 36),
    "Ab": ([75, 72, 68], [63, 60, 56], 44),
    "Bb": ([77, 74, 70], [65, 62, 58], 46),
    "C high": ([84, 79, 76], [67, 64, 60], 36),
}

def below(midi, steps):
    """The note that many steps lower in C major."""
    octave, degree = divmod(midi, 12)
    place = octave * 7 + SCALE.index(degree) - steps
    return place // 7 * 12 + SCALE[place % 7]

def roll():
    mix = Mix(ROLL_SECONDS + .4)
    stop = ROLL_SECONDS - .3  # The silence before the grade is what makes it land
    t = seconds(stop)
    grow = (t / stop)
    mix.bombo(0, 1)
    mix.timpani(0, 43, .8)
    mix.tutti(0, .3, [67, 62, 55], [55, 50, 43], 43, .55)
    snare = fade(sample("Percussion/Snare2-rollSN_v5_rr1_Sum.wav")[int(.5 * RATE):], stop - .03, .03)[: len(t)]
    mix.add(0, snare * (.16 + 1.5 * grow[: len(snare)] ** 2.2)[:, None])
    timpani = resample(sample("Percussion/Timpani/Rolls/Timpani2_Roll_v5_rr1_Sum.wav")[int(.5 * RATE):], np.full(len(t), -3.6))
    mix.add(0, fade(timpani, stop - .05, .05) * (.1 + .9 * grow[: len(timpani)] ** 1.6)[:, None], .9)
    swell = sample("Percussion/susCymb1-cresc-Median_v1.wav")
    peak = np.argmax(np.convolve(np.abs(swell).max(1), np.ones(4410), "same"))
    swell = fade(swell[max(0, peak - len(t)):], stop - .04, .04)
    mix.add(0, swell / np.abs(swell).max(), .3)
    # The brass climbs by half steps, faster and faster
    steps = [(.62, 43), (1.12, 44), (1.55, 43), (1.92, 44), (2.23, 45), (2.49, 46), (2.7, 47), (2.86, 48), (2.99, 49), (3.1, 50)]
    for i, (at, midi) in enumerate(steps):
        force = .25 + .6 * (i / len(steps)) ** 1.3
        length = min(.2, (steps[i + 1][0] if i + 1 < len(steps) else stop) - at)
        mix.bombo(at, .3 + .4 * i / len(steps))
        for kit, note, side in (("trombone short", midi + 12, -.2), ("trombone short", midi + 6 + 12, .3), ("tuba", midi, 0), ("trumpet short", midi + 24, .1)):
            sound = blow(kit, note, length, release=.04)
            mix.add(at, pan(muffle(sound, np.full(len(sound), .45 + .5 * i / len(steps))), side), force * (.5 if kit == "trumpet short" else .8))
    mix.sent *= .4  # A long echo would fill that silence
    mix.save("roll", -15)

def party(mix, at, beat):
    """Two bars of a town band and its closing. Returns when the last chord falls."""
    tune = [(0, 79), (.5, 79), (1.5, 81), (2, 79), (3, 76), (3.5, 79), (4, 77), (4.5, 77), (5.5, 79), (6, 77), (7, 74), (7.5, 71)]
    for i, (when, midi) in enumerate(tune):
        until = tune[i + 1][0] if i + 1 < len(tune) else 8
        length = min(.42, (until - when) * .62 * beat)
        mix.tutti(at + when * beat, length, [midi, below(midi, 2), below(midi, 4)], [], None, .95 if when % 2 else .8)
    for bar, (chord, basses) in enumerate((([64, 60, 55], (36, 43)), ([65, 59, 55], (43, 38)))):
        for half in (0, 1):
            down = at + (bar * 4 + half * 2) * beat
            mix.bombo(down, .9)
            mix.bombo(down + 1.5 * beat, .55)
            mix.snare(down + beat, .75)
            mix.add(down, blow("tuba", basses[half], .3), 1.3)
            mix.add(down + 1.5 * beat, blow("tuba", basses[half], .15), .9)
            for upbeat in (.5, 1, 1.5):
                mix.tutti(down + upbeat * beat, .1, [], chord, None, .6)
            for eighth in range(4):
                mix.tambourine(down + eighth * beat / 2, .3 if eighth % 2 else .18)
    for i in range(4):
        mix.snare(at + (7 + i / 4) * beat, .35 + .15 * i)
    end = at + 8 * beat
    for when, chord in ((0, "C"), (.5, "C"), (1.5, "C high")):
        last = when == 1.5
        mix.tutti(end + when * beat, 1.5 if last else .13, *STAGE[chord], 1.1, swell=last)
        mix.bombo(end + when * beat, 1)
        mix.timpani(end + when * beat, 48, .6)
        mix.snare(end + when * beat, .8)
    final = end + 1.5 * beat
    mix.crash(final, 1.1)
    mix.hit(final + 1.5, "cymbal-crashshort_v1", .7, .5)
    mix.tutti(final + 1.56, .13, *STAGE["C high"], 1.2)
    mix.bombo(final + 1.56, 1)
    return final

def star():
    mix, beat = Mix(12.5), 60 / 132
    for start, chord in ((0, "C"), (2, "Ab"), (4, "Bb")):
        at = start * beat
        mix.tutti(at, .8 * beat, *STAGE[chord])
        mix.timpani(at, STAGE[chord][2] + (12 if chord == "C" else 0), 1)
        mix.bombo(at)
        for third in (1, 4 / 3, 5 / 3):
            mix.tutti(at + third * beat, .11, *STAGE[chord], .8)
            mix.snare(at + third * beat, .5)
    mix.crash(0, 1.2)
    held = 6 * beat
    mix.tutti(held, 1.8 * beat, *STAGE["C high"], 1.1, swell=True)
    mix.crash(held, 1.1)
    mix.timpani(held, 48, 1.1)
    mix.bombo(held)
    for i in range(8):
        mix.snare(held + (1 + i / 8) * beat * .98, .25 + .07 * i)
    final = party(mix, 8 * beat, beat)
    mix.cheer(.25, 2.6, volume=.7)
    mix.applause(.3, final + 4.6, 70, .42)
    mix.cheer(final + .1, 3.6, 50, 1.1)
    mix.applause(final - .3, 5, 90, .8)
    for at, side in ((1.7, -.6), (final + .7, .6), (final + 2, -.4)):
        mix.whistle(at, 1, side)
    mix.save("star", -11.5)

def happy():
    mix, beat = Mix(8.8), 60 / 126
    mix.crash(0, 1)
    mix.timpani(0, 48, .9)
    final = party(mix, 0, beat)
    mix.applause(.3, final + 1.5, 26, .3)
    mix.applause(final, 3.8, 45, .75)
    mix.cheer(final + .15, 2.2, 24, .6)
    mix.whistle(final + .9)
    mix.save("happy", -12.5)

def wink():
    """The drums after a bad joke, a trumpet that laughs, and three people who clap."""
    mix = Mix(5.6)
    mix.snare(0, .9)
    mix.snare(.035, .7)
    mix.bombo(.17, .9)
    mix.timpani(.17, 47, .5)
    mix.bombo(.42, 1)
    mix.crash(.42, .8, 1.1)
    for i, midi in enumerate((77, 76, 75, 74, 73)):
        length = .08 if i < 4 else .55
        sound = blow("muted trumpet", midi, length, (lambda t: 0 * t) if i < 4 else (lambda t: -5 * np.clip((t - .15) / .45, 0, 1) ** 1.5 + .35 * np.sin(2 * np.pi * 6 * t)), .06)
        t = np.arange(len(sound)) / RATE
        mix.add(1.2 + i * .17, muffle(sound, .3 + .7 * np.sin(np.pi * np.clip(t / (length + .06), 0, 1)) ** .7), .95)
    for at, midi in ((2.55, 43), (2.86, 36)):
        mix.add(at, blow("tuba", midi, .2), 1.5)
        mix.tutti(at, .1, [], [midi + 12, midi + 16], None, .6)
        mix.bombo(at, .7)
    mix.hit(2.86, "cymbal-crashshort_v1", .4, .3)
    mix.applause(3.05, 2, 4, .5)
    mix.save("wink", -14)

def dizzy():
    """A trombone that gives up. The hand on its bell says "wah", and the last note slides to the floor."""
    mix = Mix(6.4)
    mix.timpani(0, 46, .6)
    for i, midi in enumerate((58, 57, 56, 55)):
        at, last = i * .5, i == 3
        length = 2.1 if last else .4
        if last:
            slide = lambda t: (.2 + .55 * np.clip(t / 1.3, 0, 1)) * np.sin(2 * np.pi * (5.6 - 1.2 * t / 2) * t) - 12 * np.clip((t - 1.35) / .75, 0, 1) ** 1.6
        else:
            slide = lambda t: -.9 * np.clip((t - .2) / .2, 0, 1)
        for kit, note, side, level in (("trombone", midi, 0, 1.5), ("muted trumpet", midi + 4, -.4, .35), ("muted trumpet", midi + 9, .4, .3)):
            sound = blow(kit, note, length, slide, .1)
            t = np.arange(len(sound)) / RATE
            opening = .22 + .6 * np.sin(np.pi * np.clip(t / .42, 0, 1)) if not last else .3 + .3 * (1 - np.cos(2 * np.pi * 2.6 * t)) * np.clip(1.5 - t / 1.6, .3, 1)
            mix.add(at, pan(muffle(sound, opening), side), level)
        mix.add(at, blow("tuba", (46, 45, 44, 43)[i], .25), 1)
        mix.bombo(at, .5)
    # The trombone player falls off the stage
    for at, volume in ((3.75, .7), (3.9, .5), (4.0, .8)):
        mix.snare(at, volume)
    mix.bombo(4.12, 1)
    mix.hit(4.12, "cymbal-crash1_mp_rr1", .55, 1)
    mix.add(4.62, blow("tuba", 34, .45, lambda t: -2.5 * t / .45), 1.4)
    mix.save("dizzy", -13.5)

def asleep():
    """Brahms' lullaby, by someone who also falls asleep, with crickets and a tuba that snores."""
    mix = Mix(8.6)
    at, beat = .15, .4
    for midi, beats in ((88, .5), (88, .5), (91, 2), (88, .5), (88, .5), (91, 2), (88, .5), (91, .5), (96, 1), (95, 1.6)):
        root = min(GLOCKENSPIEL, key=lambda pitch: abs(pitch - midi))
        recording = sample(f"Percussion/Glock/glock_medium_{GLOCKENSPIEL[root]}.wav")
        mix.add(at, fade(resample(recording, np.full(int(1.6 * RATE), midi - root)), .9, .7), .5, .5)
        at += beats * beat
        beat *= 1.035
    for start in (1.3, 3.9, 6.3):
        t = seconds(1.25)
        breath = np.sin(np.pi * t / t[-1]) ** 1.3
        snore = blow("trombone", 39, 1.2, lambda t: -2 + 2.5 * np.sin(np.pi * t / 1.3), .05)[: len(t)]
        flutter = .35 + .65 * np.abs(np.sin(np.pi * 23 * t[: len(snore)])) ** 2
        mix.add(start, lowpass(snore, 1400) * (breath[: len(snore)] * flutter)[:, None], 1.1)
        air = np.sin(2 * np.pi * np.cumsum(np.linspace(1250, 620, len(t))) / RATE) * .02 + .02 * lowpass(rng.standard_normal((len(t), 1)), 2500)[:, 0]
        mix.add(start + 1.25, (air * breath)[:, None].repeat(2, 1), .8)
    for chirp in np.arange(.2, 8, .82):
        for pulse in range(4):
            t = seconds(.035)
            mix.add(chirp + pulse * .05, pan((np.sin(2 * np.pi * 4300 * t) * np.sin(np.pi * t / t[-1]))[:, None].repeat(2, 1), .6), .022, .6)
    mix.save("asleep", -20)

def waiting():
    """A lazy cha-cha-chá in A minor. A muted trumpet sings, and a trombone answers and takes the middle part."""
    mix, beat = Mix(LOOP_SECONDS + 2.5), .5
    harmony = {  # bass, fifth of the bass and trombones
        "Am": (45, 40, [60, 57, 52]), "Dm": (38, 45, [62, 57, 53]), "E7": (40, 47, [62, 56, 52]),
        "C": (36, 43, [60, 55, 52]), "G7": (43, 38, [59, 55, 53]), "A7": (45, 40, [61, 55, 52]),
    }
    chords = "Am Am Dm Dm E7 E7 Am Am  C G7 C A7 Dm Am E7 E7  Am Am Dm Dm E7 E7 Am E7".split()
    breaks = {7, 15}  # Bars that end in "cha, cha, chá"
    for bar, chord in enumerate(chords):
        root, fifth, stab = harmony[chord]
        at = bar * 4 * beat
        ends = bar in breaks
        for when, midi, length in ((0, root, .32), (1.5, fifth, .2), (3, root, .3)):
            if not (ends and when > 1):
                mix.add(at + when * beat, blow("tuba", midi, length), .8)
        for eighth in range(8):
            if not (ends and eighth > 3):
                mix.tambourine(at + eighth * beat / 2, .16 if eighth % 2 else .09)
        mix.bombo(at, .35)
        accents = [(2, .3), (2.5, .3), (3, .45)] if ends else [(1, .16), (3, .2), (3.5, .2)]
        for when, force in accents:
            mix.hit(at + when * beat, f"Snare2-HitSN_v7_rr{1 + int(when) % 2}_Sum", force, .25)
        for when in (2, 2.5, 3) if ends else (1, 3.5):
            for i, midi in enumerate(stab):
                sound = blow("trombone short", midi, .11)
                mix.add(at + when * beat, pan(muffle(sound, np.full(len(sound), .55)), .4 - .3 * i), .5 if ends else .28)

    def sing(kit, first_bar, tune, volume, side, open_bell):
        for bar, notes in enumerate(tune):
            for eighth, midi, length in notes:
                hold = length * beat / 2
                late = rng.uniform(.004, .018)  # A bit behind the beat, in no hurry
                scoop = lambda t: -.8 * np.exp(-t / .035) + .22 * np.sin(2 * np.pi * 5.3 * t) * np.clip((t - .22) / .2, 0, 1)
                sound = blow(kit, midi, hold * (.82 if length > 1 else .6), scoop, .08)
                mix.add((first_bar + bar) * 4 * beat + eighth * beat / 2 + late, pan(muffle(sound, np.full(len(sound), open_bell)), side), volume)

    theme = [
        [(1, 76, 1), (2, 76, 1), (3, 77, 1), (4, 76, 2), (6, 72, 2)], [(0, 69, 3)],
        [(1, 77, 1), (2, 77, 1), (3, 79, 1), (4, 77, 2), (6, 74, 2)], [(0, 69, 3)],
        [(1, 74, 1), (2, 74, 1), (3, 76, 1), (4, 74, 2), (6, 71, 2)], [(0, 68, 2), (2, 71, 2), (4, 74, 2), (6, 77, 1), (7, 76, 1)],
    ]
    answers = [[], [(4, 60, 1), (5, 59, 1), (6, 57, 2)], [], [(4, 62, 1), (5, 60, 1), (6, 57, 2)]]
    for first_bar, close in ((0, [[(0, 76, 2), (2, 72, 2), (4, 69, 4)], [(4, 72, 1), (5, 71, 1), (6, 69, 2)]]),
                             (16, [[(0, 76, 2), (2, 72, 2), (4, 81, 4)], [(0, 80, 2), (2, 76, 2), (4, 74, 2), (6, 71, 2)]])):
        sing("muted trumpet", first_bar, theme + close, .62, -.25, .8)
        sing("trombone", first_bar, answers, .75, .35, .6)
    middle = [
        [(0, 64, 3), (3, 62, 1), (4, 60, 2), (6, 64, 2)], [(0, 65, 3), (3, 64, 1), (4, 62, 2), (6, 59, 2)],
        [(0, 64, 3), (3, 62, 1), (4, 60, 2), (6, 64, 2)], [(0, 61, 3), (3, 64, 1), (4, 67, 4)],
        [(0, 65, 3), (3, 64, 1), (4, 62, 2), (6, 65, 2)], [(0, 64, 3), (3, 62, 1), (4, 60, 2), (6, 57, 2)],
        [(0, 59, 2), (2, 62, 2), (4, 65, 2), (6, 62, 2)], [(0, 64, 3)],
    ]
    sing("trombone", 8, middle, .62, .2, .65)
    replies = [[(6, 79, 1), (7, 76, 1)], [(6, 77, 1), (7, 74, 1)], [(6, 79, 1), (7, 76, 1)], [], [(6, 77, 1), (7, 81, 1)], [(6, 76, 1), (7, 72, 1)]]
    sing("muted trumpet", 8, replies, .4, -.4, .75)
    mix.save("waiting", -20, loop=True)


OUTPUT.mkdir(parents=True, exist_ok=True)
for piece in (roll, star, happy, wink, dizzy, asleep, waiting):
    piece()
