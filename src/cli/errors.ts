export enum ErrorCode {
  // Input errors
  FILE_NOT_FOUND = 'FILE_NOT_FOUND',
  INVALID_AUDIO_FORMAT = 'INVALID_AUDIO_FORMAT',
  INVALID_LANGUAGE = 'INVALID_LANGUAGE',

  // Python subprocess errors
  PYTHON_NOT_FOUND = 'PYTHON_NOT_FOUND',
  PYTHON_SCRIPT_ERROR = 'PYTHON_SCRIPT_ERROR',
  PYTHON_TIMEOUT = 'PYTHON_TIMEOUT',
  TRANSCRIPTION_FAILED = 'TRANSCRIPTION_FAILED',

  // Processing errors
  NO_WORDS_FOUND = 'NO_WORDS_FOUND',
  SEGMENTATION_FAILED = 'SEGMENTATION_FAILED',
  INVALID_TIMESTAMPS = 'INVALID_TIMESTAMPS',

  // Output errors
  OUTPUT_WRITE_FAILED = 'OUTPUT_WRITE_FAILED',
  INVALID_OUTPUT_PATH = 'INVALID_OUTPUT_PATH',
}

export class SyncEngineError extends Error {
  constructor(
    message: string,
    public code: ErrorCode,
    public details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'SyncEngineError';
  }
}

export function getSuggestions(code: ErrorCode): string[] {
  switch (code) {
    case ErrorCode.FILE_NOT_FOUND:
      return ['Check that the file path is correct', 'Ensure the file exists'];
    case ErrorCode.PYTHON_NOT_FOUND:
      return ['Install Python 3.8+', 'Set --python if Python is not in PATH'];
    case ErrorCode.PYTHON_TIMEOUT:
      return ['Try a shorter audio file', 'Use --timeout to increase the limit'];
    case ErrorCode.NO_WORDS_FOUND:
      return ['Check that the audio contains speech', 'Try a different language with --language'];
    case ErrorCode.TRANSCRIPTION_FAILED:
      return ['Check the audio file is valid', 'Try a different Whisper model'];
    default:
      return [];
  }
}
