import { Context, Effect, Layer, Duration } from "effect"
import { PythonTimeoutError, PythonScriptError } from "../errors"

// ============================================================================
// TYPES
// ============================================================================

export interface ProcessResult {
  readonly stdout: string
  readonly stderr: string
  readonly exitCode: number
}

export interface SpawnOptions {
  readonly cmd: readonly string[]
  readonly timeout: Duration.DurationInput
  readonly cwd?: string
  readonly env?: Record<string, string>
}

// ============================================================================
// SERVICE INTERFACE
// ============================================================================

export interface ProcessServiceInterface {
  /**
   * Spawn a process with automatic timeout handling.
   * Process is automatically killed if timeout is exceeded.
   */
  readonly spawn: (
    options: SpawnOptions
  ) => Effect.Effect<ProcessResult, PythonTimeoutError | PythonScriptError>

  /**
   * Spawn a process, allowing non-zero exit codes.
   * Useful when you want to handle stderr yourself.
   */
  readonly spawnUnchecked: (
    options: SpawnOptions
  ) => Effect.Effect<ProcessResult, PythonTimeoutError>

  /**
   * Spawn with fallback command if primary fails.
   */
  readonly spawnWithFallback: (
    primary: SpawnOptions,
    fallback: SpawnOptions
  ) => Effect.Effect<ProcessResult, PythonTimeoutError | PythonScriptError>
}

// ============================================================================
// SERVICE TAG
// ============================================================================

export class ProcessService extends Context.Tag("ProcessService")<
  ProcessService,
  ProcessServiceInterface
>() {}

// ============================================================================
// INTERNAL HELPERS
// ============================================================================

const runProcess = (
  options: SpawnOptions
): Effect.Effect<ProcessResult, PythonTimeoutError> =>
  Effect.gen(function* () {
    const timeoutMs = Duration.toMillis(Duration.decode(options.timeout))
    const cmdString = options.cmd.join(" ")

    const proc = Bun.spawn({
      cmd: options.cmd as string[],
      stdout: "pipe",
      stderr: "pipe",
      cwd: options.cwd,
      env: options.env ? { ...process.env, ...options.env } : undefined,
    })

    // Create timeout effect that kills process
    const timeoutEffect = Effect.gen(function* () {
      yield* Effect.sleep(Duration.millis(timeoutMs))
      proc.kill()
      return yield* Effect.fail(
        new PythonTimeoutError({ timeout: timeoutMs, command: cmdString })
      )
    })

    // Create process completion effect
    const processEffect = Effect.tryPromise({
      try: async () => {
        const stdoutStream = proc.stdout as ReadableStream<Uint8Array>
        const stderrStream = proc.stderr as ReadableStream<Uint8Array>

        const [stdout, stderr, exitCode] = await Promise.all([
          new Response(stdoutStream).text(),
          new Response(stderrStream).text(),
          proc.exited,
        ])

        return { stdout, stderr, exitCode }
      },
      catch: () =>
        new PythonTimeoutError({ timeout: timeoutMs, command: cmdString }),
    })

    // Race between process completion and timeout
    const result = yield* Effect.race(processEffect, timeoutEffect)

    return result
  })

// ============================================================================
// LIVE IMPLEMENTATION
// ============================================================================

export const ProcessServiceLive = Layer.succeed(ProcessService, {
  spawn: (options) =>
    Effect.gen(function* () {
      const result = yield* runProcess(options)

      if (result.exitCode !== 0) {
        return yield* Effect.fail(
          new PythonScriptError({
            exitCode: result.exitCode,
            stderr: result.stderr,
          })
        )
      }

      return result
    }),

  spawnUnchecked: runProcess,

  spawnWithFallback: (primary, fallback) =>
    Effect.gen(function* () {
      const primaryResult = yield* Effect.either(runProcess(primary))

      if (primaryResult._tag === "Left") {
        // Primary failed, try fallback
        return yield* runProcess(fallback).pipe(
          Effect.flatMap((result) =>
            result.exitCode !== 0
              ? Effect.fail(
                  new PythonScriptError({
                    exitCode: result.exitCode,
                    stderr: result.stderr,
                  })
                )
              : Effect.succeed(result)
          )
        )
      }

      const result = primaryResult.right
      if (result.exitCode !== 0) {
        // Primary returned non-zero, try fallback
        return yield* runProcess(fallback).pipe(
          Effect.flatMap((fallbackResult) =>
            fallbackResult.exitCode !== 0
              ? Effect.fail(
                  new PythonScriptError({
                    exitCode: fallbackResult.exitCode,
                    stderr: fallbackResult.stderr,
                  })
                )
              : Effect.succeed(fallbackResult)
          )
        )
      }

      return result
    }),
})
