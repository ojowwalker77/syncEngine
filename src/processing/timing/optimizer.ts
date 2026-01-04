import type { RawWord, ProcessedWord } from '../../types/word';
import type { TimingConfig } from '../../types/config';
import { ComplexityAnalyzer } from './complexity-analyzer';
import { BufferCalculator } from './buffer-calculator';
import { DEFAULT_TIMING_CONFIG } from '../../types/config';

export class TimingOptimizer {
  private config: TimingConfig;
  private complexityAnalyzer: ComplexityAnalyzer;
  private bufferCalculator: BufferCalculator;

  constructor(config: TimingConfig = DEFAULT_TIMING_CONFIG) {
    this.config = config;
    this.complexityAnalyzer = new ComplexityAnalyzer();
    this.bufferCalculator = new BufferCalculator(config);
  }

  optimizeWords(
    words: RawWord[],
    segmentComplexity: number,
    segmentId: number,
    startId: number
  ): ProcessedWord[] {
    if (words.length === 0) {
      return [];
    }

    // Calculate per-word complexity
    const wordComplexities = words.map(w => this.complexityAnalyzer.analyzeWord(w.word));

    // Calculate speaking rate for this segment
    const speakingRate = this.calculateSpeakingRate(words);

    return words.map((word, index) => {
      const wordComplexity = wordComplexities[index] ?? 0;
      const contextComplexity = this.getContextComplexity(wordComplexities, index);

      // Combine segment, word, and context complexity
      const effectiveComplexity =
        segmentComplexity * 0.3 + wordComplexity * 0.5 + contextComplexity * 0.2;

      const isWordBoundary = index === 0 || index === words.length - 1;
      const buffer = this.bufferCalculator.calculate(
        effectiveComplexity,
        speakingRate,
        isWordBoundary
      );

      return {
        word: word.word,
        Id: startId + index,
        start: Math.max(0, word.start - buffer.lead),
        end: word.end + buffer.trail,
        probability: word.probability,
        segment_id: segmentId,
        original_start: word.start,
        original_end: word.end,
        buffer_applied: buffer.lead + buffer.trail,
        complexity: effectiveComplexity,
      };
    });
  }

  private calculateSpeakingRate(words: RawWord[]): number {
    if (words.length < 2) return 150; // Default WPM

    const lastWord = words[words.length - 1];
    const firstWord = words[0];
    if (!lastWord || !firstWord) return 150;

    const duration = lastWord.end - firstWord.start;
    if (duration <= 0) return 150;

    const wpm = (words.length / duration) * 60;
    return Math.max(60, Math.min(300, wpm)); // Clamp to reasonable range
  }

  private getContextComplexity(complexities: number[], index: number): number {
    // Consider surrounding words (window of 2) - no array allocation
    const start = Math.max(0, index - 2);
    const end = Math.min(complexities.length, index + 3);

    let sum = 0;
    for (let i = start; i < end; i++) {
      sum += complexities[i]!;
    }

    const count = end - start;
    return count > 0 ? sum / count : 0;
  }

  getSegmentComplexity(text: string): number {
    return this.complexityAnalyzer.analyzeSegment(text);
  }
}
