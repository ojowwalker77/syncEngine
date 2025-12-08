export interface RawWord {
  word: string;
  start: number;
  end: number;
  probability: number;
}

export interface ProcessedWord {
  word: string;
  Id: number;
  start: number;
  end: number;
  probability: number;
  segment_id: number;
  original_start: number;
  original_end: number;
  buffer_applied: number;
  complexity: number;
}
