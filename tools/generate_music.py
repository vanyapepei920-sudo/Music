import json
import math
import struct
import wave
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MUSIC = ROOT / "musics"
SAMPLE_RATE = 22050
TRACKS = [
    {
        "id": 10001,
        "file": "morning-light.wav",
        "title": "Утренний свет",
        "album": "Тихие мелодии",
        "bpm": 96,
        "chords": [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
        "melody": [72, None, 76, 74, 71, None, 67, None, 69, None, 72, 76, 74, None, 71, None],
    },
    {
        "id": 10002,
        "file": "quiet-space.wav",
        "title": "Тихий космос",
        "album": "Тихие мелодии",
        "bpm": 82,
        "chords": [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]],
        "melody": [69, None, 72, None, 76, None, 72, 71, 69, None, 64, None, 67, None, 72, None],
    },
    {
        "id": 10003,
        "file": "city-lights.wav",
        "title": "Городские огни",
        "album": "После заката",
        "bpm": 112,
        "chords": [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]],
        "melody": [72, 76, 79, None, 76, 74, 72, 67, 69, 72, 76, None, 74, 71, 67, None],
    },
    {
        "id": 10004,
        "file": "soft-rain.wav",
        "title": "Нежный дождь",
        "album": "Тихие мелодии",
        "bpm": 88,
        "chords": [[65, 69, 72], [60, 64, 67], [57, 60, 64], [53, 57, 60]],
        "melody": [77, None, 76, 72, None, 69, 72, None, 74, None, 72, 69, None, 65, 69, None],
    },
    {
        "id": 10005,
        "file": "garden.wav",
        "title": "Зелёный сад",
        "album": "Медленный ритм",
        "bpm": 102,
        "chords": [[60, 64, 67], [62, 65, 69], [55, 59, 62], [57, 60, 64]],
        "melody": [72, None, 74, 76, 79, None, 76, 74, 72, None, 67, 69, 72, None, 74, None],
    },
    {
        "id": 10006,
        "file": "first-stars.wav",
        "title": "Первые звёзды",
        "album": "После заката",
        "bpm": 90,
        "chords": [[57, 60, 64], [55, 59, 62], [53, 57, 60], [60, 64, 67]],
        "melody": [69, None, 72, 76, None, 74, 72, None, 71, None, 74, 79, 76, None, 72, None],
    },
]


def midi_frequency(note):
    return 440.0 * (2.0 ** ((note - 69) / 12.0))


def add_note(samples, note, start, duration, volume, voice):
    start_frame = max(0, int(start * SAMPLE_RATE))
    length = min(len(samples) - start_frame, int((duration + 0.22) * SAMPLE_RATE))
    frequency = midi_frequency(note)
    for offset in range(length):
        time = offset / SAMPLE_RATE
        if time < duration:
            if voice == "pad":
                envelope = min(1.0, time / 0.18) * min(1.0, (duration - time) / 0.24)
                tone = math.sin(2 * math.pi * frequency * time)
                tone += 0.12 * math.sin(4 * math.pi * frequency * time)
            else:
                envelope = min(1.0, time / 0.018) * math.exp(-2.5 * time / duration)
                tone = math.sin(2 * math.pi * frequency * time)
                tone += 0.23 * math.sin(4 * math.pi * frequency * time)
                tone += 0.08 * math.sin(6 * math.pi * frequency * time)
        else:
            release = time - duration
            envelope = max(0.0, 1.0 - release / 0.22) * math.exp(-3.5 * release)
            tone = math.sin(2 * math.pi * frequency * time)
        samples[start_frame + offset] += volume * envelope * tone


def generate(track):
    beat = 60.0 / track["bpm"]
    duration = 8 * 4 * beat
    frames = int(duration * SAMPLE_RATE)
    samples = [0.0] * frames
    bar_length = beat * 4

    for bar in range(8):
        chord = track["chords"][bar % len(track["chords"])]
        start = bar * bar_length
        for note in chord:
            add_note(samples, note, start, bar_length * 0.9, 0.035, "pad")
        add_note(samples, chord[0] - 24, start, beat * 1.7, 0.11, "pluck")
        add_note(samples, chord[0] - 24, start + beat * 2, beat * 1.5, 0.075, "pluck")

    step = beat / 2
    for position in range(64):
        note = track["melody"][position % len(track["melody"])]
        if note is not None:
            add_note(samples, note, position * step, step * 0.76, 0.105, "pluck")

    fade_frames = int(SAMPLE_RATE * 0.35)
    for index in range(fade_frames):
        samples[index] *= index / fade_frames
        samples[-index - 1] *= index / fade_frames

    peak = max(abs(sample) for sample in samples) or 1.0
    scale = 0.88 / peak
    output = bytearray()
    for sample in samples:
        output.extend(struct.pack("<h", int(max(-1.0, min(1.0, sample * scale)) * 32767)))

    with wave.open(str(MUSIC / track["file"]), "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(SAMPLE_RATE)
        audio.writeframes(output)


if __name__ == "__main__":
    MUSIC.mkdir(parents=True, exist_ok=True)
    catalog = []
    for item in TRACKS:
        generate(item)
        print(f"Generated {item['file']}")
        catalog.append({
            "trackId": item["id"],
            "trackName": item["title"],
            "artistName": "Волна · CC0",
            "collectionName": item["album"],
            "artworkUrl100": "./musics/cover.svg",
            "previewUrl": f"./musics/{item['file']}",
            "trackTimeMillis": round(8 * 4 * 60 / item["bpm"] * 1000),
        })
    (MUSIC / "catalog.json").write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
