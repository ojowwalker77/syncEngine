import type { Segment } from './segment';
import type { ProcessedWord } from './word';

export interface HierarchicalIndex {
  segment_time_index: Record<number, number[]>;
  word_time_index: Record<number, number[]>;
  time_bucket_size: number;
  total_duration: number;
}

export interface Analytics {
  total_segments: number;
  total_words: number;
  total_duration: number;
  average_complexity: number;
  words_per_minute: number;
  complexity_distribution: {
    simple: number;
    medium: number;
    complex: number;
  };
}

export interface EngineInfo {
  version: string;
  features: string[];
  processing_date: string;
  whisper_model: string;
  optimization_level: string;
}

export interface SyncOutput {
  transcript: string;
  detected_language: string;
  segments: Segment[];
  word_segments: ProcessedWord[];
  segment_map: Record<number, Segment>;
  word_map: Record<number, ProcessedWord>;
  segment_word_positions: Record<number, Record<number, number>>;
  hierarchical_index: HierarchicalIndex;
  analytics: Analytics;
  engine_info: EngineInfo;
}
