import type { RawWord } from '../../types/word';
import type { SemanticBreaks } from './types';

export class SemanticAnalyzer {
  private static readonly SENTENCE_ENDERS = /[.!?]+["'\u201D\u2019]?$/;
  private static readonly CLAUSE_ENDERS = /[,;:\u2014\u2013]["'\u201D\u2019]?$/;

  // Common abbreviations that shouldn't end sentences
  private static readonly ABBREVIATIONS = new Set([
    'mr.', 'mrs.', 'ms.', 'dr.', 'prof.', 'st.',
    'vs.', 'etc.', 'e.g.', 'i.e.', 'jr.', 'sr.',
    'inc.', 'ltd.', 'co.', 'corp.', 'no.', 'vol.',
  ]);

  findBoundaries(words: RawWord[]): SemanticBreaks {
    const sentenceEnds: number[] = [];
    const clauseEnds: number[] = [];

    for (let i = 0; i < words.length; i++) {
      const wordData = words[i];
      if (!wordData) continue;
      const word = wordData.word.trim();

      if (SemanticAnalyzer.SENTENCE_ENDERS.test(word)) {
        // Verify it's actually end of sentence (not abbreviation)
        if (!this.isAbbreviation(word)) {
          if (i < words.length - 1) {
            sentenceEnds.push(i + 1);
          }
        }
      } else if (SemanticAnalyzer.CLAUSE_ENDERS.test(word)) {
        if (i < words.length - 1) {
          clauseEnds.push(i + 1);
        }
      }
    }

    return {
      sentenceEnds: [...new Set(sentenceEnds)].sort((a, b) => a - b),
      clauseEnds: [...new Set(clauseEnds)].sort((a, b) => a - b),
    };
  }

  private isAbbreviation(word: string): boolean {
    const lowerWord = word.toLowerCase();

    // Check against known abbreviations
    if (SemanticAnalyzer.ABBREVIATIONS.has(lowerWord)) {
      return true;
    }

    // Check for any abbreviation ending with period
    for (const abbr of SemanticAnalyzer.ABBREVIATIONS) {
      if (lowerWord.endsWith(abbr)) {
        return true;
      }
    }

    // Single letter followed by period (likely initial)
    if (/^[A-Z]\.$/.test(word)) {
      return true;
    }

    return false;
  }
}
