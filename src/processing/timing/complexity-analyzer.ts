export class ComplexityAnalyzer {
  private static readonly COMPLEX_WORD_PATTERN = /\w{8,}/;
  private static readonly NUMBER_PATTERN = /\d+(?:[.,]\d+)?/;
  private static readonly PROPER_NOUN_PATTERN = /^[A-Z][a-zA-Z]+$/;

  analyzeWord(word: string): number {
    let score = 0;
    const cleanWord = word.replace(/[^\w]/g, '');

    if (!cleanWord) return 0;

    // Length complexity (normalized 0-0.3)
    score += Math.min(cleanWord.length / 12, 0.3);

    // Complex word bonus (8+ characters)
    if (ComplexityAnalyzer.COMPLEX_WORD_PATTERN.test(cleanWord)) {
      score += 0.2;
    }

    // Number complexity
    if (ComplexityAnalyzer.NUMBER_PATTERN.test(word)) {
      score += 0.15;
    }

    // Proper noun (might be unfamiliar)
    if (ComplexityAnalyzer.PROPER_NOUN_PATTERN.test(cleanWord)) {
      score += 0.1;
    }

    // Punctuation attached (requires pause consideration)
    if (/[.,!?;:]/.test(word)) {
      score += 0.1;
    }

    return Math.min(score, 1.0);
  }

  analyzeSegment(text: string): number {
    const words = text.split(/\s+/).filter(w => w.length > 0);
    if (words.length === 0) return 0;

    const wordScores = words.map(w => this.analyzeWord(w));
    const avgWordComplexity = wordScores.reduce((a, b) => a + b, 0) / words.length;

    // Additional segment-level factors
    let segmentBonus = 0;

    // Sentence complexity (multiple clauses)
    const clauseCount = (text.match(/[,;:]/g) || []).length + 1;
    if (clauseCount > 2) {
      segmentBonus += 0.1;
    }

    // Punctuation density
    const punctuationDensity =
      (text.match(/[.,!?;:'"()-]/g) || []).length / text.length;
    segmentBonus += punctuationDensity * 0.2;

    return Math.min(avgWordComplexity + segmentBonus, 1.0);
  }
}
