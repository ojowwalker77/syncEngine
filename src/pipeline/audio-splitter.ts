import { Effect, Duration } from "effect"
import { join, basename, extname } from 'path'
import { FileService, ProcessService } from '../effect/services'
import {
  FileNotFoundError,
  FileWriteError,
  FFmpegError,
  FFmpegTimeoutError,
  FFprobeError,
  PythonTimeoutError,
} from '../effect/errors'
import type { BreakpointsResult, ChapterSegment, SplitResult } from './types'

// ============================================================================
// TYPES
// ============================================================================

export interface AudioSplitterConfig {
  timeout: number // per-segment timeout in ms
}

// ============================================================================
// EFFECT IMPLEMENTATION
// ============================================================================

/**
 * Extract a single audio segment using FFmpeg with lossless copy.
 * Falls back to re-encoding if copy fails.
 */
const extractSegment = (
  inputFile: string,
  outputFile: string,
  startTime: number,
  endTime: number,
  timeout: number
): Effect.Effect<
  void,
  FFmpegError | FFmpegTimeoutError | PythonTimeoutError,
  ProcessService
> =>
  Effect.gen(function* () {
    const process = yield* ProcessService
    const duration = endTime - startTime

    // Try lossless copy first
    const copyResult = yield* process.spawnUnchecked({
      cmd: [
        'ffmpeg',
        '-y',
        '-i', inputFile,
        '-ss', startTime.toFixed(3),
        '-t', duration.toFixed(3),
        '-c', 'copy',
        '-avoid_negative_ts', 'make_zero',
        outputFile,
      ],
      timeout: Duration.millis(timeout),
    })

    if (copyResult.exitCode === 0) {
      return
    }

    // Check if it's a codec/format issue - try re-encoding
    if (
      copyResult.stderr.includes('codec') ||
      copyResult.stderr.includes('Invalid')
    ) {
      const wavOutput = outputFile.replace(extname(outputFile), '.wav')
      const encodeResult = yield* process.spawnUnchecked({
        cmd: [
          'ffmpeg',
          '-y',
          '-i', inputFile,
          '-ss', startTime.toFixed(3),
          '-t', duration.toFixed(3),
          '-c:a', 'pcm_s16le',
          '-ar', '16000',
          '-ac', '1',
          wavOutput,
        ],
        timeout: Duration.millis(timeout),
      })

      if (encodeResult.exitCode !== 0) {
        return yield* Effect.fail(
          new FFmpegError({
            command: ['ffmpeg', 're-encode'],
            stderr: encodeResult.stderr.slice(-500),
            exitCode: encodeResult.exitCode,
          })
        )
      }

      return
    }

    // Unknown failure
    return yield* Effect.fail(
      new FFmpegError({
        command: ['ffmpeg', 'copy'],
        stderr: copyResult.stderr.slice(-500),
        exitCode: copyResult.exitCode,
      })
    )
  })

/**
 * Split audio file by chapter breakpoints using FFmpeg
 */
export const splitByChapters = (
  audioFile: string,
  breakpoints: BreakpointsResult,
  outputDir: string,
  timeout: number,
  onProgress?: (chapter: number, total: number, message: string) => void
): Effect.Effect<
  SplitResult,
  | FileNotFoundError
  | FileWriteError
  | FFmpegError
  | FFmpegTimeoutError
  | PythonTimeoutError,
  FileService | ProcessService
> =>
  Effect.gen(function* () {
    const files = yield* FileService

    // Validate audio file exists
    const exists = yield* files.exists(audioFile)
    if (!exists) {
      return yield* Effect.fail(new FileNotFoundError({ path: audioFile }))
    }

    // Create chapters directory
    const chaptersDir = join(outputDir, 'chapters')
    yield* files.mkdir(chaptersDir)

    const audioBaseName = basename(audioFile, extname(audioFile))
    const audioExt = extname(audioFile)

    // Process chapters with Effect.forEach for controlled concurrency
    const segments = yield* Effect.forEach(
      breakpoints.chapters,
      (chapter, index) =>
        Effect.gen(function* () {
          onProgress?.(
            index + 1,
            breakpoints.chapters.length,
            `Extracting chapter ${index + 1}: ${chapter.title}`
          )

          const outputPath = join(
            chaptersDir,
            `${audioBaseName}_chapter_${String(chapter.chapter_number).padStart(3, '0')}${audioExt}`
          )

          yield* extractSegment(
            audioFile,
            outputPath,
            chapter.start_time,
            chapter.end_time,
            timeout
          )

          return {
            chapter,
            audioPath: outputPath,
            duration: chapter.end_time - chapter.start_time,
          } satisfies ChapterSegment
        }),
      { concurrency: 4 } // Parallel FFmpeg operations
    )

    return {
      originalAudio: audioFile,
      chaptersDir,
      segments,
      totalChapters: segments.length,
    } satisfies SplitResult
  })

/**
 * Get audio duration using FFprobe
 */
export const getAudioDuration = (
  audioFile: string,
  timeout: number = 30000
): Effect.Effect<
  number,
  FFprobeError | PythonTimeoutError,
  ProcessService
> =>
  Effect.gen(function* () {
    const process = yield* ProcessService

    const result = yield* process.spawnUnchecked({
      cmd: [
        'ffprobe',
        '-v', 'error',
        '-show_entries', 'format=duration',
        '-of', 'default=noprint_wrappers=1:nokey=1',
        audioFile,
      ],
      timeout: Duration.millis(timeout),
    })

    if (result.exitCode !== 0) {
      return yield* Effect.fail(new FFprobeError({ stderr: result.stderr }))
    }

    const duration = parseFloat(result.stdout.trim())
    if (isNaN(duration)) {
      return yield* Effect.fail(
        new FFprobeError({ stderr: `Could not parse duration: ${result.stdout}` })
      )
    }

    return duration
  })

// ============================================================================
// CLASS WRAPPER (for backward compatibility during migration)
// ============================================================================

export class AudioSplitter {
  private timeout: number

  constructor(config: AudioSplitterConfig = { timeout: 60000 }) {
    this.timeout = config.timeout
  }

  async splitByChapters(
    audioFile: string,
    breakpoints: BreakpointsResult,
    outputDir: string,
    onProgress?: (chapter: number, total: number, message: string) => void
  ): Promise<SplitResult> {
    const { FileServiceLive, ProcessServiceLive } = await import('../effect/services')
    const { Layer } = await import('effect')

    const services = Layer.merge(FileServiceLive, ProcessServiceLive)

    const program = splitByChapters(
      audioFile,
      breakpoints,
      outputDir,
      this.timeout,
      onProgress
    )

    return Effect.runPromise(program.pipe(Effect.provide(services)))
  }

  async getAudioDuration(audioFile: string): Promise<number> {
    const { ProcessServiceLive } = await import('../effect/services')

    const program = getAudioDuration(audioFile, 30000)

    return Effect.runPromise(program.pipe(Effect.provide(ProcessServiceLive)))
  }
}
