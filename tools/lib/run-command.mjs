import { spawn } from 'node:child_process';

// Runs a shell command in its own process group on POSIX so a timeout can
// terminate the whole tree (shell plus children), and resolves even if a
// descendant keeps inherited pipes open.
export function runShellCommand({
  command,
  cwd,
  env,
  timeoutMs = 120000,
  killGraceMs = 2000,
  fallbackMs = 3000,
}) {
  return new Promise((resolve) => {
    const started = Date.now();
    const useProcessGroup = process.platform !== 'win32';
    const child = spawn(command, {
      cwd,
      env,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: useProcessGroup,
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let done = false;
    let timer = null;
    let killTimer = null;
    let fallbackTimer = null;

    const finish = (exitCode, signal = null, spawnError = null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(killTimer);
      clearTimeout(fallbackTimer);
      resolve({
        exitCode,
        signal,
        spawnError,
        stdout,
        stderr,
        timedOut,
        durationMs: Date.now() - started,
      });
    };

    const killTree = (signal) => {
      try {
        if (useProcessGroup && child.pid) {
          process.kill(-child.pid, signal);
        } else {
          child.kill(signal);
        }
      } catch {
        // Process may already be gone.
      }
    };

    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', (error) => {
      stderr += `\nspawn error: ${error.message}`;
      finish(null, null, error.message);
    });
    child.on('close', (code, signal) => finish(code, signal));

    timer = setTimeout(() => {
      timedOut = true;
      killTree('SIGTERM');
      killTimer = setTimeout(() => {
        killTree('SIGKILL');
        fallbackTimer = setTimeout(() => finish(null, 'SIGKILL'), fallbackMs);
      }, killGraceMs);
    }, timeoutMs);
  });
}
