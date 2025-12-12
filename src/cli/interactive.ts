import { readdirSync } from 'node:fs';
import { join, basename, dirname } from 'path';
import type { CLIConfig } from '../types/config';

// Audio directory - check multiple locations
const PROJECT_ROOT = dirname(dirname(import.meta.dir));
const AUDIO_DIRS = [
  join(PROJECT_ROOT, 'audio'),
  join(PROJECT_ROOT, '..', 'audio'),
  process.env.HOME + '/audio',
  process.cwd(),
];
const OUTPUT_DIR = join(PROJECT_ROOT, 'outputs');
const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.flac', '.ogg', '.webm', '.mp4'];

// TTY helpers
const setRawMode = (mode: boolean) => {
  if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
    process.stdin.setRawMode(mode);
  }
};

// ANSI escape codes
const CLEAR_LINE = '\x1b[2K';
const CURSOR_UP = '\x1b[A';
const CURSOR_START = '\r';
const HIDE_CURSOR = '\x1b[?25l';
const SHOW_CURSOR = '\x1b[?25h';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';
const CYAN = '\x1b[36m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const MAGENTA = '\x1b[35m';
const BG_CYAN = '\x1b[46m';
const BLACK = '\x1b[30m';

// Options
const LANGUAGES = [
  { value: 'en', label: 'en', desc: 'English' },
  { value: 'pt', label: 'pt-br', desc: 'Portuguese' },
  { value: 'auto', label: 'auto', desc: 'Auto-detect' },
];

const MODELS = [
  { value: 'tiny', label: 'tiny', desc: 'Fastest' },
  { value: 'base', label: 'base', desc: 'Fast' },
  { value: 'small', label: 'small', desc: 'Balanced' },
  { value: 'medium', label: 'medium', desc: 'Better quality' },
  { value: 'large', label: 'large', desc: 'Best quality' },
];

const MODES = [
  { value: 'sync', label: 'sync', desc: 'Word-level timestamps' },
  { value: 'text', label: 'text', desc: 'Plain transcription' },
];

const SPEED_OPTIONS = [
  { value: 'fast', label: 'fast', desc: 'beam=1', beam: 1, ffmpeg: false },
  { value: 'quality', label: 'quality', desc: 'beam=5 + ffmpeg', beam: 5, ffmpeg: true },
];

interface AudioFile {
  name: string;
  path: string;
}

let audioFilesCache: AudioFile[] | null = null;

function getAudioFiles(): AudioFile[] {
  if (audioFilesCache) return audioFilesCache;

  const allFiles: AudioFile[] = [];

  for (const dir of AUDIO_DIRS) {
    try {
      const files = readdirSync(dir);
      const audioFiles = files
        .filter(f => AUDIO_EXTENSIONS.some(ext => f.toLowerCase().endsWith(ext)))
        .map(f => ({
          name: f,
          path: join(dir, f),
        }));
      allFiles.push(...audioFiles);
    } catch {
      // Directory doesn't exist
    }
  }

  const unique = [...new Map(allFiles.map(f => [f.name, f])).values()];
  audioFilesCache = unique.sort((a, b) => a.name.localeCompare(b.name));
  return audioFilesCache;
}

// FZF-style single-column list picker
class ListPicker<T> {
  private selectedIndex = 0;
  private lastRenderedLines = 0;

  constructor(
    private title: string,
    private items: Array<{ value: T; label: string; desc?: string }>
  ) {}

  private render() {
    // Clear previous render
    if (this.lastRenderedLines > 0) {
      for (let i = 0; i < this.lastRenderedLines; i++) {
        process.stdout.write(CURSOR_UP + CLEAR_LINE);
      }
      process.stdout.write(CURSOR_START);
    }

    const lines: string[] = [];

    // Title
    lines.push(`${BOLD}${this.title}${RESET}`);
    lines.push('');

    // Items
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      const isSelected = i === this.selectedIndex;
      const desc = item?.desc ? ` ${DIM}(${item.desc})${RESET}` : '';

      if (isSelected) {
        lines.push(`${BG_CYAN}${BLACK}> ${item?.label}${RESET}${desc}`);
      } else {
        lines.push(`  ${DIM}${item?.label}${RESET}${desc}`);
      }
    }

    // Help text
    lines.push('');
    lines.push(`${DIM}↑↓ Navigate  Enter Select  Esc Cancel${RESET}`);

    // Print
    for (const line of lines) {
      process.stdout.write(line + '\n');
    }

    this.lastRenderedLines = lines.length;
  }

  async run(): Promise<T | null> {
    setRawMode(true);
    process.stdin.resume();
    process.stdout.write(HIDE_CURSOR);

    this.render();

    return new Promise((resolve) => {
      const cleanup = () => {
        setRawMode(false);
        process.stdin.removeListener('data', onKey);
        process.stdout.write(SHOW_CURSOR);
      };

      const onKey = (buf: Buffer) => {
        const key = buf.toString();

        // Ctrl+C
        if (key === '\x03') {
          cleanup();
          process.exit(0);
        }

        // Escape - cancel
        if (key === '\x1b' && buf.length === 1) {
          cleanup();
          resolve(null);
          return;
        }

        // Arrow Up
        if (key === '\x1b[A') {
          this.selectedIndex = Math.max(0, this.selectedIndex - 1);
          this.render();
          return;
        }

        // Arrow Down
        if (key === '\x1b[B') {
          this.selectedIndex = Math.min(this.items.length - 1, this.selectedIndex + 1);
          this.render();
          return;
        }

        // Enter - select
        if (key === '\r' || key === '\n') {
          const selected = this.items[this.selectedIndex];
          if (selected) {
            cleanup();
            resolve(selected.value);
          }
          return;
        }
      };

      process.stdin.on('data', onKey);
    });
  }
}

