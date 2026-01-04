import type { ProcessedWord } from '../types/word';
import type { Segment } from '../types/segment';
import type { SyncOutput } from '../types/output';
import { JSONBuilder } from '../output/json-builder';
import type { ChapterResult, ChapterInfo, PipelineMetadata } from './types';

export interface MergerConfig {
  language: string;
  draftModel: string;
  qualityModel: string;
  analyzer?: string;  // e.g., 'claude-code'
}

export interface MergedOutput extends SyncOutput {
  chapters: ChapterInfo[];
  pipeline_metadata: PipelineMetadata;
}

export class ResultMerger {
  private config: MergerConfig;

  constructor(config: MergerConfig) {
    this.config = config;
  }

  merge(
    chapterResults: ChapterResult[],
    phaseTimings: {
      draft_transcription_ms: number;
      chapter_analysis_ms: number;
      audio_splitting_ms: number;
      quality_transcription_ms: number;
    }
  ): MergedOutput {
    const startTime = Date.now();

    // Sort chapters by number
    const sortedResults = [...chapterResults].sort(
      (a, b) => a.chapter.chapter_number - b.chapter.chapter_number
    );

    // Merge all words and segments with adjusted IDs and timestamps
    const { allWords, allSegments, chapterInfos } = this.mergeChapterData(sortedResults);

    // Use JSONBuilder to create the base output
    const builder = new JSONBuilder();
    const baseOutput = builder.build({
      language: this.config.language,
      segments: allSegments,
      words: allWords,
      whisperModel: this.config.qualityModel,
      timeBucketSize: 0.5,
    });

    // Calculate total processing time
    const mergingTime = Date.now() - startTime;
    const totalProcessingTime =
      phaseTimings.draft_transcription_ms +
      phaseTimings.chapter_analysis_ms +
      phaseTimings.audio_splitting_ms +
      phaseTimings.quality_transcription_ms +
      mergingTime;

    // Create pipeline metadata
    const pipelineMetadata: PipelineMetadata = {
      pipeline_version: '1.0.0',
      draft_model: this.config.draftModel,
      quality_model: this.config.qualityModel,
      analyzer: this.config.analyzer || 'claude-code',
      total_processing_time_ms: totalProcessingTime,
      phases: {
        draft_transcription_ms: phaseTimings.draft_transcription_ms,
        chapter_analysis_ms: phaseTimings.chapter_analysis_ms,
        audio_splitting_ms: phaseTimings.audio_splitting_ms,
        quality_transcription_ms: phaseTimings.quality_transcription_ms,
        merging_ms: mergingTime,
      },
    };

    // Update engine info to include chapter pipeline
    const engineInfo = {
      ...baseOutput.engine_info,
      features: [
        ...baseOutput.engine_info.features,
        'chapter_pipeline',
        'claude_semantic_analysis',
        'parallel_processing',
      ],
    };

    return {
      ...baseOutput,
      engine_info: engineInfo,
      chapters: chapterInfos,
      pipeline_metadata: pipelineMetadata,
    };
  }

  private mergeChapterData(sortedResults: ChapterResult[]): {
    allWords: ProcessedWord[];
    allSegments: Segment[];
    chapterInfos: ChapterInfo[];
  } {
    const allWords: ProcessedWord[] = [];
    const allSegments: Segment[] = [];
    const chapterInfos: ChapterInfo[] = [];

    let globalWordId = 1;
    let globalSegmentId = 1;

    for (const result of sortedResults) {
      const timeOffset = result.chapter.start_time;
      const firstGlobalSegmentId = globalSegmentId;
      const chapterWordCount = result.words.length;

      // Track word ID mapping for segment word_ids adjustment
      const wordIdMap = new Map<number, number>();

      // Process words - adjust IDs and timestamps
      for (const word of result.words) {
        wordIdMap.set(word.Id, globalWordId);

        allWords.push({
          ...word,
          Id: globalWordId,
          start: word.start + timeOffset,
          end: word.end + timeOffset,
          original_start: word.original_start + timeOffset,
          original_end: word.original_end + timeOffset,
          segment_id: word.segment_id + globalSegmentId - 1, // Adjust segment reference
        });

        globalWordId++;
      }

      // Process segments - adjust IDs, timestamps, and word_ids
      for (const segment of result.segments) {
        const adjustedWordIds = segment.word_ids.map(id => wordIdMap.get(id) ?? id);

        allSegments.push({
          ...segment,
          id: globalSegmentId,
          start: segment.start + timeOffset,
          end: segment.end + timeOffset,
          word_ids: adjustedWordIds,
        });

        globalSegmentId++;
      }

      const lastGlobalSegmentId = globalSegmentId - 1;

      // Create chapter info
      chapterInfos.push({
        id: result.chapter.chapter_number,
        title: result.chapter.title,
        start_time: result.chapter.start_time,
        end_time: result.chapter.end_time,
        duration: result.chapter.end_time - result.chapter.start_time,
        word_count: chapterWordCount,
        segment_count: result.segments.length,
        summary: result.chapter.summary,
        first_segment_id: firstGlobalSegmentId,
        last_segment_id: lastGlobalSegmentId,
      });
    }

    return { allWords, allSegments, chapterInfos };
  }

  /**
   * Save merged output to a JSON file
   */
  async saveOutput(output: MergedOutput, outputPath: string): Promise<void> {
    await Bun.write(outputPath, JSON.stringify(output, null, 2));
  }
}
