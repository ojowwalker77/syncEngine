# FFmpeg Chapter Splitting Examples

Examples for splitting audiobooks into chapters using FFmpeg.

## Basic Split Command

```bash
# Split at specific time (format: HH:MM:SS.mmm or seconds)
ffmpeg -i audiobook.mp3 -ss 0 -t 300.5 -c copy chapter_001.mp3
```

**Flags:**
- `-i` — Input file
- `-ss` — Start time (seconds or HH:MM:SS)
- `-t` — Duration (not end time!)
- `-c copy` — Copy codec (no re-encoding, fast)

## Split Multiple Chapters

```bash
# Chapter 1: 0s to 5m 30.5s (duration: 330.5s)
ffmpeg -i audiobook.mp3 -ss 0 -t 330.5 -c copy chapter_001.mp3

# Chapter 2: 5m 30.5s to 12m 15.2s (duration: 404.7s)
ffmpeg -i audiobook.mp3 -ss 330.5 -t 404.7 -c copy chapter_002.mp3

# Chapter 3: 12m 15.2s to 18m 42.8s (duration: 387.6s)
ffmpeg -i audiobook.mp3 -ss 735.2 -t 387.6 -c copy chapter_003.mp3
```

## Using Time Format (HH:MM:SS)

```bash
# Chapter 1: Start at 0, duration 5 minutes 30.5 seconds
ffmpeg -i audiobook.mp3 -ss 00:00:00.000 -t 00:05:30.500 -c copy chapter_001.mp3

# Chapter 2: Start at 5:30.5, duration 6 minutes 44.7 seconds
ffmpeg -i audiobook.mp3 -ss 00:05:30.500 -t 00:06:44.700 -c copy chapter_002.mp3
```

## Get Audio Duration

```bash
# Get duration in seconds
ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 audiobook.mp3

# Get duration in HH:MM:SS format
ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 -sexagesimal audiobook.mp3
```

## Batch Split Script

Create `split-chapters.sh`:

```bash
#!/bin/bash
# Usage: ./split-chapters.sh audiobook.mp3 breakpoints.json

INPUT="$1"
BREAKPOINTS="$2"
OUTPUT_DIR="chapters"

mkdir -p "$OUTPUT_DIR"

# Parse breakpoints.json and split
# (Assuming Claude Code generates the ffmpeg commands)
```

## Example Breakpoints Format

When Claude Code analyzes your draft transcript, it provides breakpoints in this format:

```json
{
  "chapters": [
    {
      "chapter_number": 1,
      "title": "Down the Rabbit Hole",
      "start_time": 0.0,
      "end_time": 330.5
    },
    {
      "chapter_number": 2,
      "title": "The Pool of Tears",
      "start_time": 330.5,
      "end_time": 735.2
    }
  ]
}
```

To convert to FFmpeg commands:

```bash
# From breakpoints, calculate duration: end_time - start_time
# Chapter 1: duration = 330.5 - 0 = 330.5s
ffmpeg -i audiobook.mp3 -ss 0 -t 330.5 -c copy chapters/chapter_001.mp3

# Chapter 2: duration = 735.2 - 330.5 = 404.7s
ffmpeg -i audiobook.mp3 -ss 330.5 -t 404.7 -c copy chapters/chapter_002.mp3
```

## Tips

1. **Always use `-c copy`** for speed — avoids re-encoding
2. **Duration, not end time** — `-t` is duration from `-ss`, not absolute end
3. **Pad chapter numbers** — Use `chapter_001.mp3` for proper sorting
4. **Check output** — Verify chapter boundaries with `ffprobe`
