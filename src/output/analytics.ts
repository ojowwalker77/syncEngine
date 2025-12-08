import type { Segment } from '../types/segment';
import type { ProcessedWord } from '../types/word';
import type { Analytics } from '../types/output';

export function calculateAnalytics(
  segments: Segment[],
  words: ProcessedWord[]
): Analytics {
  const totalSegments = segments.length;
  const totalWords = words.length;
  const totalDuration = segments.length > 0
    ? Math.max(...segments.map(s => s.end))
    : 0;

  const averageComplexity = segments.length > 0
    ? segments.reduce((sum, s) => sum + s.complexity, 0) / segments.length
    : 0;

  const wordsPerMinute = totalDuration > 0
    ? (totalWords / totalDuration) * 60
    : 0;

  const complexityDistribution = {
    simple: segments.filter(s => s.complexity < 0.3).length,
    medium: segments.filter(s => s.complexity >= 0.3 && s.complexity < 0.7).length,
    complex: segments.filter(s => s.complexity >= 0.7).length,
  };

  return {
    total_segments: totalSegments,
    total_words: totalWords,
    total_duration: totalDuration,
    average_complexity: averageComplexity,
    words_per_minute: wordsPerMinute,
    complexity_distribution: complexityDistribution,
  };
}
