import type { RawWord } from '../../types/word';
import type { SegmentationConfig } from '../../types/config';
import type { PauseBreak } from './types';

export class PauseDetector {
  constructor(private config: SegmentationConfig) {}

  detectBreaks(words: RawWord[]): PauseBreak[] {
    if (words.length < 2) {
      return [];
    }

    const breaks: PauseBreak[] = [];

    for (let i = 0; i < words.length - 1; i++) {
      const current = words[i];
      const next = words[i + 1];
      if (!current || !next) continue;
      const currentEnd = current.end;
      const nextStart = next.start;
      const gap = nextStart - currentEnd;

      if (gap >= this.config.naturalPauseThreshold) {
        breaks.push({
          afterIndex: i,
          duration: gap,
        });
      }
    }

    return breaks;
  }
}
