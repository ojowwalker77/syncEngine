import type { RawWord } from '../../types/word';

export interface PauseBreak {
  afterIndex: number;
  duration: number;
}

export interface SemanticBreaks {
  sentenceEnds: number[];
  clauseEnds: number[];
}

export type BoundaryReason =
  | 'sentence_end'
  | 'clause_end'
  | 'natural_pause'
  | 'long_pause'
  | 'max_words_reached'
  | 'max_duration_reached'
  | 'optimal_chunk_size';

export interface BoundaryScore {
  index: number;
  score: number;
  reasons: BoundaryReason[];
}

export type WordGroup = RawWord[];
