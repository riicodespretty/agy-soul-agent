import { randomUUID } from "node:crypto";

import { Effect } from "effect";
import type { FileSystem } from "effect/FileSystem";
import { Path } from "effect/Path";
import type { PlatformError } from "effect/PlatformError";

import { FileSystemError } from "../errors";

/** Turns a platform error into the failure to `action` the file at `path`. */
export const fileFailure =
  (action: "read" | "remove" | "write", path: string) =>
  (cause: PlatformError) =>
    new FileSystemError({
      message: `Failed to ${action} ${path}: ${cause.reason._tag}`,
      path,
      cause,
    });

/**
 * Write `text` to `file`, and make its folder first.
 * A reader sees the old file or the new one. A link at `file` is replaced, not followed.
 */
export const writeFileAtomic = (fs: FileSystem, file: string, text: string) =>
  Effect.gen(function* replaceFile() {
    const path = yield* Path;
    const folder = path.dirname(file);

    const temporary = path.join(
      folder,
      `.${path.basename(file)}.${randomUUID()}.tmp`
    );

    yield* fs.makeDirectory(folder, { recursive: true });
    yield* fs.writeFileString(temporary, text).pipe(
      Effect.andThen(() => fs.rename(temporary, file)),
      Effect.uninterruptible,
      Effect.onError(() => Effect.ignore(fs.remove(temporary)))
    );
  }).pipe(Effect.mapError(fileFailure("write", file)));

/** Remove `file`, or do nothing without one. A link is removed and its target stays. */
export const removeFile = (fs: FileSystem, file: string) =>
  fs
    .remove(file, { force: true })
    .pipe(Effect.mapError(fileFailure("remove", file)));
