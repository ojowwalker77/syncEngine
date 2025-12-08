<div align="center">

# Sync Engine

**High-precision audio transcription with word-level timestamps**

[![Bun](https://img.shields.io/badge/Bun-1.0+-black?logo=bun)](https://bun.sh)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

[Features](#features) • [Demo](#demo) • [Installation](#installation) • [Usage](#usage) • [Contributing](#contributing)

</div>

---

## Demo

https://github.com/user-attachments/assets/f3d924e4-c1fd-46d1-bdde-9a2fa07e4f3c

## Features

- **Word-Level Precision** — Each word gets accurate start/end timestamps with adaptive buffers
- **Smart Segmentation** — Automatically groups words into readable segments (2-15 words) based on pauses and punctuation
- **Interactive CLI** — Beautiful terminal UI with file picker, fuzzy search, and keyboard navigation
- **Zero Config** — Python environment auto-setup, no manual installation required
- **Two Output Modes**
  - `sync` — Full JSON with timestamps, segments, and analytics
  - `text` — Plain transcription for quick exports
- **Multi-Language** — English and Portuguese (Brazilian) support
- **Model Selection** — Choose from tiny, base, small, medium, or large Whisper models

## How It Works

```
Audio File → faster-whisper (Python) → Word Timestamps → Segmentation Engine → Timing Optimizer → JSON Output
```

1. **Transcription** — Uses faster-whisper for GPU-accelerated speech recognition
2. **Segmentation** — Groups words using weighted boundary scoring (pauses, punctuation, sentence structure)
3. **Timing** — Applies per-word complexity analysis with asymmetric buffers (60% lead-in, 40% trail-out)
4. **Indexing** — Creates time-bucket indices for O(log n) lookups

## Installation

```bash
git clone https://github.com/ojowwalker77/syncEngine.git
cd syncEngine
bun install
```

That's it. Python dependencies are installed automatically on first run.

## Usage

### Interactive Mode (Recommended)

```bash
bun run src/index.ts
```

1. Type `@` and select your audio file
2. Choose language, model, and output mode
3. Press Enter on **Use Selection**

### CLI Mode

```bash
# Basic usage
bun run src/index.ts audio.mp3

# With options
bun run src/index.ts audio.mp3 -l pt -m large

# Text-only output
bun run src/index.ts audio.mp3 --mode text
```

### Options

| Flag | Description | Default |
|------|-------------|---------|
| `-l, --language` | Language code (`en`, `pt`) | `en` |
| `-m, --model` | Whisper model size | `base` |
| `-o, --output` | Output file path | `outputs/<name>_sync.json` |
| `--mode` | Output mode (`sync`, `text`) | `sync` |
| `--verbose` | Detailed logging | `false` |

## Output Format

### Sync Mode (JSON)

```json
{
  "metadata": {
    "language": "en",
    "model": "base",
    "generated_at": "2024-12-08T..."
  },
  "segments": [
    {
      "id": 1,
      "start": 0.0,
      "end": 2.5,
      "text": "Hello world this is a test",
      "word_count": 6,
      "complexity": 0.35
    }
  ],
  "words": [
    {
      "Id": 1,
      "word": "Hello",
      "start": 0.0,
      "end": 0.4,
      "buffer_applied": 0.02
    }
  ],
  "analytics": {
    "total_words": 1250,
    "total_duration": 180.5,
    "words_per_minute": 145
  }
}
```

### Text Mode

Plain transcription saved as `.txt` file.

## Project Structure

```
syncEngine/
├── src/
│   ├── cli/              # Terminal UI and argument parsing
│   ├── processing/
│   │   ├── segmentation/ # Word grouping algorithms
│   │   ├── timing/       # Buffer calculation and optimization
│   │   └── indexing/     # Performance indices
│   ├── transcription/    # Python bridge and setup
│   ├── output/           # JSON builder and analytics
│   └── types/            # TypeScript definitions
├── python/
│   └── transcribe.py     # faster-whisper wrapper
└── outputs/              # Generated files (gitignored)
```

## Requirements

- **Bun** 1.0+
- **Python** 3.10-3.12 (auto-installed via Homebrew on macOS)
- **macOS** (for automatic dependency installation)

## Contributing

Contributions are welcome! Here are some ways you can help:

### Development

```bash
# Clone and install
git clone https://github.com/ojowwalker77/syncEngine.git
cd syncEngine
bun install

# Run in development
bun run src/index.ts

# Type check
bunx tsc --noEmit
```

### Pull Request Process

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes
4. Push to your branch
5. Open a Pull Request

## Roadmap

- [ ] Subtitle export (SRT, VTT, ASS)
- [ ] Speaker diarization
- [ ] Batch processing
- [ ] Real-time streaming transcription

## License

MIT

---

<div align="center">

**[Report Bug](https://github.com/ojowwalker77/syncEngine/issues)** • **[Request Feature](https://github.com/ojowwalker77/syncEngine/issues)**

</div>
