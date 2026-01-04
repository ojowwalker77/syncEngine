import { Data } from "effect"

// ============================================================================
// FILE SYSTEM ERRORS
// ============================================================================

export class FileNotFoundError extends Data.TaggedError("FileNotFoundError")<{
  readonly path: string
}> {}

export class FileWriteError extends Data.TaggedError("FileWriteError")<{
  readonly path: string
  readonly cause: string
}> {}

// ============================================================================
// PYTHON/SUBPROCESS ERRORS
// ============================================================================

export class PythonTimeoutError extends Data.TaggedError("PythonTimeoutError")<{
  readonly timeout: number
  readonly command: string
}> {}

export class PythonScriptError extends Data.TaggedError("PythonScriptError")<{
  readonly exitCode: number
  readonly stderr: string
}> {}

export class PythonNotFoundError extends Data.TaggedError("PythonNotFoundError")<{
  readonly searchedPaths: readonly string[]
}> {}

// ============================================================================
// TRANSCRIPTION ERRORS
// ============================================================================

export class TranscriptionFailedError extends Data.TaggedError("TranscriptionFailedError")<{
  readonly reason: string
  readonly audioFile?: string
}> {}

export class NoWordsFoundError extends Data.TaggedError("NoWordsFoundError")<{
  readonly audioFile: string
}> {}

export class InvalidTranscriptError extends Data.TaggedError("InvalidTranscriptError")<{
  readonly reason: string
}> {}

// ============================================================================
// FFMPEG ERRORS
// ============================================================================

export class FFmpegError extends Data.TaggedError("FFmpegError")<{
  readonly command: readonly string[]
  readonly stderr: string
  readonly exitCode: number
}> {}

export class FFmpegTimeoutError extends Data.TaggedError("FFmpegTimeoutError")<{
  readonly timeout: number
  readonly operation: string
}> {}

export class FFprobeError extends Data.TaggedError("FFprobeError")<{
  readonly stderr: string
}> {}

// ============================================================================
// PIPELINE ERRORS
// ============================================================================

export class PipelinePhaseError extends Data.TaggedError("PipelinePhaseError")<{
  readonly phase: string
  readonly cause: unknown
}> {}

export class ChapterParseError extends Data.TaggedError("ChapterParseError")<{
  readonly rawResponse: string
  readonly reason: string
}> {}

// ============================================================================
// UNION TYPE FOR PATTERN MATCHING
// ============================================================================

export type SyncEngineError =
  // File system
  | FileNotFoundError
  | FileWriteError
  // Python/subprocess
  | PythonTimeoutError
  | PythonScriptError
  | PythonNotFoundError
  // Transcription
  | TranscriptionFailedError
  | NoWordsFoundError
  | InvalidTranscriptError
  // FFmpeg
  | FFmpegError
  | FFmpegTimeoutError
  | FFprobeError
  // Pipeline
  | PipelinePhaseError
  | ChapterParseError
