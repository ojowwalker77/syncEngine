export interface SegmentationConfig {
  minWordsPerSegment: number;
  maxWordsPerSegment: number;
  optimalWordsPerSegment: number;
  maxSegmentDuration: number;
  minSegmentDuration: number;
  naturalPauseThreshold: number;
  sentencePauseThreshold: number;
  paragraphPauseThreshold: number;
}

export interface TimingConfig {
  baseBuffer: number;
  complexityMultiplier: number;
  minBuffer: number;
  maxBuffer: number;
}

export interface ProcessingConfig {
  segmentation: SegmentationConfig;
  timing: TimingConfig;
  timeBucketSize: number;
}

export interface CLIConfig {
  audioFile: string;
  outputFile: string;
  language: string;
  pythonPath: string;
  whisperModel: 'tiny' | 'base' | 'small' | 'medium' | 'large' | 'large-v2' | 'large-v3';
  timeout: number;
  verbose: boolean;
  quiet: boolean;
  mode?: 'sync' | 'text';
  preprocess: boolean;
  beamSize: number;
  // Pipeline mode configuration
  pipeline?: 'standard' | 'chapter';
  draftModel?: string;
  qualityModel?: string;
  parallelChapters?: number;
}

export const DEFAULT_SEGMENTATION_CONFIG: SegmentationConfig = {
  minWordsPerSegment: 2,
  maxWordsPerSegment: 15,
  optimalWordsPerSegment: 8,
  maxSegmentDuration: 5.0,
  minSegmentDuration: 0.5,
  naturalPauseThreshold: 0.5,
  sentencePauseThreshold: 0.8,
  paragraphPauseThreshold: 1.2,
};

export const DEFAULT_TIMING_CONFIG: TimingConfig = {
  baseBuffer: 0.02,
  complexityMultiplier: 0.05,
  minBuffer: 0.01,
  maxBuffer: 0.1,
};

export const DEFAULT_PROCESSING_CONFIG: ProcessingConfig = {
  segmentation: DEFAULT_SEGMENTATION_CONFIG,
  timing: DEFAULT_TIMING_CONFIG,
  timeBucketSize: 0.5,
};
