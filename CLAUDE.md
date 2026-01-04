# Claude Code Integration

This document describes how Claude Code (Anthropic's CLI) integrates with sync-engine for audiobook chapter processing.

## Overview

Claude Code replaces external LLM APIs (like Gemini) for semantic chapter analysis. Instead of making API calls, you interact with Claude Code directly to analyze transcripts and split audio files.

## Pipeline Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                    AUDIOBOOK PROCESSING PIPELINE                     │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  1. DRAFT TRANSCRIPTION (automated)                                 │
│     ┌─────────────┐                                                 │
│     │ Full Audio  │ ──► sync-engine --model tiny ──► draft.json    │
│     └─────────────┘                                                 │
│                                                                     │
│  2. CHAPTER ANALYSIS (Claude Code)                                  │
│     ┌─────────────┐                                                 │
│     │ draft.json  │ ──► Claude analyzes semantic breaks             │
│     └─────────────┘     ──► Identifies chapter boundaries           │
│                         ──► Creates breakpoints.json                │
│                                                                     │
│  3. AUDIO SPLITTING (automated)                                     │
│     ┌─────────────┐                                                 │
│     │ breakpoints │ ──► ffmpeg splits at chapter times              │
│     └─────────────┘     ──► chapter_001.mp3, chapter_002.mp3, ...  │
│                                                                     │
│  4. QUALITY TRANSCRIPTION (automated)                               │
│     ┌─────────────┐                                                 │
│     │ Each chapter│ ──► sync-engine --model base --mode sync       │
│     └─────────────┘     ──► chapter_001_sync.json, ...             │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

## What Claude Code Does

### 1. Analyze Draft Transcript
When given a draft transcript, I identify:
- **Narrative shifts**: Changes in scene, time, or perspective
- **Topic changes**: New subjects or themes being introduced
- **Natural pause points**: Sentence boundaries with significant gaps
- **Word boundaries**: Exact word indices and timestamps for splits

### 2. Generate Breakpoints
I output a `breakpoints.json` file with:
```json
{
  "audio_file": "audiobook.mp3",
  "total_chapters": 3,
  "total_duration": 167.6,
  "chapters": [
    {
      "chapter_number": 1,
      "title": "Chapter Title",
      "start_time": 0.0,
      "end_time": 41.26,
      "start_word_index": 0,
      "end_word_index": 104,
      "summary": "Brief description of chapter content",
      "confidence": 0.95
    }
  ]
}
```

### 3. Generate FFmpeg Commands
I provide the exact ffmpeg commands to split audio:
```bash
ffmpeg -i audiobook.mp3 -ss 0.000 -t 41.260 -c copy chapter_001.mp3
ffmpeg -i audiobook.mp3 -ss 41.260 -t 50.020 -c copy chapter_002.mp3
```

## Usage

### Step 1: Generate Draft Transcript
```bash
bun run src/index.ts audiobook.mp3 -o draft.json --model tiny --mode text
```

### Step 2: Ask Claude to Analyze
Share the draft transcript with Claude Code and ask:
> "Analyze this transcript and identify chapter breaks. Create a breakpoints.json file."

### Step 3: Split Audio
Use the ffmpeg commands Claude provides, or run:
```bash
# Claude will provide specific commands based on your breakpoints
ffmpeg -i audiobook.mp3 -ss [start] -t [duration] -c copy chapter_XXX.mp3
```

### Step 4: Quality Transcription
```bash
# For each chapter file:
bun run src/index.ts chapter_001.mp3 -o chapter_001_sync.json --model base --mode sync
```

## Why This Approach?

1. **No API costs**: Claude Code is already part of your workflow
2. **Better context**: I can see the full transcript and understand narrative structure
3. **Interactive**: You can ask follow-up questions or request adjustments
4. **Transparent**: You see exactly how chapters are being split

## Example Session

```
You: Here's my draft transcript [paste draft.json]. Split this into chapters.

Claude: I've analyzed the transcript. I found 3 natural chapter breaks:
1. "Alice's Dilemma" (0:00-0:41) - Alice realizes she forgot the key
2. "Alice's Self-Reflection" (0:41-1:31) - Alice scolds herself
3. "The 'Eat Me' Cake" (1:31-2:47) - Alice finds and eats the cake

Here are the ffmpeg commands:
[commands]

And here's the breakpoints.json:
[json]
```

## Files Reference

| File | Purpose |
|------|---------|
| `draft.json` | Fast transcription of full audio (input for analysis) |
| `breakpoints.json` | Chapter boundaries with timestamps (Claude creates this) |
| `chapter_XXX.mp3` | Individual chapter audio files |
| `chapter_XXX_sync.json` | Word-level sync data for each chapter |
