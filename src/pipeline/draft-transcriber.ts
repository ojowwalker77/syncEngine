import { Effect, Duration } from "effect"
import { join, dirname } from 'path'
import { FileService, ProcessService } from '../effect/services'
import {
  FileNotFoundError,
  PythonTimeoutError,
  PythonScriptError,
  TranscriptionFailedError,
  NoWordsFoundError,
  InvalidTranscriptError,
} from '../effect/errors'
import type { DraftTranscript } from './types'

// ============================================================================
// TYPES
// ============================================================================

export interface DraftTranscriberConfig {
  pythonPath: string
  timeout: number
  model: string // e.g., 'tiny', 'base'
}

interface RawTranscriptionResult {
  success: boolean
  error?: string
  duration_seconds: number
  word_count: number
  language: string
  transcript: string
  words: Array<{ word: string; start: number; end: number; probability: number }>
  metadata?: {
    model?: string
    processing_time_ms?: number
  }
}

// ============================================================================
// EFFECT IMPLEMENTATION
// ============================================================================

const getScriptPath = () =>
  join(dirname(dirname(import.meta.dir)), 'python', 'transcribe_fast.py')

/**
 * Draft transcription Effect - validates file exists, runs Python script,
 * parses result into DraftTranscript
 */
export const draftTranscribe = (
  audioFile: string,
  language: string,
  config: DraftTranscriberConfig,
  onProgress?: (message: string) => void
): Effect.Effect<
  DraftTranscript,
  | FileNotFoundError
  | PythonTimeoutError
  | PythonScriptError
  | TranscriptionFailedError
  | NoWordsFoundError
  | InvalidTranscriptError,
  FileService | ProcessService
> =>
  Effect.gen(function* () {
    const files = yield* FileService
    const process = yield* ProcessService

    // Validate audio file exists
    const exists = yield* files.exists(audioFile)
    if (!exists) {
      return yield* Effect.fail(new FileNotFoundError({ path: audioFile }))
    }

    onProgress?.(`Starting draft transcription with ${config.model} model...`)

    // Run Python transcription script
    const scriptPath = getScriptPath()
    const result = yield* process.spawnUnchecked({
      cmd: [
        config.pythonPath,
        scriptPath,
        audioFile,
        '--language', language,
        '--model', config.model,
      ],
      timeout: Duration.millis(config.timeout),
    })

    // Log stderr if not just warnings
    if (result.stderr && !result.stderr.includes('UserWarning')) {
      onProgress?.(`Whisper: ${result.stderr.slice(0, 200)}`)
    }

    // Check exit code
    if (result.exitCode !== 0) {
      return yield* Effect.fail(
        new PythonScriptError({
          exitCode: result.exitCode,
          stderr: result.stderr,
        })
      )
    }

    // Parse JSON result
    const parsed = yield* Effect.try({
      try: () => JSON.parse(result.stdout) as RawTranscriptionResult,
      catch: (e) =>
        new InvalidTranscriptError({
          reason: `Failed to parse JSON: ${e}. Output: ${result.stdout.slice(0, 500)}`,
        }),
    })

    // Validate success
    if (!parsed.success) {
      return yield* Effect.fail(
        new TranscriptionFailedError({
          reason: parsed.error ?? 'Unknown error',
          audioFile,
        })
      )
    }

    // Validate words exist
    if (!parsed.words || parsed.words.length === 0) {
      return yield* Effect.fail(new NoWordsFoundError({ audioFile }))
    }

    // Transform to DraftTranscript
    return {
      audio_file: audioFile,
      duration_seconds: parsed.duration_seconds,
      word_count: parsed.word_count,
      language: parsed.language,
      transcript: parsed.transcript,
      words: parsed.words,
      metadata: {
        model: parsed.metadata?.model ?? config.model,
        processing_time_ms: parsed.metadata?.processing_time_ms ?? 0,
        timestamp: new Date().toISOString(),
      },
    } satisfies DraftTranscript
  })

// ============================================================================
// CLASS WRAPPER (for backward compatibility during migration)
// ============================================================================

export class DraftTranscriber {
  private config: DraftTranscriberConfig

  constructor(config: DraftTranscriberConfig) {
    this.config = config
  }

  /**
   * Transcribe audio file using Effect internally.
   * This method bridges the old Promise-based API with Effect.
   */
  async transcribe(
    audioFile: string,
    language: string,
    onProgress?: (message: string) => void
  ): Promise<DraftTranscript> {
    const { FileServiceLive, ProcessServiceLive } = await import('../effect/services')
    const { Layer } = await import('effect')

    const services = Layer.merge(FileServiceLive, ProcessServiceLive)

    const program = draftTranscribe(audioFile, language, this.config, onProgress)

    return Effect.runPromise(
      program.pipe(Effect.provide(services))
    )
  }
}
