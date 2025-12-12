import { join, dirname } from 'path';
import { existsSync } from 'fs';

function getProjectRoot(): string {
  // For compiled binary: use directory of executable
  const execDir = dirname(process.execPath);
  const compiledVenv = join(execDir, '.venv');

  // For dev mode: use import.meta.dir
  const devRoot = dirname(dirname(import.meta.dir));

  // Check which one has the python folder (indicates correct root)
  if (existsSync(join(execDir, 'python'))) {
    return execDir;
  }
  return devRoot;
}

const PROJECT_ROOT = getProjectRoot();
const VENV_PATH = join(PROJECT_ROOT, '.venv');
const VENV_PYTHON = join(VENV_PATH, 'bin', 'python');
const REQUIREMENTS_PATH = join(PROJECT_ROOT, 'python', 'requirements.txt');

export interface PythonEnvironment {
  pythonPath: string;
  isVenv: boolean;
}

async function commandExists(cmd: string): Promise<boolean> {
  try {
    const proc = Bun.spawn({
      cmd: ['which', cmd],
      stdout: 'pipe',
      stderr: 'pipe',
    });
    await proc.exited;
    return proc.exitCode === 0;
  } catch {
    return false;
  }
}

async function checkModule(pythonPath: string, moduleName: string): Promise<boolean> {
  try {
    const proc = Bun.spawn({
      cmd: [pythonPath, '-c', `import ${moduleName}`],
      stdout: 'pipe',
      stderr: 'pipe',
    });
    await proc.exited;
    return proc.exitCode === 0;
  } catch {
    return false;
  }
}

async function findCompatiblePython(): Promise<string | null> {
  // Try to find a compatible Python version (3.10, 3.11, or 3.12)
  // Python 3.13+ has issues with some packages (av/PyAV)
  const candidates = [
    'python3.12',
    'python3.11',
    'python3.10',
    '/opt/homebrew/bin/python3.12',
    '/opt/homebrew/bin/python3.11',
    '/usr/local/bin/python3.12',
    '/usr/local/bin/python3.11',
  ];

  for (const cmd of candidates) {
    if (await commandExists(cmd)) {
      return cmd;
    }
  }

  // Fall back to default python3
  if (await commandExists('python3')) {
    return 'python3';
  }

  return null;
}