export async function runInteractiveMode(): Promise<CLIConfig | null> {
  const audioFiles = getAudioFiles();

  console.log();
  console.log(`${BOLD}${MAGENTA}SYNC ENGINE${RESET} ${DIM}v1.0.0${RESET}`);
  console.log();

  if (audioFiles.length === 0) {
    console.log(`${YELLOW}No audio files found${RESET}`);
    return null;
  }

  console.log(`${DIM}${audioFiles.length} audio file(s) found${RESET}`);
  console.log();

  // Step 1: Audio file
  const audioFileItems = audioFiles.map(f => ({
    value: f,
    label: f.name,
  }));
  const audioFile = await new ListPicker('Select audio file', audioFileItems).run();
  if (!audioFile) return null;
  console.log(`${GREEN}✓${RESET} ${audioFile.name}`);
  console.log();

  // Step 2: Language
  const language = await new ListPicker('Select language', LANGUAGES).run();
  if (!language) return null;
  const langItem = LANGUAGES.find(l => l.value === language);
  console.log(`${GREEN}✓${RESET} ${langItem?.label}`);
  console.log();

  // Step 3: Model
  const model = await new ListPicker('Select model', MODELS).run();
  if (!model) return null;
  const modelItem = MODELS.find(m => m.value === model);
  console.log(`${GREEN}✓${RESET} ${modelItem?.label}`);
  console.log();

  // Step 4: Mode
  const mode = await new ListPicker('Select mode', MODES).run();
  if (!mode) return null;
  const modeItem = MODES.find(m => m.value === mode);
  console.log(`${GREEN}✓${RESET} ${modeItem?.label}`);
  console.log();

  // Step 5: Speed
  const speedItems = SPEED_OPTIONS.map(s => ({
    value: s,
    label: s.label,
    desc: s.desc,
  }));
  const speed = await new ListPicker('Select speed', speedItems).run();
  if (!speed) return null;
  console.log(`${GREEN}✓${RESET} ${speed.label}`);
  console.log();

  // Summary
  const optionsStr = [langItem?.label, modelItem?.label, modeItem?.label, speed.label].filter(Boolean).join(' | ');
  console.log(`${GREEN}Ready:${RESET} ${basename(audioFile.path)} ${DIM}(${optionsStr})${RESET}`);
  console.log();

  // Output to outputs directory
  const ext = mode === 'text' ? '.txt' : '_sync.json';
  const outputFileName = basename(audioFile.path).replace(/\.[^.]+$/, ext);
  const outputFile = join(OUTPUT_DIR, outputFileName);

  return {
    audioFile: audioFile.path,
    outputFile,
    language: language as string,
    whisperModel: model as CLIConfig['whisperModel'],
    pythonPath: 'python3',
    timeout: 300000,
    verbose: false,
    quiet: false,
    mode: mode as 'sync' | 'text',
    preprocess: speed.ffmpeg,
    beamSize: speed.beam,
  };
}
