#!/usr/bin/env python3
"""
Minimal transcription script for sync-engine.
Only handles raw transcription - all processing done in Bun/TypeScript.
"""
import sys
import json
import argparse
from faster_whisper import WhisperModel


def transcribe(audio_file: str, language: str, model_name: str) -> dict:
    """Run transcription and return raw word data."""
    try:
        model = WhisperModel(model_name, device="cpu", compute_type="float32")

        segments, info = model.transcribe(
            audio_file,
            word_timestamps=True,
            language=language,
            condition_on_previous_text=False,
            no_speech_threshold=0.3,
            vad_filter=True,
            vad_parameters={
                "min_silence_duration_ms": 80,
                "speech_pad_ms": 200
            },
            beam_size=5,
            best_of=5,
            temperature=0.0,
        )

        words = []
        for segment in segments:
            if hasattr(segment, 'words') and segment.words:
                for word in segment.words:
                    words.append({
                        "word": word.word.strip(),
                        "start": word.start,
                        "end": word.end,
                        "probability": getattr(word, 'probability', 1.0)
                    })

        return {
            "success": True,
            "language": info.language,
            "words": words
        }

    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "language": language,
            "words": []
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description='Minimal Whisper transcription')
    parser.add_argument('audio_file', help='Path to audio file')
    parser.add_argument('--language', default='en', help='Language code')
    parser.add_argument('--model', default='base', help='Whisper model name')

    args = parser.parse_args()
    result = transcribe(args.audio_file, args.language, args.model)

    # Output JSON to stdout (Bun will capture this)
    print(json.dumps(result))
