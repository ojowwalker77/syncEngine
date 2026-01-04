#!/bin/bash
# Sync Engine Benchmark Script
# Runs transcription across all Whisper model sizes and saves results

set -e

AUDIO_FILE="${1:-}"
OUTPUT_DIR="${2:-benchmark/results}"

if [ -z "$AUDIO_FILE" ]; then
    echo "Usage: ./benchmark/run.sh <audio_file> [output_dir]"
    echo ""
    echo "Example:"
    echo "  ./benchmark/run.sh audio/chapter_001.mp3"
    echo "  ./benchmark/run.sh audio/test.mp3 benchmark/my_results"
    exit 1
fi

if [ ! -f "$AUDIO_FILE" ]; then
    echo "Error: Audio file not found: $AUDIO_FILE"
    exit 1
fi

# Get base name without extension
BASENAME=$(basename "$AUDIO_FILE" | sed 's/\.[^.]*$//')

# Create output directory
mkdir -p "$OUTPUT_DIR"

echo "========================================"
echo "Sync Engine Benchmark"
echo "========================================"
echo "Audio: $AUDIO_FILE"
echo "Output: $OUTPUT_DIR"
echo ""

# Models to benchmark
MODELS=("tiny" "base" "small" "medium")

for MODEL in "${MODELS[@]}"; do
    echo "----------------------------------------"
    echo "Running $MODEL model..."
    echo "----------------------------------------"

    OUTPUT_FILE="$OUTPUT_DIR/${BASENAME}_${MODEL}.json"

    # Run with timing
    START=$(date +%s.%N)
    bun run src/index.ts "$AUDIO_FILE" -m "$MODEL" --mode sync -o "$OUTPUT_FILE" --quiet
    END=$(date +%s.%N)

    # Calculate duration
    DURATION=$(echo "$END - $START" | bc)

    echo "  Time: ${DURATION}s"
    echo "  Output: $OUTPUT_FILE"
    echo ""
done

echo "========================================"
echo "Benchmark complete!"
echo "Results saved to: $OUTPUT_DIR"
echo "========================================"
