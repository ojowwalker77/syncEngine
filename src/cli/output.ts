import { SyncEngineError, getSuggestions } from './errors';

export class CLIOutput {
  private quiet: boolean;
  private verbose: boolean;

  constructor(quiet = false, verbose = false) {
    this.quiet = quiet;
    this.verbose = verbose;
  }

  header(text: string): void {
    if (this.quiet) return;
    console.log(`\n=== ${text} ===\n`);
  }

  info(text: string): void {
    if (this.quiet) return;
    console.log(`  ${text}`);
  }

  step(text: string): void {
    if (this.quiet) return;
    console.log(`\n> ${text}`);
  }

  debug(text: string): void {
    if (!this.verbose) return;
    console.log(`  [debug] ${text}`);
  }

  success(text: string): void {
    if (this.quiet) return;
    console.log(`\n[OK] ${text}`);
  }

  stats(data: {
    segments: number;
    words: number;
    duration: number;
    wpm: number;
    complexity: number;
  }): void {
    if (this.quiet) return;
    console.log(`
Stats:
  Segments: ${data.segments}
  Words: ${data.words}
  Duration: ${data.duration.toFixed(2)}s
  WPM: ${data.wpm.toFixed(1)}
  Avg Complexity: ${data.complexity.toFixed(2)}
`);
  }

  error(error: SyncEngineError | Error): void {
    if (error instanceof SyncEngineError) {
      console.error(`\n[ERROR] ${error.code}`);
      console.error(`  ${error.message}`);

      if (error.details && Object.keys(error.details).length > 0) {
        console.error('\n  Details:');
        for (const [key, value] of Object.entries(error.details)) {
          console.error(`    ${key}: ${value}`);
        }
      }

      const suggestions = getSuggestions(error.code);
      if (suggestions.length > 0) {
        console.error('\n  Suggestions:');
        for (const suggestion of suggestions) {
          console.error(`    - ${suggestion}`);
        }
      }
    } else {
      console.error(`\n[ERROR] ${error.message}`);
    }
  }
}
