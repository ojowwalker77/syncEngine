import type { Segment } from '../../types/segment';
import type { ProcessedWord } from '../../types/word';
import type { HierarchicalIndex } from '../../types/output';

export class PerformanceIndexer {
  private timeBucketSize: number;

  constructor(timeBucketSize = 0.5) {
    this.timeBucketSize = timeBucketSize;
  }

  createSegmentTimeIndex(segments: Segment[]): Record<number, number[]> {
    const index: Record<number, number[]> = {};

    for (const segment of segments) {
      const startBucket = Math.floor(segment.start / this.timeBucketSize);
      const endBucket = Math.floor(segment.end / this.timeBucketSize);

      for (let bucket = startBucket; bucket <= endBucket; bucket++) {
        const existing = index[bucket];
        if (existing) {
          existing.push(segment.id);
        } else {
          index[bucket] = [segment.id];
        }
      }
    }

    return index;
  }

  createWordTimeIndex(words: ProcessedWord[]): Record<number, number[]> {
    const index: Record<number, number[]> = {};

    for (const word of words) {
      const bucket = Math.floor(word.start / this.timeBucketSize);
      const existing = index[bucket];
      if (existing) {
        existing.push(word.Id);
      } else {
        index[bucket] = [word.Id];
      }
    }

    return index;
  }

  createHierarchicalIndex(
    segments: Segment[],
    words: ProcessedWord[]
  ): HierarchicalIndex {
    // Build segment index and track max duration in single pass
    const segmentIndex: Record<number, number[]> = {};
    let totalDuration = 0;

    for (const segment of segments) {
      if (segment.end > totalDuration) totalDuration = segment.end;

      const startBucket = Math.floor(segment.start / this.timeBucketSize);
      const endBucket = Math.floor(segment.end / this.timeBucketSize);

      for (let bucket = startBucket; bucket <= endBucket; bucket++) {
        const existing = segmentIndex[bucket];
        if (existing) {
          existing.push(segment.id);
        } else {
          segmentIndex[bucket] = [segment.id];
        }
      }
    }

    return {
      segment_time_index: segmentIndex,
      word_time_index: this.createWordTimeIndex(words),
      time_bucket_size: this.timeBucketSize,
      total_duration: totalDuration,
    };
  }

  createSegmentMap(segments: Segment[]): Record<number, Segment> {
    const map: Record<number, Segment> = {};
    for (const segment of segments) {
      map[segment.id] = segment;
    }
    return map;
  }

  createWordMap(words: ProcessedWord[]): Record<number, ProcessedWord> {
    const map: Record<number, ProcessedWord> = {};
    for (const word of words) {
      map[word.Id] = word;
    }
    return map;
  }

  createSegmentWordPositions(
    segments: Segment[]
  ): Record<number, Record<number, number>> {
    const positions: Record<number, Record<number, number>> = {};

    for (const segment of segments) {
      const segmentPositions: Record<number, number> = {};
      segment.word_ids.forEach((wordId, idx) => {
        segmentPositions[wordId] = idx;
      });
      positions[segment.id] = segmentPositions;
    }

    return positions;
  }
}
