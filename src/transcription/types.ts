import type { RawWord } from '../types/word';

export interface RawTranscriptionResult {
  success: boolean;
  language: string;
  words: RawWord[];
  error?: string;
}
