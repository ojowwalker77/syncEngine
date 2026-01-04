import { Effect, Layer } from "effect"
import { join, basename } from 'path'

import {
  FileService,
  FileServiceLive,
  ProcessService,
  ProcessServiceLive,
} from '../effect/services'
import type { SyncEngineError } from '../effect/errors'

import { draftTranscribe } from './draft-transcriber'
import { splitByChapters } from './audio-splitter'
import { processChapters } from './parallel-processor'
import { ResultMerger, type MergedOutput } from './result-merger'
import type {
  ChapterPipelineConfig,
  PipelinePhase,
  PipelineState,
  DraftTranscript,
  BreakpointsResult,
  SplitResult,
  ChapterResult,
} from './types'

// ============================================================================
// TYPES
// ============================================================================

export interface PipelineProgress {
  phase: PipelinePhase
  progress: number // 0-100
  message: string
}

interface PhaseTimings {
  draft_transcription_ms: number
  chapter_analysis_ms: number
  audio_splitting_ms: number
  quality_transcription_ms: number
}

// ============================================================================
// EFFECT IMPLEMENTATION
// ============================================================================

/**
 * Run chapter pipeline starting from breakpoints (chapter analysis done externally by Claude).
 * This function expects breakpoints to be provided - use draftTranscribe separately for draft.
 */
export const runChapterPipelineFromBreakpoints = (
  config: Omit<ChapterPipelineConfig, 'geminiApiKey' | 'geminiModel'>,
  breakpoints: BreakpointsResult,
  onProgress?: (progress: PipelineProgress) => void
): Effect.Effect<
  MergedOutput,
  SyncEngineError,
  FileService | ProcessService
> =>
  Effect.gen(function* () {
    const files = yield* FileService
    const phaseTimings: PhaseTimings = {
      draft_transcription_ms: 0,
      chapter_analysis_ms: 0,  // Done externally by Claude
      audio_splitting_ms: 0,
      quality_transcription_ms: 0,
    }

    yield* files.mkdir(config.outputDir)
    const audioBaseName = basename(config.audioFile).replace(/\.[^.]+$/, '')

    // ========================================================================
    // PHASE 1: Audio Splitting
    // ========================================================================
    config.onPhaseStart?.('audio_splitting')
    onProgress?.({ phase: 'audio_splitting', progress: 0, message: 'Splitting audio into chapters...' })

    const splitStart = Date.now()

    const splitResult = yield* splitByChapters(
      config.audioFile,
      breakpoints,
      config.outputDir,
      120000,
      (current, total, msg) => {
        const progress = Math.round((current / total) * 100)
        onProgress?.({ phase: 'audio_splitting', progress, message: msg })
      }
    )

    phaseTimings.audio_splitting_ms = Date.now() - splitStart

    onProgress?.({
      phase: 'audio_splitting',
      progress: 100,
      message: `Split into ${splitResult.totalChapters} audio files`,
    })
    config.onPhaseComplete?.('audio_splitting', splitResult)

    // ========================================================================
    // PHASE 2: Parallel Quality Transcription
    // ========================================================================
    config.onPhaseStart?.('quality_transcription')
    onProgress?.({ phase: 'quality_transcription', progress: 0, message: 'Starting quality transcription...' })

    const qualityStart = Date.now()

    const chapterResults = yield* processChapters(
      splitResult.segments,
      {
        pythonPath: config.pythonPath,
        timeout: config.timeout,
        qualityModel: config.qualityModel,
        language: config.language,
        maxConcurrency: config.parallelChapters,
      },
      (completed, total, chapter) => {
        const progress = Math.round((completed / total) * 100)
        onProgress?.({
          phase: 'quality_transcription',
          progress,
          message: `Completed ${completed}/${total}: ${chapter}`,
        })
      }
    )

    phaseTimings.quality_transcription_ms = Date.now() - qualityStart

    // Save individual chapter results
    yield* Effect.forEach(
      chapterResults,
      (result) =>
        Effect.gen(function* () {
          const chapterNum = String(result.chapter.chapter_number).padStart(3, '0')
          const chapterOutputPath = join(
            config.outputDir,
            'chapters',
            `${audioBaseName}_chapter_${chapterNum}_sync.json`
          )
          yield* files.writeJson(chapterOutputPath, result)
        }),
      { concurrency: 'unbounded' }
    )

    onProgress?.({
      phase: 'quality_transcription',
      progress: 100,
      message: `Quality transcription complete for ${chapterResults.length} chapters`,
    })
    config.onPhaseComplete?.('quality_transcription', chapterResults)

    // ========================================================================
    // PHASE 3: Merging
    // ========================================================================
    config.onPhaseStart?.('merging')
    onProgress?.({ phase: 'merging', progress: 0, message: 'Merging chapter results...' })

    const resultMerger = new ResultMerger({
      language: config.language,
      draftModel: config.draftModel,
      qualityModel: config.qualityModel,
      analyzer: 'claude-code',
    })

    const mergedOutput = resultMerger.merge(chapterResults, phaseTimings)

    // Save final output
    const finalOutputPath = join(config.outputDir, `${audioBaseName}_sync.json`)
    yield* files.writeJson(finalOutputPath, mergedOutput)

    onProgress?.({
      phase: 'merging',
      progress: 100,
      message: `Pipeline complete! Output saved to ${finalOutputPath}`,
    })
    config.onPhaseComplete?.('merging', mergedOutput)

    return mergedOutput
  })

// ============================================================================
// CLASS WRAPPER
// ============================================================================

export class ChapterPipeline {
  private config: Omit<ChapterPipelineConfig, 'geminiApiKey' | 'geminiModel'>
  private state: PipelineState

  constructor(config: Omit<ChapterPipelineConfig, 'geminiApiKey' | 'geminiModel'>) {
    this.config = config
    this.state = {
      phase: 'draft_transcription',
      startTime: Date.now(),
      errors: [],
    }
  }

  /**
   * Generate draft transcript for chapter analysis.
   * After this, use Claude Code to analyze and create breakpoints.json.
   */
  async generateDraft(
    onProgress?: (message: string) => void
  ): Promise<DraftTranscript> {
    const program = draftTranscribe(
      this.config.audioFile,
      this.config.language,
      {
        pythonPath: this.config.pythonPath,
        timeout: this.config.timeout * 2,
        model: this.config.draftModel,
      },
      onProgress
    )

    const services = Layer.merge(FileServiceLive, ProcessServiceLive)
    return Effect.runPromise(program.pipe(Effect.provide(services)))
  }

  /**
   * Run pipeline from breakpoints (after Claude analysis).
   */
  async runFromBreakpoints(
    breakpoints: BreakpointsResult,
    onProgress?: (progress: PipelineProgress) => void
  ): Promise<MergedOutput> {
    const services = Layer.merge(FileServiceLive, ProcessServiceLive)
    const program = runChapterPipelineFromBreakpoints(this.config, breakpoints, onProgress)
    return Effect.runPromise(program.pipe(Effect.provide(services)))
  }

  getState(): PipelineState {
    return { ...this.state }
  }
}

// Export all pipeline components for direct use
export { DraftTranscriber, draftTranscribe } from './draft-transcriber'
export { AudioSplitter, splitByChapters, getAudioDuration } from './audio-splitter'
export { ParallelProcessor, processChapters } from './parallel-processor'
export { ResultMerger } from './result-merger'
export * from './types'
