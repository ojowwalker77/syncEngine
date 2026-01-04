import type { RawWord } from '../../types/word';
import type { SegmentationConfig } from '../../types/config';
import type { BoundaryScore, BoundaryReason, PauseBreak, SemanticBreaks, WordGroup } from './types';
import { PauseDetector } from './pause-detector';
import { SemanticAnalyzer } from './semantic-analyzer';
import { DEFAULT_SEGMENTATION_CONFIG } from '../../types/config';

export class SegmentationEngine {
  private config: SegmentationConfig;
  private pauseDetector: PauseDetector;
  private semanticAnalyzer: SemanticAnalyzer;

  constructor(config: SegmentationConfig = DEFAULT_SEGMENTATION_CONFIG) {
    this.config = config;
    this.pauseDetector = new PauseDetector(config);
    this.semanticAnalyzer = new SemanticAnalyzer();
  }

  async createSegments(words: RawWord[]): Promise<WordGroup[]> {
    if (!words || words.length === 0) {
      return [];
    }

    // Run boundary detection in parallel
    const [pauseBreaks, semanticBreaks] = await Promise.all([
      Promise.resolve(this.pauseDetector.detectBreaks(words)),
      Promise.resolve(this.semanticAnalyzer.findBoundaries(words)),
    ]);

    // Score all potential boundaries
    const boundaryScores = this.scoreBoundaries(words, pauseBreaks, semanticBreaks);

    // Build segments using optimal path algorithm
    return this.buildOptimalSegments(words, boundaryScores);
  }

  private scoreBoundaries(
    words: RawWord[],
    pauseBreaks: PauseBreak[],
    semanticBreaks: SemanticBreaks
  ): BoundaryScore[] {
    const scores: BoundaryScore[] = [];

    // OPTIMIZATION: Convert arrays to Sets/Maps for O(1) lookups instead of O(n)
    // This reduces overall complexity from O(n²) to O(n)
    const sentenceEndSet = new Set(semanticBreaks.sentenceEnds);
    const clauseEndSet = new Set(semanticBreaks.clauseEnds);
    const pauseMap = new Map(pauseBreaks.map(p => [p.afterIndex, p]));

    for (let i = 0; i < words.length; i++) {
      let score = 0;
      const reasons: BoundaryReason[] = [];

      // Sentence boundaries: highest weight (O(1) lookup)
      if (sentenceEndSet.has(i + 1)) {
        score += 100;
        reasons.push('sentence_end');
      }

      // Clause boundaries: medium weight (O(1) lookup)
      if (clauseEndSet.has(i + 1)) {
        score += 50;
        reasons.push('clause_end');
      }

      // Natural pauses: weight based on duration (O(1) lookup)
      const pause = pauseMap.get(i);
      if (pause) {
        if (pause.duration >= this.config.sentencePauseThreshold) {
          score += 80;
          reasons.push('long_pause');
        } else if (pause.duration >= this.config.naturalPauseThreshold) {
          score += 40;
          reasons.push('natural_pause');
        }
      }

      if (score > 0) {
        scores.push({ index: i + 1, score, reasons });
      }
    }

    return scores.sort((a, b) => b.score - a.score);
  }

  private buildOptimalSegments(
    words: RawWord[],
    boundaryScores: BoundaryScore[]
  ): WordGroup[] {
    const segments: WordGroup[] = [];
    let currentStart = 0;

    // OPTIMIZATION: Pre-index boundary scores by position for O(1) lookups
    const boundaryMap = new Map(boundaryScores.map(b => [b.index, b]));

    while (currentStart < words.length) {
      const segment = this.findOptimalNextSegment(words, currentStart, boundaryMap);
      segments.push(segment);
      currentStart += segment.length;
    }

    return segments;
  }

  private findOptimalNextSegment(
    words: RawWord[],
    startIndex: number,
    boundaryMap: Map<number, BoundaryScore>
  ): WordGroup {
    const remaining = words.slice(startIndex);

    if (remaining.length <= this.config.minWordsPerSegment) {
      return remaining;
    }

    // Find all valid end points within constraints
    const validEndPoints: Array<{ index: number; score: number }> = [];

    for (
      let len = this.config.minWordsPerSegment;
      len <= Math.min(this.config.maxWordsPerSegment, remaining.length);
      len++
    ) {
      const endIndex = startIndex + len;
      const lastWord = remaining[len - 1];
      const firstWord = remaining[0];
      if (!lastWord || !firstWord) continue;
      const duration = lastWord.end - firstWord.start;

      // Skip if duration constraint violated (unless we're at minimum)
      if (
        duration > this.config.maxSegmentDuration &&
        len > this.config.minWordsPerSegment
      ) {
        continue;
      }

      // Find boundary score at this position (O(1) lookup)
      const boundary = boundaryMap.get(endIndex);
      const boundaryScore = boundary?.score ?? 0;

      // Bonus for being close to optimal length
      const lengthBonus = 10 - Math.abs(len - this.config.optimalWordsPerSegment);

      validEndPoints.push({
        index: len,
        score: boundaryScore + lengthBonus,
      });
    }

    // If no valid points, force a break at max or remaining length
    if (validEndPoints.length === 0) {
      const forcedLen = Math.min(this.config.maxWordsPerSegment, remaining.length);
      return remaining.slice(0, forcedLen);
    }

    // Choose highest scoring endpoint
    validEndPoints.sort((a, b) => b.score - a.score);
    const best = validEndPoints[0];
    return remaining.slice(0, best?.index ?? this.config.minWordsPerSegment);
  }
}
