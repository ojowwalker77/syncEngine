export interface SegmentMetrics {
  duration: number;
  word_count: number;
  char_count: number;
  words_per_second: number;
  chars_per_second: number;
  reading_difficulty: 'easy' | 'medium' | 'hard';
}

export interface Segment {
  id: number;
  start: number;
  end: number;
  text: string;
  word_ids: number[];
  word_count: number;
  complexity: number;
  metrics: SegmentMetrics;
}
