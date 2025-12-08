import type { RawWord, ProcessedWord } from '../types/word';
import type { Segment, SegmentMetrics } from '../types/segment';
import type { ProcessingConfig } from '../types/config';
import { SegmentationEngine } from './segmentation/engine';
import { TimingOptimizer } from './timing/optimizer';
import { DEFAULT_PROCESSING_CONFIG } from '../types/config';

export interface ProcessingResult {
  segments: Segment[];
  words: ProcessedWord[];
}

export class Processor {
  private config: ProcessingConfig;
  private segmentationEngine: SegmentationEngine;
  private timingOptimizer: TimingOptimizer;

  constructor(config: ProcessingConfig = DEFAULT_PROCESSING_CONFIG) {
    this.config = config;
    this.segmentationEngine = new SegmentationEngine(config.segmentation);
    this.timingOptimizer = new TimingOptimizer(config.timing);
  }

  async process(rawWords: RawWord[]): Promise<ProcessingResult> {
    // Step 1: Create optimal segments
    const wordGroups = await this.segmentationEngine.createSegments(rawWords);

    // Step 2: Process each segment
    const segments: Segment[] = [];
    const words: ProcessedWord[] = [];
    let wordIdCounter = 1;
    let segmentIdCounter = 1;

    for (const wordGroup of wordGroups) {
      if (wordGroup.length === 0) continue;

      // Build segment text
      const segmentText = wordGroup.map(w => w.word).join(' ');

      // Get segment complexity
      const complexity = this.timingOptimizer.getSegmentComplexity(segmentText);

      // Optimize timing for words in this segment
      const optimizedWords = this.timingOptimizer.optimizeWords(
        wordGroup,
        complexity,
        segmentIdCounter,
        wordIdCounter
      );

      if (optimizedWords.length === 0) continue;

      // Calculate segment timing and metrics
      const firstWord = optimizedWords[0];
      const lastWord = optimizedWords[optimizedWords.length - 1];
      if (!firstWord || !lastWord) continue;

      const startTime = firstWord.start;
      const endTime = lastWord.end;
      const metrics = this.calculateSegmentMetrics(
        optimizedWords,
        segmentText,
        startTime,
        endTime
      );

      // Create segment
      const segment: Segment = {
        id: segmentIdCounter,
        start: startTime,
        end: endTime,
        text: segmentText,
        word_ids: optimizedWords.map(w => w.Id),
        word_count: optimizedWords.length,
        complexity,
        metrics,
      };

      segments.push(segment);
      words.push(...optimizedWords);

      wordIdCounter += optimizedWords.length;
      segmentIdCounter++;
    }

    return { segments, words };
  }

  private calculateSegmentMetrics(
    words: ProcessedWord[],
    text: string,
    start: number,
    end: number
  ): SegmentMetrics {
    const duration = end - start;
    const wordCount = words.length;
    const charCount = text.length;

    const wordsPerSecond = duration > 0 ? wordCount / duration : 0;
    const charsPerSecond = duration > 0 ? charCount / duration : 0;

    let readingDifficulty: 'easy' | 'medium' | 'hard';
    if (wordsPerSecond > 3) {
      readingDifficulty = 'easy';
    } else if (wordsPerSecond > 2) {
      readingDifficulty = 'medium';
    } else {
      readingDifficulty = 'hard';
    }

    return {
      duration,
      word_count: wordCount,
      char_count: charCount,
      words_per_second: wordsPerSecond,
      chars_per_second: charsPerSecond,
      reading_difficulty: readingDifficulty,
    };
  }
}
