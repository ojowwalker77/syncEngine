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
    if (text.length === 0) return 0;

    // Single pass: count words, clauses, punctuation simultaneously
    let wordCount = 0;
    let wordScore = 0;
    let clauses = 0;
    let punctuation = 0;
    let inWord = false;
    let currentWord = '';

    for (const c of text) {
      const isWhitespace = c === ' ' || c === '\t' || c === '\n';

      if (isWhitespace) {
        if (inWord && currentWord.length > 0) {
          wordScore += this.analyzeWord(currentWord);
          wordCount++;
          currentWord = '';
        }
        inWord = false;
      } else {
        inWord = true;
        currentWord += c;

        // Count clauses and punctuation
        if (c === ',' || c === ';' || c === ':') {
          clauses++;
          punctuation++;
        } else if (c === '.' || c === '!' || c === '?' || c === '"' || c === "'" || c === '(' || c === ')' || c === '-') {
          punctuation++;
        }
      }
    }

    // Handle last word
    if (currentWord.length > 0) {
      wordScore += this.analyzeWord(currentWord);
      wordCount++;
    }

    if (wordCount === 0) return 0;

    const avgWordComplexity = wordScore / wordCount;
    let segmentBonus = 0;

    if (clauses + 1 > 2) segmentBonus += 0.1;
    segmentBonus += (punctuation / text.length) * 0.2;

    return Math.min(avgWordComplexity + segmentBonus, 1.0);
  }
}
