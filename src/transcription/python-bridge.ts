import { SyncEngineError, ErrorCode } from '../cli/errors';
import type { RawTranscriptionResult } from './types';
import { join, dirname } from 'path';
import { AudioPreprocessor } from './audio-preprocessor';

export interface PythonBridgeConfig {
  pythonPath: string;
  timeout: number;
  preprocess?: boolean;
  beamSize?: number;
}

export class PythonBridge {
  private pythonPath: string;
  private scriptPath: string;
  private timeout: number;
  private preprocess: boolean;
  private beamSize: number;
  private preprocessor: AudioPreprocessor;

  constructor(config: PythonBridgeConfig) {
    this.pythonPath = config.pythonPath;
    this.timeout = config.timeout;
    this.preprocess = config.preprocess ?? false;
    this.beamSize = config.beamSize ?? 1;
    this.preprocessor = new AudioPreprocessor();
    this.scriptPath = this.resolveScriptPath();
  }

  private resolveScriptPath(): string {
    // For compiled binary: look relative to executable
    const execDir = dirname(process.execPath);
    const compiledPath = join(execDir, 'python', 'transcribe.py');

    // For dev mode: look relative to source
    const devPath = join(dirname(dirname(import.meta.dir)), 'python', 'transcribe.py');

    // Check compiled path first (works for both, but dev path is more reliable in dev)
    const fs = require('fs');
    if (fs.existsSync(compiledPath)) {
      return compiledPath;
    }
    return devPath;
  }

  async cleanup(): Promise<void> {
    await this.preprocessor.cleanup();
  }

  async transcribe(
    audioFile: string,
    language: string,
    model: string
  ): Promise<RawTranscriptionResult> {
    // Validate audio file exists
    const file = Bun.file(audioFile);
    if (!(await file.exists())) {
      throw new SyncEngineError(
        `Audio file not found: ${audioFile}`,
        ErrorCode.FILE_NOT_FOUND,
        { path: audioFile }
      );
    }

    // Preprocess audio if enabled
    let processedFile = audioFile;
    if (this.preprocess) {
      processedFile = await this.preprocessor.preprocessAudio(audioFile);
    }

    // Spawn Python process
    const proc = Bun.spawn({
      cmd: [
        this.pythonPath,
        this.scriptPath,
        processedFile,
        '--language', language,
        '--model', model,
        '--beam', String(this.beamSize),
      ],
      stdout: 'pipe',
      stderr: 'pipe',
    });

    // Create timeout promise
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        proc.kill();
        reject(
          new SyncEngineError(
            `Python transcription timed out after ${this.timeout}ms`,
            ErrorCode.PYTHON_TIMEOUT,
            { timeout: this.timeout }
          )
        );
      }, this.timeout);
    });

    try {
      // Race between completion and timeout
      const result = await Promise.race([
        this.collectOutput(proc),
        timeoutPromise,
      ]);

      return this.parseResult(result);
    } catch (error) {
      if (error instanceof SyncEngineError) {
        throw error;
      }
      throw new SyncEngineError(
        `Python transcription failed: ${error}`,
        ErrorCode.PYTHON_SCRIPT_ERROR,
        { originalError: String(error) }
      );
    }
  }

  private async collectOutput(
    proc: ReturnType<typeof Bun.spawn>
  ): Promise<{ stdout: string; stderr: string; exitCode: number }> {
    // We know stdout/stderr are ReadableStreams because we set stdout: 'pipe' and stderr: 'pipe'
    const stdoutStream = proc.stdout as ReadableStream<Uint8Array>;
    const stderrStream = proc.stderr as ReadableStream<Uint8Array>;

    const stdout = await new Response(stdoutStream).text();
    const stderr = await new Response(stderrStream).text();
    const exitCode = await proc.exited;

    if (exitCode !== 0) {
      throw new SyncEngineError(
        `Python script exited with code ${exitCode}: ${stderr}`,
        ErrorCode.PYTHON_SCRIPT_ERROR,
        { exitCode, stderr }
      );
    }

    return { stdout, stderr, exitCode };
  }

  private parseResult(output: {
    stdout: string;
    stderr: string;
  }): RawTranscriptionResult {
    try {
      const result = JSON.parse(output.stdout) as RawTranscriptionResult;

      if (!result.success) {
        throw new SyncEngineError(
          `Transcription failed: ${result.error}`,
          ErrorCode.TRANSCRIPTION_FAILED,
          { pythonError: result.error }
        );
      }

      if (!result.words || result.words.length === 0) {
        throw new SyncEngineError(
          'No words found in transcription',
          ErrorCode.NO_WORDS_FOUND
        );
      }

      return result;
    } catch (e) {
      if (e instanceof SyncEngineError) throw e;
      throw new SyncEngineError(
        `Failed to parse Python output: ${e}`,
        ErrorCode.PYTHON_SCRIPT_ERROR,
        { stdout: output.stdout.slice(0, 500) }
      );
    }
  }
}
