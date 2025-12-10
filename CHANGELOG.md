# Changelog

## [1.1.0] - 2025-12-10

### Added
- `--preprocess` CLI flag for FFmpeg audio preprocessing
- FFMPEG column in interactive mode options picker
- Audio preprocessor module (`src/transcription/audio-preprocessor.ts`)

### Changed
- Audio files can now be converted to 16kHz mono WAV before transcription
- Preprocessed temp files are automatically cleaned up after transcription

### Technical Details
FFmpeg preprocessing converts audio to Whisper's native format:
- Sample rate: 16kHz (Whisper's internal rate)
- Channels: Mono
- Format: WAV (PCM)

This reduces format decoding overhead, especially beneficial for:
- Large audio files
- Non-WAV formats (MP3, M4A, etc.)
- Slower Whisper models (medium, large)

## [1.0.0] - 2025-12-10

### Added
- Initial release
- Word-level transcription with timestamps
- Adaptive timing buffers based on complexity
- Intelligent segmentation (2-15 words per segment)
- Interactive CLI mode with file picker
- Support for multiple audio formats (MP3, WAV, M4A, FLAC, OGG, WebM, MP4)
- Multiple Whisper model sizes (tiny, base, small, medium, large)
- Multi-language support (en, pt, es, fr, de, it, ja, zh, ru, ko)
