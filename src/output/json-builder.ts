import type { Segment } from '../types/segment';
import type { ProcessedWord } from '../types/word';
import type { SyncOutput, HierarchicalIndex, EngineInfo } from '../types/output';
import { calculateAnalytics } from './analytics';
import { PerformanceIndexer } from '../processing/indexing/performance-indexer';

export interface BuilderInput {
  language: string;
  segments: Segment[];
  words: ProcessedWord[];
  whisperModel: string;
  timeBucketSize?: number;
}

const VERSION = '1.0.0';

export class JSONBuilder {
  build(input: BuilderInput): SyncOutput {
    const { language, segments, words, whisperModel, timeBucketSize = 0.5 } = input;

    const indexer = new PerformanceIndexer(timeBucketSize);

    // Build transcript
    const transcript = segments.map(s => s.text).join(' ');

    // Build all maps and indices
    const segmentMap = indexer.createSegmentMap(segments);
    const wordMap = indexer.createWordMap(words);
    const segmentWordPositions = indexer.createSegmentWordPositions(segments);
    const hierarchicalIndex = indexer.createHierarchicalIndex(segments, words);

    // Calculate analytics
    const analytics = calculateAnalytics(segments, words);

    // Build engine info
    const engineInfo: EngineInfo = {
      version: VERSION,
      features: [
        'advanced_segmentation',
        'adaptive_timing',
        'ultra_performance_indexing',
        'complexity_analysis',
        'semantic_boundaries',
        'natural_pause_detection',
        'weighted_boundary_scoring',
        'per_word_complexity',
        'asymmetric_buffers',
      ],
      processing_date: new Date().toISOString(),
      whisper_model: whisperModel,
      optimization_level: 'maximum',
    };

    return {
      transcript,
      detected_language: language,
      segments,
      word_segments: words,
      segment_map: segmentMap,
      word_map: wordMap,
      segment_word_positions: segmentWordPositions,
      hierarchical_index: hierarchicalIndex,
      analytics,
      engine_info: engineInfo,
    };
  }
}
