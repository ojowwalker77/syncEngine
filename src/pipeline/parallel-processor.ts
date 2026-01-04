import { Effect, Duration } from "effect"
import { ProcessService, ProcessServiceLive } from '../effect/services'
import {
  PythonTimeoutError,
  PythonScriptError,
  TranscriptionFailedError,
  NoWordsFoundError,
  InvalidTranscriptError,
} from '../effect/errors'
import { Processor } from '../processing/processor'
import { DEFAULT_PROCESSING_CONFIG } from '../types/config'
import type { ChapterSegment, ChapterResult } from './types'
import { join, dirname } from 'path'

// ============================================================================
// TYPES
// ============================================================================

export interface ParallelProcessorConfig {
  pythonPath: string
  timeout: number
  qualityModel: string
  language: string
  maxConcurrency: number
}

interface RawTranscriptionResult {
  success: boolean
  error?: string
  words: Array<{ word: string; start: number; end: number; probability: number }>
}

// ============================================================================
// EFFECT IMPLEMENTATION
// ============================================================================

const getScriptPath = () =>
  join(dirname(dirname(import.meta.dir)), 'python', 'transcribe.py')

/**
 * Process a single chapter segment with quality transcription
 */
const processChapter = (
  segment: ChapterSegment,
  config: ParallelProcessorConfig
): Effect.Effect<
  ChapterResult,
  | PythonTimeoutError
  | PythonScriptError
  | TranscriptionFailedError
  | NoWordsFoundError
  | InvalidTranscriptError,
  ProcessService
> =>
  Effect.gen(function* () {
    const process = yield* ProcessService
    const startTime = Date.now()

    // Run quality transcription
    const scriptPath = getScriptPath()
    const result = yield* process.spawnUnchecked({
      cmd: [
        config.pythonPath,
        scriptPath,
        segment.audioPath,
        '--language', config.language,
        '--model', config.qualityModel,
      ],
      timeout: Duration.millis(config.timeout),
    })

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

    if (!parsed.success) {
      return yield* Effect.fail(
        new TranscriptionFailedError({
          reason: parsed.error ?? 'Unknown error',
          audioFile: segment.audioPath,
        })
      )
    }

    if (!parsed.words || parsed.words.length === 0) {
      return yield* Effect.fail(new NoWordsFoundError({ audioFile: segment.audioPath }))
    }

    // Process through segmentation and timing optimization
    const processor = new Processor(DEFAULT_PROCESSING_CONFIG)
    const processed = yield* Effect.promise(() => processor.process(parsed.words))

    // Build transcript from words
    const transcript = parsed.words.map(w => w.word).join(' ')

    const processingTime = Date.now() - startTime

    return {
      chapter: segment.chapter,
      segments: processed.segments,
      words: processed.words,
      transcript,
      metadata: {
        processing_time_ms: processingTime,
        word_count: parsed.words.length,
        segment_count: processed.segments.length,
      },
    } satisfies ChapterResult
  })

/**
 * Process all chapters in parallel with controlled concurrency.
 * Uses Effect.forEach for automatic concurrency management.
 */
export const processChapters = (
  segments: ChapterSegment[],
  config: ParallelProcessorConfig,
  onProgress?: (completed: number, total: number, chapter: string) => void
): Effect.Effect<
  ChapterResult[],
  | PythonTimeoutError
  | PythonScriptError
  | TranscriptionFailedError
  | NoWordsFoundError
  | InvalidTranscriptError,
  ProcessService
> =>
  Effect.gen(function* () {
    let completedCount = 0
    const total = segments.length

    // Use Effect.forEach with concurrency for parallel processing
    const results = yield* Effect.forEach(
      segments,
      (segment) =>
        processChapter(segment, config).pipe(
          Effect.tap(() => {
            completedCount++
            onProgress?.(completedCount, total, segment.chapter.title)
            return Effect.void
          })
        ),
      { concurrency: config.maxConcurrency }
    )

    // Sort by chapter number to maintain order
    return results.sort((a, b) => a.chapter.chapter_number - b.chapter.chapter_number)
  })

// ============================================================================
// CLASS WRAPPER (for backward compatibility during migration)
// ============================================================================

export class ParallelProcessor {
  private config: ParallelProcessorConfig

  constructor(config: ParallelProcessorConfig) {
    this.config = config
  }

  async processChapters(
    segments: ChapterSegment[],
    onProgress?: (completed: number, total: number, chapter: string) => void
  ): Promise<ChapterResult[]> {
    const program = processChapters(segments, this.config, onProgress)

    return Effect.runPromise(program.pipe(Effect.provide(ProcessServiceLive)))
  }

  async processSingleChapter(segment: ChapterSegment): Promise<ChapterResult> {
    const program = processChapter(segment, this.config)

    return Effect.runPromise(program.pipe(Effect.provide(ProcessServiceLive)))
  }

  static estimateTimeRemaining(
    completedChapters: ChapterResult[],
    remainingChapters: number
  ): number {
    if (completedChapters.length === 0) return 0

    const avgTime =
      completedChapters.reduce((sum, ch) => sum + ch.metadata.processing_time_ms, 0) /
      completedChapters.length

    return avgTime * remainingChapters
  }
}
