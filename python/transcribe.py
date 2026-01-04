#!/usr/bin/env python3
"""
Minimal transcription script for sync-engine.
Only handles raw transcription - all processing done in Bun/TypeScript.
"""
import sys
import json
import argparse
from faster_whisper import WhisperModel


def transcribe(audio_file: str, language: str, model_name: str, beam_size: int = 1) -> dict:
    """Run transcription and return raw word data."""
    try:
        # int8 is 2-3x faster than float32 on CPU with minimal quality loss
        model = WhisperModel(model_name, device="cpu", compute_type="int8")

        # Handle auto-detect: pass None for language
        lang_param = None if language == 'auto' else language

        segments, info = model.transcribe(
            audio_file,
            word_timestamps=True,
            language=lang_param,
            condition_on_previous_text=False,
            no_speech_threshold=0.3,
            vad_filter=True,
            vad_parameters={
                "min_silence_duration_ms": 80,
                "speech_pad_ms": 200
            },
            beam_size=beam_size,
            best_of=beam_size,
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
    parser.add_argument('--beam', type=int, default=1, help='Beam search size (1-5)')

    args = parser.parse_args()
    result = transcribe(args.audio_file, args.language, args.model, args.beam)

    # Output JSON to stdout (Bun will capture this)
    print(json.dumps(result))
