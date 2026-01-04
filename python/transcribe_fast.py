#!/usr/bin/env python3
"""
Speed-optimized transcription script for draft pass.
Uses minimal quality settings for maximum speed.
Only handles raw transcription - all processing done in Bun/TypeScript.
"""
import sys
import json
import argparse
import time
from faster_whisper import WhisperModel


def transcribe_fast(audio_file: str, language: str, model_name: str) -> dict:
    """Run fast transcription for draft pass."""
    start_time = time.time()

    try:
        # Use int8 quantization for faster inference
        # On CPU, int8 is significantly faster than float32
        model = WhisperModel(
            model_name,
            device="cpu",
            compute_type="int8"  # Faster than float32
        )

        segments, info = model.transcribe(
            audio_file,
            word_timestamps=True,
            language=language,
            # Speed optimizations
            condition_on_previous_text=False,  # Faster, prevents hallucination loops
            no_speech_threshold=0.5,           # More aggressive silence detection
            vad_filter=True,                   # Skip silent sections
            vad_parameters={
                "min_silence_duration_ms": 100,  # Faster silence detection
                "speech_pad_ms": 100             # Less padding
            },
            beam_size=1,      # Greedy decoding (fastest)
            best_of=1,        # No candidate comparison
            temperature=0.0,  # Deterministic output
            compression_ratio_threshold=2.4,   # Default, avoid re-transcription
            log_prob_threshold=-1.0,           # Default
            without_timestamps=False,          # We need timestamps
        )

        words = []
        full_text_parts = []

        for segment in segments:
            if hasattr(segment, 'words') and segment.words:
                for word in segment.words:
                    words.append({
                        "word": word.word.strip(),
                        "start": round(word.start, 3),
                        "end": round(word.end, 3),
                        "probability": round(getattr(word, 'probability', 1.0), 3)
                    })
                    full_text_parts.append(word.word.strip())

        processing_time_ms = int((time.time() - start_time) * 1000)

        return {
            "success": True,
            "audio_file": audio_file,
            "duration_seconds": round(info.duration, 2),
            "language": info.language,
            "language_probability": round(info.language_probability, 3),
            "word_count": len(words),
            "transcript": " ".join(full_text_parts),
            "words": words,
            "metadata": {
                "model": model_name,
                "processing_time_ms": processing_time_ms,
                "mode": "fast"
            }
        }

    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "audio_file": audio_file,
            "language": language,
            "words": [],
            "transcript": ""
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description='Fast Whisper transcription for draft pass')
    parser.add_argument('audio_file', help='Path to audio file')
    parser.add_argument('--language', default='en', help='Language code')
    parser.add_argument('--model', default='tiny', help='Whisper model name (tiny recommended for speed)')

    args = parser.parse_args()
    result = transcribe_fast(args.audio_file, args.language, args.model)

    # Output JSON to stdout (Bun will capture this)
    print(json.dumps(result))
