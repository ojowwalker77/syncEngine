import type { TimingConfig } from '../../types/config';
import type { BufferResult } from './types';
import { DEFAULT_TIMING_CONFIG } from '../../types/config';

export class BufferCalculator {
  private config: TimingConfig;

  constructor(config: TimingConfig = DEFAULT_TIMING_CONFIG) {
    this.config = config;
  }

  calculate(
    complexity: number,
    speakingRate: number,
    isWordBoundary: boolean
  ): BufferResult {
    // Base buffer adjusted for speaking rate
    // Faster speech = smaller buffers (tighter sync)
    // Slower speech = larger buffers (more anticipation time)
    const rateMultiplier = 150 / speakingRate; // Normalize to 150 WPM
    const adjustedBase = this.config.baseBuffer * rateMultiplier;

    // Complexity-adjusted buffer
    const complexityBuffer = complexity * this.config.complexityMultiplier;

    // Boundary bonus for first/last words in segment
    const boundaryBonus = isWordBoundary ? 0.01 : 0;

    const totalBuffer = adjustedBase + complexityBuffer + boundaryBonus;
    const clampedBuffer = Math.max(
      this.config.minBuffer,
      Math.min(this.config.maxBuffer, totalBuffer)
    );

    // Asymmetric buffers: more lead-in than trail-out
    // This helps highlighting appear slightly before the word is spoken
    return {
      lead: clampedBuffer * 0.6,
      trail: clampedBuffer * 0.4,
    };
  }
}