async function createVenv(): Promise<boolean> {
  console.log('  Creating Python virtual environment...');

  const pythonCmd = await findCompatiblePython();
  if (!pythonCmd) {
    console.error('  Python not found. Please install Python 3.10-3.12');
    return false;
  }

  // Check Python version
  const versionProc = Bun.spawn({
    cmd: [pythonCmd, '--version'],
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const version = await new Response(versionProc.stdout as ReadableStream<Uint8Array>).text();
  console.log(`  Using ${version.trim()}`);

  const proc = Bun.spawn({
    cmd: [pythonCmd, '-m', 'venv', VENV_PATH],
    stdout: 'pipe',
    stderr: 'pipe',
  });

  const exitCode = await proc.exited;
  return exitCode === 0;
}

async function installBrewDependencies(): Promise<boolean> {
  // Check if brew exists
  if (!(await commandExists('brew'))) {
    return false;
  }

  console.log('  Installing system dependencies via Homebrew...');

  // Install Python 3.12 if not available, plus other deps
  const proc = Bun.spawn({
    cmd: ['brew', 'install', 'python@3.12', 'pkg-config', 'ffmpeg'],
    stdout: 'pipe',
    stderr: 'pipe',
  });

  const exitCode = await proc.exited;
  return exitCode === 0;
}

async function installDependencies(): Promise<boolean> {
  console.log('  Installing faster-whisper (this may take a minute)...');

  // First upgrade pip
  const pipUpgrade = Bun.spawn({
    cmd: [VENV_PYTHON, '-m', 'pip', 'install', '-q', '--upgrade', 'pip'],
    stdout: 'pipe',
    stderr: 'pipe',
  });
  await pipUpgrade.exited;

  // Install faster-whisper with pre-built binaries where possible
  let proc = Bun.spawn({
    cmd: [
      VENV_PYTHON, '-m', 'pip', 'install', '-q',
      '--prefer-binary',
      'faster-whisper'
    ],
    stdout: 'pipe',
    stderr: 'pipe',
  });

  let exitCode = await proc.exited;
  if (exitCode !== 0) {
    const stderr = await new Response(proc.stderr as ReadableStream<Uint8Array>).text();

    // Check if it's a system dependency issue
    if (stderr.includes('pkg-config') || stderr.includes('PyAV')) {
      console.log('  Missing system dependencies, attempting to install...');

      const brewInstalled = await installBrewDependencies();
      if (!brewInstalled) {
        console.error('\n  Missing system dependency: pkg-config');
        console.error('  Install it with: brew install pkg-config ffmpeg');
        console.error('  Then run this command again.\n');
        return false;
      }

      // Retry pip install
      console.log('  Retrying faster-whisper installation...');
      proc = Bun.spawn({
        cmd: [
          VENV_PYTHON, '-m', 'pip', 'install', '-q',
          '--prefer-binary',
          'faster-whisper'
        ],
        stdout: 'pipe',
        stderr: 'pipe',
      });

      exitCode = await proc.exited;
      if (exitCode !== 0) {
        const retryStderr = await new Response(proc.stderr as ReadableStream<Uint8Array>).text();
        console.error('  Failed to install dependencies:', retryStderr);
        return false;
      }
    } else {
      console.error('  Failed to install dependencies:', stderr);
      return false;
    }
  }

  return true;
}

export async function ensurePythonEnvironment(
  verbose: boolean = false
): Promise<PythonEnvironment> {
  // Check if venv exists and has faster_whisper
  const venvExists = await Bun.file(VENV_PYTHON).exists();

  if (venvExists) {
    const hasModule = await checkModule(VENV_PYTHON, 'faster_whisper');
    if (hasModule) {
      if (verbose) console.log('  Using existing Python environment');
      return { pythonPath: VENV_PYTHON, isVenv: true };
    }
  }

  // Check system Python
  const systemPython = await findCompatiblePython();
  if (systemPython) {
    const systemHasModule = await checkModule(systemPython, 'faster_whisper');
    if (systemHasModule) {
      if (verbose) console.log('  Using system Python with faster-whisper');
      return { pythonPath: systemPython, isVenv: false };
    }
  }

  // Need to set up venv
  console.log('\n  First-time setup: configuring Python environment...');

  // First ensure we have a compatible Python (3.10-3.12)
  let compatiblePython = await findCompatiblePython();
  if (!compatiblePython || compatiblePython === 'python3') {
    // Check if default python is too new (3.13+)
    const versionProc = Bun.spawn({
      cmd: ['python3', '--version'],
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const versionStr = await new Response(versionProc.stdout as ReadableStream<Uint8Array>).text();
    const versionMatch = versionStr.match(/Python 3\.(\d+)/);
    const minorVersion = versionMatch?.[1] ? parseInt(versionMatch[1], 10) : 0;

    if (minorVersion >= 13) {
      console.log('  Python 3.13+ detected - need Python 3.10-3.12 for compatibility');
      console.log('  Installing Python 3.12 via Homebrew...');
      await installBrewDependencies();
      compatiblePython = await findCompatiblePython();
    }
  }

  // Remove old venv if it exists (might have wrong Python version)
  if (venvExists) {
    console.log('  Removing old virtual environment...');
    const rmProc = Bun.spawn({
      cmd: ['rm', '-rf', VENV_PATH],
      stdout: 'pipe',
      stderr: 'pipe',
    });
    await rmProc.exited;
  }

  const created = await createVenv();
  if (!created) {
    throw new Error('Failed to create Python virtual environment. Please install Python 3.10-3.12.');
  }

  const installed = await installDependencies();
  if (!installed) {
    throw new Error('Failed to install faster-whisper');
  }

  console.log('  Setup complete!\n');

  return { pythonPath: VENV_PYTHON, isVenv: true };
}
