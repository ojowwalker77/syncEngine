import { join, basename, dirname } from 'path';
import type { CLIConfig } from '../types/config';

const PROJECT_ROOT = dirname(dirname(import.meta.dir));
const OUTPUT_DIR = join(PROJECT_ROOT, 'outputs');

export interface ParsedArgs extends CLIConfig {
  help: boolean;
  version: boolean;
}

const LANGUAGE_MAPPING: Record<string, string> = {
  english: 'en',
  portuguese: 'pt',
  spanish: 'es',
  french: 'fr',
  german: 'de',
  italian: 'it',
  japanese: 'ja',
  chinese: 'zh',
  russian: 'ru',
  korean: 'ko',
};

export function parseArgs(): ParsedArgs {
  const args = Bun.argv.slice(2);

  const parsed: ParsedArgs = {
    audioFile: '',
    outputFile: '',
    language: 'en',
    whisperModel: 'base',
    pythonPath: 'python3',
    timeout: 300000, // 5 minutes
    verbose: false,
    quiet: false,
    preprocess: false,
    beamSize: 1,
    help: false,
    version: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    switch (arg) {
      case '-h':
      case '--help':
        parsed.help = true;
        break;
      case '-v':
      case '--version':
        parsed.version = true;
        break;
      case '-l':
      case '--language':
        parsed.language = normalizeLanguage(args[++i] || 'en');
        break;
      case '-m':
      case '--model': {
        const model = args[++i];
        if (model) {
          parsed.whisperModel = model as ParsedArgs['whisperModel'];
        }
        break;
      }
      case '-o':
      case '--output':
        parsed.outputFile = args[++i] ?? '';
        break;
      case '--python':
        parsed.pythonPath = args[++i] || 'python3';
        break;
      case '--timeout':
        parsed.timeout = parseInt(args[++i] || '300000', 10);
        break;
      case '--verbose':
        parsed.verbose = true;
        break;
      case '-q':
      case '--quiet':
        parsed.quiet = true;
        break;
      case '--preprocess':
        parsed.preprocess = true;
        break;
      case '--beam':
        parsed.beamSize = Math.min(5, Math.max(1, parseInt(args[++i] || '1', 10)));
        break;
      default:
        if (arg && !arg.startsWith('-') && !parsed.audioFile) {
          parsed.audioFile = arg;
        }
    }
  }

  // Derive output file if not specified - save to outputs directory
  if (parsed.audioFile && !parsed.outputFile) {
    const audioBaseName = basename(parsed.audioFile).replace(/\.[^.]+$/, '');
    parsed.outputFile = join(OUTPUT_DIR, `${audioBaseName}_sync.json`);
  }

  return parsed;
}

function normalizeLanguage(lang: string): string {
  const lower = lang.toLowerCase();
  return LANGUAGE_MAPPING[lower] || lower;
}

export function printHelp(): void {
  console.log(`
sync-engine - Advanced transcription sync engine v1.0.0

USAGE:
  sync-engine <audio-file> [options]
  bun run src/index.ts <audio-file> [options]

ARGUMENTS:
  <audio-file>              Path to audio file (mp3, wav, m4a, etc.)

OPTIONS:
  -o, --output <file>       Output JSON file (default: <audio>_whisperx.json)
  -l, --language <code>     Language code or name (default: en)
                            Codes: en, pt, es, fr, de, it, ja, zh, ru, ko
                            Names: english, portuguese, spanish, french, etc.
  -m, --model <model>       Whisper model (default: base)
                            Options: tiny, base, small, medium, large
  --python <path>           Path to Python executable (default: python3)
  --timeout <ms>            Transcription timeout in ms (default: 300000)
  --verbose                 Enable verbose output
  -q, --quiet               Suppress all output except errors
  --preprocess              Convert audio to 16kHz mono WAV before transcription
  --beam <size>             Beam search size 1-5 (default: 1, higher=slower+better)
  -h, --help                Show this help message
  -v, --version             Show version number

EXAMPLES:
  sync-engine audio.mp3
  sync-engine audio.mp3 -o output.json -l portuguese
  sync-engine audio.mp3 --model large --timeout 600000
  sync-engine audio.mp3 --verbose

OUTPUT:
  Generates a JSON file with synchronized transcript data including:
  - Word-level timestamps with adaptive buffers
  - Optimized segments (2-15 words)
  - Performance indices for O(log n) lookups
  - Analytics and complexity metrics
`);
}
