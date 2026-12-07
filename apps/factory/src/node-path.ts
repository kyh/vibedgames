// oxlint-disable-next-line unicorn/import-style, unicorn/prefer-export-from -- scriptc compiles no default import, the one style import-style allows for node:path, and TypeScript refuses `export * as` from its `export =`
import * as nodePath from "node:path";

/** `node:path`, for every module of the factory's native build. */
export const path = nodePath;
