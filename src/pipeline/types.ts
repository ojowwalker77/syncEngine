import type { RawWord, ProcessedWord } from '../types/word';
import type { Segment } from '../types/segment';

// ============================================================================
// Chapter Breakpoints (from Claude Code analysis)
// ============================================================================

export interface ChapterBreakpoint {
  chapter_number: number;
  title: string;
  start_time: number;      // seconds from audio start
  end_time: number;        // seconds from audio start
  start_word_index: number;
  end_word_index: number;
  summary: string;
  confidence: number;      // 0-1, confidence in this chapter break
}

export interface BreakpointsResult {
  audio_file: string;
  total_chapters: number;
  total_duration: number;
  chapters: ChapterBreakpoint[];
  analysis_metadata: {
    model: string;
    timestamp: string;
    draft_word_count: number;
  };
}

// ============================================================================
// Draft Transcription
// ============================================================================

export interface DraftTranscript {
  audio_file: string;
  duration_seconds: number;
  word_count: number;
  language: string;
  transcript: string;
  words: RawWord[];
  metadata: {
    model: string;
    processing_time_ms: number;
    timestamp: string;
  };
}

// ============================================================================
// Audio Splitting
// ============================================================================

export interface ChapterSegment {
  chapter: ChapterBreakpoint;
  audioPath: string;
  duration: number;
}

export interface SplitResult {
  originalAudio: string;
  chaptersDir: string;
  segments: ChapterSegment[];
  totalChapters: number;
}

// ============================================================================
// Chapter Processing Results
// ============================================================================

export interface ChapterResult {
  chapter: ChapterBreakpoint;
  segments: Segment[];
  words: ProcessedWord[];
  transcript: string;
  metadata: {
    processing_time_ms: number;
    word_count: number;
    segment_count: number;
  };
}

// ============================================================================
// Pipeline Configuration
// ============================================================================

export interface ChapterPipelineConfig {
  // Audio input
  audioFile: string;
  language: string;

  // Model configuration
  draftModel: string;        // e.g., 'tiny', 'base' - fast models for draft
  qualityModel: string;      // e.g., 'medium', 'large-v2' - quality models for final

  // Processing configuration
  parallelChapters: number;  // max concurrent chapter processing
  pythonPath: string;
  timeout: number;           // per-chapter timeout in ms

  // Output configuration
  outputDir: string;
  keepIntermediates: boolean;

  // Optional callbacks for progress
  onPhaseStart?: (phase: PipelinePhase) => void;
  onPhaseComplete?: (phase: PipelinePhase, result: unknown) => void;
  onProgress?: (phase: PipelinePhase, progress: number, message: string) => void;
}

export type PipelinePhase =
  | 'draft_transcription'
  | 'chapter_analysis'
  | 'audio_splitting'
  | 'quality_transcription'
  | 'merging';

// ============================================================================
// Pipeline State & Progress
// ============================================================================

export interface PipelineState {
  phase: PipelinePhase;
  startTime: number;
  draftTranscript?: DraftTranscript;
  breakpoints?: BreakpointsResult;
  splitResult?: SplitResult;
  chapterResults?: ChapterResult[];
  errors: PipelineError[];
}

export interface PipelineError {
  phase: PipelinePhase;
  message: string;
  details?: unknown;
  recoverable: boolean;
}

// ============================================================================
// Final Output Extensions
// ============================================================================

export interface ChapterInfo {
  id: number;
  title: string;
  start_time: number;
  end_time: number;
  duration: number;
  word_count: number;
  segment_count: number;
  summary: string;
  first_segment_id: number;
  last_segment_id: number;
}

export interface PipelineMetadata {
  pipeline_version: string;
  draft_model: string;
  quality_model: string;
  analyzer: string;  // 'claude-code' or other analyzer
  total_processing_time_ms: number;
  phases: {
    draft_transcription_ms: number;
    chapter_analysis_ms: number;
    audio_splitting_ms: number;
    quality_transcription_ms: number;
    merging_ms: number;
  };
}
