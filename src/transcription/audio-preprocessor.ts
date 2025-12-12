import { tmpdir } from 'node:os';
import { join } from 'path';
import { randomBytes } from 'node:crypto';
import { unlink } from 'node:fs/promises';

export class AudioPreprocessor {
  private tempFiles: Set<string> = new Set();

  private generateTempPath(): string {
    const hash = randomBytes(8).toString('hex');
    return join(tmpdir(), `sync-engine-${hash}.wav`);
  }

  async preprocessAudio(inputPath: string): Promise<string> {
    const outputPath = this.generateTempPath();

    const proc = Bun.spawn({
      cmd: [
        'ffmpeg',
        '-y',
        '-i', inputPath,
        '-ar', '16000',
        '-ac', '1',
        '-f', 'wav',
        outputPath,
      ],
      stdout: 'pipe',
      stderr: 'pipe',
    });

    const exitCode = await proc.exited;

    if (exitCode !== 0) {
      const stderr = await new Response(proc.stderr as ReadableStream).text();
      throw new Error(`FFmpeg preprocessing failed: ${stderr}`);
    }

    this.tempFiles.add(outputPath);
    return outputPath;
  }

  async cleanup(): Promise<void> {
    for (const file of this.tempFiles) {
      try {
        await unlink(file);
      } catch {
        // Ignore cleanup errors
      }
    }
    this.tempFiles.clear();
  }
}
