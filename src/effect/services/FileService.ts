import { Context, Effect, Layer } from "effect"
import { mkdir } from "fs/promises"
import { FileNotFoundError, FileWriteError } from "../errors"

// ============================================================================
// SERVICE INTERFACE
// ============================================================================

export interface FileServiceInterface {
  readonly exists: (path: string) => Effect.Effect<boolean>
  readonly read: (path: string) => Effect.Effect<string, FileNotFoundError>
  readonly readJson: <T>(path: string) => Effect.Effect<T, FileNotFoundError>
  readonly write: (path: string, content: string) => Effect.Effect<void, FileWriteError>
  readonly writeJson: (path: string, data: unknown) => Effect.Effect<void, FileWriteError>
  readonly mkdir: (path: string) => Effect.Effect<void, FileWriteError>
}

// ============================================================================
// SERVICE TAG
// ============================================================================

export class FileService extends Context.Tag("FileService")<
  FileService,
  FileServiceInterface
>() {}

// ============================================================================
// LIVE IMPLEMENTATION
// ============================================================================

export const FileServiceLive = Layer.succeed(FileService, {
  exists: (path) =>
    Effect.promise(() => Bun.file(path).exists()),

  read: (path) =>
    Effect.gen(function* () {
      const file = Bun.file(path)
      const exists = yield* Effect.promise(() => file.exists())
      if (!exists) {
        return yield* Effect.fail(new FileNotFoundError({ path }))
      }
      return yield* Effect.promise(() => file.text())
    }),

  readJson: <T>(path: string) =>
    Effect.gen(function* () {
      const file = Bun.file(path)
      const exists = yield* Effect.promise(() => file.exists())
      if (!exists) {
        return yield* Effect.fail(new FileNotFoundError({ path }))
      }
      return yield* Effect.promise(() => file.json() as Promise<T>)
    }),

  write: (path, content) =>
    Effect.tryPromise({
      try: () => Bun.write(path, content).then(() => void 0),
      catch: (e) => new FileWriteError({ path, cause: String(e) }),
    }),

  writeJson: (path, data) =>
    Effect.tryPromise({
      try: () => Bun.write(path, JSON.stringify(data, null, 2)).then(() => void 0),
      catch: (e) => new FileWriteError({ path, cause: String(e) }),
    }),

  mkdir: (path) =>
    Effect.tryPromise({
      try: () => mkdir(path, { recursive: true }).then(() => void 0),
      catch: (e) => new FileWriteError({ path, cause: String(e) }),
    }),
})
