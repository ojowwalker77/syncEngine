import { mkdir } from 'node:fs/promises';
import { dirname } from 'path';
import { parseArgs, printHelp } from './cli/args';
import { CLIOutput } from './cli/output';
import { SyncEngineError, ErrorCode } from './cli/errors';
import { PythonBridge } from './transcription/python-bridge';
import { ensurePythonEnvironment } from './transcription/python-setup';
import { Processor } from './processing/processor';
import { JSONBuilder } from './output/json-builder';
import { runInteractiveMode } from './cli/interactive';
import { DEFAULT_PROCESSING_CONFIG } from './types/config';
import type { CLIConfig } from './types/config';

const VERSION = '1.0.0';

async function runEngine(config: CLIConfig): Promise<void> {
  // Chapter pipeline is now manual - see CLAUDE.md
  if (config.pipeline === 'chapter') {
    console.log('Chapter pipeline requires manual Claude Code integration.');
    console.log('See CLAUDE.md for instructions on how to process audiobooks with chapters.');
    console.log('');
    console.log('Quick start:');
    console.log('  1. Generate draft: bun run src/index.ts audiobook.mp3 --model tiny --mode text -o draft.txt');
    console.log('  2. Ask Claude Code to analyze the draft and create breakpoints.json');
    console.log('  3. Use ffmpeg to split audio at chapter boundaries');
    console.log('  4. Transcribe each chapter: bun run src/index.ts chapter_001.mp3 --mode sync');
    process.exit(0);
  }

  const output = new CLIOutput(config.quiet, config.verbose);
  const mode = config.mode || 'sync';

  try {
    output.header(`SYNC ENGINE v${VERSION}`);
    output.info(`Audio: ${config.audioFile}`);
    output.info(`Output: ${config.outputFile}`);
    output.info(`Language: ${config.language}`);
    output.info(`Model: ${config.whisperModel}`);
    output.info(`Mode: ${mode}`);

    // Step 0: Ensure Python environment is ready
    output.step('Checking Python environment...');
    const pythonEnv = await ensurePythonEnvironment(config.verbose);

    // Step 1: Python transcription
    if (config.preprocess) {
      output.step('Preprocessing audio with FFmpeg...');
    }

    output.step('Running transcription...');

    const pythonBridge = new PythonBridge({
      pythonPath: pythonEnv.pythonPath,
      timeout: config.timeout,
      preprocess: config.preprocess,
      beamSize: config.beamSize,
    });

    const rawResult = await pythonBridge.transcribe(
      config.audioFile,
      config.language,
      config.whisperModel
    );

    // Cleanup preprocessed temp files
    await pythonBridge.cleanup();

    output.debug(`Raw words: ${rawResult.words.length}`);

    // Ensure output directory exists
    await mkdir(dirname(config.outputFile), { recursive: true });

    // Text mode - just output plain transcription
    if (mode === 'text') {
      output.step('Writing transcription...');

      const text = rawResult.words.map(w => w.word).join(' ');
      await Bun.write(config.outputFile, text);

      output.success('Transcription complete!');
      output.info(`Words: ${rawResult.words.length}`);
      return;
    }

    // Sync mode - full processing
    // Step 2: Processing
    output.step('Processing segments and timing...');

    const processor = new Processor(DEFAULT_PROCESSING_CONFIG);
    const processed = await processor.process(rawResult.words);

    output.debug(`Segments: ${processed.segments.length}`);
    output.debug(`Processed words: ${processed.words.length}`);

    // Step 3: Build output
    output.step('Building output...');

    const jsonBuilder = new JSONBuilder();
    const finalOutput = jsonBuilder.build({
      language: rawResult.language,
      segments: processed.segments,
      words: processed.words,
      whisperModel: config.whisperModel,
      timeBucketSize: DEFAULT_PROCESSING_CONFIG.timeBucketSize,
    });

    // Step 4: Write file
    output.step('Writing output file...');

    await Bun.write(config.outputFile, JSON.stringify(finalOutput, null, 2));

    // Success output
    output.success('Sync file created successfully!');
    output.stats({
      segments: finalOutput.analytics.total_segments,
      words: finalOutput.analytics.total_words,
      duration: finalOutput.analytics.total_duration,
      wpm: finalOutput.analytics.words_per_minute,
      complexity: finalOutput.analytics.average_complexity,
    });

  } catch (error) {
    if (error instanceof SyncEngineError) {
      output.error(error);
    } else {
      output.error(
        new SyncEngineError(
          `Unexpected error: ${error}`,
          ErrorCode.PYTHON_SCRIPT_ERROR,
          { originalError: String(error) }
        )
      );
    }
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const args = parseArgs();

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  if (args.version) {
    console.log(`sync-engine v${VERSION}`);
    process.exit(0);
  }

  // If no audio file provided, run interactive mode
  if (!args.audioFile) {
    const config = await runInteractiveMode();
    if (config) {
      await runEngine(config);
    }
    process.exit(0);
  }

  // Run with CLI args
  await runEngine(args);
}

main();
