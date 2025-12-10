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
const BG_GREEN = '\x1b[42m';
const BLACK = '\x1b[30m';

// Options
const LANGUAGES = [
  { code: 'en', label: 'en' },
  { code: 'pt', label: 'pt-br' },
];
const MODELS = ['tiny', 'base', 'small', 'medium', 'large'];
const MODES = [
  { value: 'sync', label: 'sync', desc: 'Word-level timestamps' },
  { value: 'text', label: 'text', desc: 'Plain transcription' },
];
const PREPROCESS_OPTIONS = [
  { value: false, label: 'off' },
  { value: true, label: 'on' },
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

// File picker with inline dropdown
class FilePicker {
  private input = '';
  private cursorPos = 0;
  private selectedIndex = 0;
  private showDropdown = false;
  private maxVisible = 8;
  private lastRenderedLines = 0;

  constructor(private prompt: string) {}

  private getMatches(): string[] {
    if (!this.input.startsWith('@')) return [];
    const partial = this.input.slice(1).toLowerCase();
    const files = getAudioFiles();
    return files.filter(f => f.name.toLowerCase().includes(partial)).map(f => f.name);
  }

  private render() {
    const matches = this.getMatches();

    if (this.lastRenderedLines > 0) {
      for (let i = 0; i < this.lastRenderedLines; i++) {
        process.stdout.write(CURSOR_UP + CLEAR_LINE);
      }
    }
    process.stdout.write(CURSOR_START + CLEAR_LINE);

    process.stdout.write(`${this.prompt}${this.input}`);

    let lines = 0;
    if (this.showDropdown && matches.length > 0) {
      const visible = matches.slice(0, this.maxVisible);
      process.stdout.write('\n');

      for (let i = 0; i < visible.length; i++) {
        const opt = visible[i];
        const isSelected = i === this.selectedIndex;

        if (isSelected) {
          process.stdout.write(`${BG_CYAN}${BLACK} ${opt} ${RESET}`);
        } else {
          process.stdout.write(`${DIM} ${opt} ${RESET}`);
        }

        if (i < visible.length - 1) process.stdout.write('\n');
        lines++;
      }

      process.stdout.write(`\x1b[${lines}A`);
      process.stdout.write(CURSOR_START);
      process.stdout.write(`\x1b[${this.prompt.replace(/\x1b\[[0-9;]*m/g, '').length + this.cursorPos}C`);
    }

    this.lastRenderedLines = lines;
  }

  private clearDropdown() {
    if (this.lastRenderedLines > 0) {
      process.stdout.write('\x1b[s');
      for (let i = 0; i < this.lastRenderedLines; i++) {
        process.stdout.write('\n' + CLEAR_LINE);
      }
      process.stdout.write('\x1b[u');
      this.lastRenderedLines = 0;
    }
  }

  async run(): Promise<string | null> {
    setRawMode(true);
    process.stdin.resume();
    process.stdout.write(HIDE_CURSOR);

    this.render();

    return new Promise((resolve) => {
      const cleanup = () => {
        this.clearDropdown();
        setRawMode(false);
        process.stdin.removeListener('data', onKey);
        process.stdout.write(SHOW_CURSOR);
        process.stdout.write('\n');
      };

      const onKey = (buf: Buffer) => {
        const key = buf.toString();
        const matches = this.getMatches();

        if (key === '\x03') { cleanup(); process.exit(0); }

        if (key === '\x1b' && buf.length === 1) {
          if (this.showDropdown) {
            this.showDropdown = false;
            this.clearDropdown();
            this.render();
          } else {
            cleanup();
            resolve(null);
          }
          return;
        }

        if (key === '\r' || key === '\n') {
          if (this.showDropdown && matches.length > 0 && matches[this.selectedIndex]) {
            // Select from dropdown and immediately confirm
            cleanup();
            resolve(matches[this.selectedIndex] || null);
          } else if (this.input.startsWith('@') && this.input.length > 1) {
            cleanup();
            resolve(this.input.slice(1));
          }
          return;
        }

        if (key === '\t' && matches.length > 0) {
          if (!this.showDropdown) {
            this.showDropdown = true;
            this.selectedIndex = 0;
          } else {
            this.selectedIndex = (this.selectedIndex + 1) % Math.min(matches.length, this.maxVisible);
          }
          this.render();
          return;
        }

        if (key === '\x1b[A' && this.showDropdown) {
          this.selectedIndex = Math.max(0, this.selectedIndex - 1);
          this.render();
          return;
        }

        if (key === '\x1b[B' && this.showDropdown) {
          this.selectedIndex = Math.min(Math.min(matches.length, this.maxVisible) - 1, this.selectedIndex + 1);
          this.render();
          return;
        }

        if (key === '\x7f' || key === '\b') {
          if (this.cursorPos > 0) {
            this.input = this.input.slice(0, this.cursorPos - 1) + this.input.slice(this.cursorPos);
            this.cursorPos--;
            this.selectedIndex = 0;
            this.showDropdown = this.input.startsWith('@') && this.input.length > 1;
          }
          this.clearDropdown();
          this.render();
          return;
        }

        if (key.length === 1 && key >= ' ') {
          this.input = this.input.slice(0, this.cursorPos) + key + this.input.slice(this.cursorPos);
          this.cursorPos++;
          this.selectedIndex = 0;
          // Only show dropdown for @filename, not for other characters
          this.showDropdown = this.input.startsWith('@') && this.getMatches().length > 0;
          this.clearDropdown();
          this.render();
        }
      };

      process.stdin.on('data', onKey);
    });
  }
}

// Four-column options picker
class OptionsPicker {
  private langIndex = 0;
  private modelIndex = 0;
  private modeIndex = 0;
  private preprocessIndex = 0;
  private column: 'lang' | 'model' | 'mode' | 'preprocess' | 'confirm' = 'lang';
  private selectedLang: number | null = null;
  private selectedModel: number | null = null;
  private selectedMode: number | null = null;
  private selectedPreprocess: number | null = 0; // Default to 'off'
  private lastRenderedLines = 0;

  render() {
    // Clear previous
    if (this.lastRenderedLines > 0) {
      for (let i = 0; i < this.lastRenderedLines; i++) {
        process.stdout.write(CURSOR_UP + CLEAR_LINE);
      }
      process.stdout.write(CURSOR_START);
    }

    const lines: string[] = [];
    const COL_WIDTH = 10;

    // Column headers
    const langHeader = this.column === 'lang' ? `${BOLD}${CYAN}LANG${RESET}` : `${DIM}LANG${RESET}`;
    const modelHeader = this.column === 'model' ? `${BOLD}${CYAN}MODEL${RESET}` : `${DIM}MODEL${RESET}`;
    const modeHeader = this.column === 'mode' ? `${BOLD}${CYAN}MODE${RESET}` : `${DIM}MODE${RESET}`;
    const preprocessHeader = this.column === 'preprocess' ? `${BOLD}${CYAN}FFMPEG${RESET}` : `${DIM}FFMPEG${RESET}`;
    lines.push(`${langHeader}${''.padEnd(COL_WIDTH - 4)}${modelHeader}${''.padEnd(COL_WIDTH - 5)}${modeHeader}${''.padEnd(COL_WIDTH - 4)}${preprocessHeader}`);

    // Options
    const maxRows = Math.max(LANGUAGES.length, MODELS.length, MODES.length, PREPROCESS_OPTIONS.length);
    for (let i = 0; i < maxRows; i++) {
      let langCol = ''.padEnd(COL_WIDTH);
      let modelCol = ''.padEnd(COL_WIDTH);
      let modeCol = ''.padEnd(COL_WIDTH);
      let preprocessCol = '';

      if (i < LANGUAGES.length) {
        const lang = LANGUAGES[i];
        const isHover = this.column === 'lang' && this.langIndex === i;
        const isSelected = this.selectedLang === i;
        const mark = isSelected ? '✓ ' : '  ';
        const text = `${mark}${lang?.label}`;

        if (isHover) {
          langCol = `${BG_CYAN}${BLACK}${text.padEnd(COL_WIDTH)}${RESET}`;
        } else if (isSelected) {
          langCol = `${GREEN}${text.padEnd(COL_WIDTH)}${RESET}`;
        } else {
          langCol = `${DIM}${text.padEnd(COL_WIDTH)}${RESET}`;
        }
      }

      if (i < MODELS.length) {
        const model = MODELS[i];
        const isHover = this.column === 'model' && this.modelIndex === i;
        const isSelected = this.selectedModel === i;
        const mark = isSelected ? '✓ ' : '  ';
        const text = `${mark}${model}`;

        if (isHover) {
          modelCol = `${BG_CYAN}${BLACK}${text.padEnd(COL_WIDTH)}${RESET}`;
        } else if (isSelected) {
          modelCol = `${GREEN}${text.padEnd(COL_WIDTH)}${RESET}`;
        } else {
          modelCol = `${DIM}${text.padEnd(COL_WIDTH)}${RESET}`;
        }
      }

      if (i < MODES.length) {
        const mode = MODES[i];
        const isHover = this.column === 'mode' && this.modeIndex === i;
        const isSelected = this.selectedMode === i;
        const mark = isSelected ? '✓ ' : '  ';
        const text = `${mark}${mode?.label}`;

        if (isHover) {
          modeCol = `${BG_CYAN}${BLACK}${text.padEnd(COL_WIDTH)}${RESET}`;
        } else if (isSelected) {
          modeCol = `${GREEN}${text.padEnd(COL_WIDTH)}${RESET}`;
        } else {
          modeCol = `${DIM}${text.padEnd(COL_WIDTH)}${RESET}`;
        }
      }

      if (i < PREPROCESS_OPTIONS.length) {
        const opt = PREPROCESS_OPTIONS[i];
        const isHover = this.column === 'preprocess' && this.preprocessIndex === i;
        const isSelected = this.selectedPreprocess === i;
        const mark = isSelected ? '✓ ' : '  ';
        const text = `${mark}${opt?.label}`;

        if (isHover) {
          preprocessCol = `${BG_CYAN}${BLACK}${text.padEnd(COL_WIDTH)}${RESET}`;
        } else if (isSelected) {
          preprocessCol = `${GREEN}${text.padEnd(COL_WIDTH)}${RESET}`;
        } else {
          preprocessCol = `${DIM}${text.padEnd(COL_WIDTH)}${RESET}`;
        }
      }

      lines.push(`${langCol}${modelCol}${modeCol}${preprocessCol}`);
    }

    lines.push('');

    // Confirm button
    const canConfirm = this.selectedLang !== null && this.selectedModel !== null && this.selectedMode !== null && this.selectedPreprocess !== null;
    if (canConfirm) {
      const isHover = this.column === 'confirm';
      if (isHover) {
        lines.push(`${BG_GREEN}${BLACK} Use Selection ${RESET}`);
      } else {
        lines.push(`${GREEN} Use Selection ${RESET}`);
      }
    } else {
      lines.push(`${DIM}Select all options${RESET}`);
    }

    // Print
    for (const line of lines) {
      process.stdout.write(line + '\n');
    }

    this.lastRenderedLines = lines.length;
  }

  async run(): Promise<{ language: string; model: string; mode: string; preprocess: boolean } | null> {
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

        if (key === '\x03') { cleanup(); process.exit(0); }

        if (key === '\x1b' && buf.length === 1) {
          cleanup();
          resolve(null);
          return;
        }

        // Arrow Up
        if (key === '\x1b[A') {
          if (this.column === 'lang') {
            this.langIndex = Math.max(0, this.langIndex - 1);
          } else if (this.column === 'model') {
            this.modelIndex = Math.max(0, this.modelIndex - 1);
          } else if (this.column === 'mode') {
            this.modeIndex = Math.max(0, this.modeIndex - 1);
          } else if (this.column === 'preprocess') {
            this.preprocessIndex = Math.max(0, this.preprocessIndex - 1);
          } else if (this.column === 'confirm') {
            this.column = 'preprocess';
          }
          this.render();
          return;
        }

        // Arrow Down
        if (key === '\x1b[B') {
          if (this.column === 'lang') {
            this.langIndex = Math.min(LANGUAGES.length - 1, this.langIndex + 1);
          } else if (this.column === 'model') {
            this.modelIndex = Math.min(MODELS.length - 1, this.modelIndex + 1);
          } else if (this.column === 'mode') {
            this.modeIndex = Math.min(MODES.length - 1, this.modeIndex + 1);
          } else if (this.column === 'preprocess') {
            const canConfirm = this.selectedLang !== null && this.selectedModel !== null && this.selectedMode !== null && this.selectedPreprocess !== null;
            if (this.preprocessIndex < PREPROCESS_OPTIONS.length - 1) {
              this.preprocessIndex++;
            } else if (canConfirm) {
              this.column = 'confirm';
            }
          }
          this.render();
          return;
        }

        // Arrow Left
        if (key === '\x1b[D') {
          if (this.column === 'model') {
            this.column = 'lang';
          } else if (this.column === 'mode') {
            this.column = 'model';
          } else if (this.column === 'preprocess') {
            this.column = 'mode';
          } else if (this.column === 'confirm') {
            this.column = 'lang';
          }
          this.render();
          return;
        }

        // Arrow Right
        if (key === '\x1b[C') {
          if (this.column === 'lang') {
            this.column = 'model';
          } else if (this.column === 'model') {
            this.column = 'mode';
          } else if (this.column === 'mode') {
            this.column = 'preprocess';
          } else if (this.column === 'confirm') {
            this.column = 'preprocess';
          }
          this.render();
          return;
        }

        // Enter or Space - select
        if (key === '\r' || key === '\n' || key === ' ') {
          if (this.column === 'lang') {
            this.selectedLang = this.langIndex;
          } else if (this.column === 'model') {
            this.selectedModel = this.modelIndex;
          } else if (this.column === 'mode') {
            this.selectedMode = this.modeIndex;
          } else if (this.column === 'preprocess') {
            this.selectedPreprocess = this.preprocessIndex;
          } else if (this.column === 'confirm') {
            if (this.selectedLang !== null && this.selectedModel !== null && this.selectedMode !== null && this.selectedPreprocess !== null) {
              const lang = LANGUAGES[this.selectedLang];
              const model = MODELS[this.selectedModel];
              const mode = MODES[this.selectedMode];
              const preprocess = PREPROCESS_OPTIONS[this.selectedPreprocess];
              if (lang && model && mode && preprocess !== undefined) {
                cleanup();
                resolve({ language: lang.code, model, mode: mode.value, preprocess: preprocess.value });
                return;
              }
            }
          }
          this.render();
          return;
        }

        // Tab - cycle columns
        if (key === '\t') {
          const canConfirm = this.selectedLang !== null && this.selectedModel !== null && this.selectedMode !== null && this.selectedPreprocess !== null;
          if (this.column === 'lang') {
            this.column = 'model';
          } else if (this.column === 'model') {
            this.column = 'mode';
          } else if (this.column === 'mode') {
            this.column = 'preprocess';
          } else if (this.column === 'preprocess') {
            this.column = canConfirm ? 'confirm' : 'lang';
          } else {
            this.column = 'lang';
          }
          this.render();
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

  // Step 1: Pick file
  console.log(`${CYAN}1.${RESET} Select audio file ${DIM}(type @ to search)${RESET}`);
  const filePicker = new FilePicker(`${CYAN}>${RESET} `);
  const fileName = await filePicker.run();

  if (!fileName) return null;

  const audioFile = audioFiles.find(f =>
    f.name === fileName || f.name.toLowerCase() === fileName.toLowerCase()
  );

  if (!audioFile) {
    console.log(`${YELLOW}File not found: ${fileName}${RESET}`);
    return null;
  }

  console.log(`${GREEN}✓${RESET} ${audioFile.name}`);
  console.log();

  // Step 2: Pick options
  console.log(`${CYAN}2.${RESET} Select language and model ${DIM}(←→ ↑↓ Enter)${RESET}`);
  console.log();

  const optionsPicker = new OptionsPicker();
  const options = await optionsPicker.run();

  if (!options) return null;

  console.log();
  const preprocessLabel = options.preprocess ? 'ffmpeg' : '';
  const optionsStr = [options.language, options.model, options.mode, preprocessLabel].filter(Boolean).join(', ');
  console.log(`${GREEN}Running:${RESET} ${basename(audioFile.path)} ${DIM}(${optionsStr})${RESET}`);
  console.log();

  // Output to outputs directory
  const ext = options.mode === 'text' ? '.txt' : '_sync.json';
  const outputFileName = basename(audioFile.path).replace(/\.[^.]+$/, ext);
  const outputFile = join(OUTPUT_DIR, outputFileName);

  return {
    audioFile: audioFile.path,
    outputFile,
    language: options.language,
    whisperModel: options.model as CLIConfig['whisperModel'],
    pythonPath: 'python3',
    timeout: 300000,
    verbose: false,
    quiet: false,
    mode: options.mode as 'sync' | 'text',
    preprocess: options.preprocess,
  };
}
