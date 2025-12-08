export interface BufferResult {
  lead: number;
  trail: number;
}

export interface WordTimingResult {
  start: number;
  end: number;
  originalStart: number;
  originalEnd: number;
  bufferApplied: number;
  complexity: number;
}
