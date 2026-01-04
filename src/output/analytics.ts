import type { Segment } from '../types/segment';
import type { ProcessedWord } from '../types/word';
import type { Analytics } from '../types/output';

export function calculateAnalytics(
  segments: Segment[],
  words: ProcessedWord[]
): Analytics {
  const totalSegments = segments.length;
  const totalWords = words.length;

  // Single-pass calculation (was 5 passes before)
  let totalDuration = 0;
  let sumComplexity = 0;
  let simple = 0;
  let medium = 0;
  let complex = 0;

  for (const s of segments) {
    if (s.end > totalDuration) totalDuration = s.end;
    sumComplexity += s.complexity;
    if (s.complexity < 0.3) simple++;
    else if (s.complexity < 0.7) medium++;
    else complex++;
  }

  const averageComplexity = totalSegments > 0 ? sumComplexity / totalSegments : 0;
  const wordsPerMinute = totalDuration > 0 ? (totalWords / totalDuration) * 60 : 0;

  return {
    total_segments: totalSegments,
    total_words: totalWords,
    total_duration: totalDuration,
    average_complexity: averageComplexity,
    words_per_minute: wordsPerMinute,
    complexity_distribution: { simple, medium, complex },
  };
}
