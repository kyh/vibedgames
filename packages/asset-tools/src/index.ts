/**
 * `@repo/asset-tools` — the image and sprite-sheet logic behind `vg asset`.
 *
 * The CLI bundles it, so the skills that use it ship only Markdown: a plugin
 * directory refuses scripts from an unverified publisher.
 *
 * Everything here is pure Node: the only runtime import in the whole package
 * is `node:zlib`, which powers the PNG codec.
 */

export {
  type Args,
  fail,
  failUsage,
  getAll,
  getFlag,
  getInt,
  getNumber,
  getString,
  main,
  parseArgs,
} from "./args.ts";

export { parseColor, toHex } from "./image/color.ts";

export { diffImages, type DiffResult } from "./image/diff.ts";

export { drawDigits, drawLine, fillRect, strokeRect } from "./image/draw.ts";

export { encodeGif, type GifFrame } from "./image/gif.ts";

export { decodePng, type DecodedPng, encodePng, readPngSize } from "./image/png.ts";

export {
  Bitmap,
  readImageSize,
  type Rect,
  type ResampleMode,
  type RGB,
  type RGBA,
} from "./image/raster.ts";

export {
  ASEPRITE_COMMON_TYPOS,
  ASEPRITE_EXTENSIONS,
  type AsepriteCel,
  type AsepriteFrame,
  type AsepriteInspection,
  type AsepriteLayer,
  AsepriteParseError,
  type AsepriteTag,
  type Bounds,
  inferBoundsFromPixels,
  inspectAseprite,
  type InspectOptions,
  type PropertyValue,
  type UserData,
} from "./asset/aseprite.ts";

export {
  isFiniteJsonNumber,
  isJsonObject,
  isJsonString,
  type JsonObject,
  type JsonValue,
  parseJsonText,
} from "./asset/json.ts";

export { LuaParseError, type LuaValue, parseLua } from "./asset/lua.ts";

export {
  createTilemapEditor,
  DEFAULT_MAP_HEIGHT,
  DEFAULT_MAP_WIDTH,
  type EditorHandle,
  type EditorOptions,
  isInside,
} from "./asset/tilemap-server.ts";

export {
  autoDetectManifest,
  checkManifest,
  exportManifest,
  extractManifestPaths,
  type ManifestCheck,
  MANIFEST_CANDIDATES,
} from "./asset/manifest.ts";

export {
  defaultRoot,
  parseFrame,
  prettyPath,
  resolveTargets,
  type Size,
  toPythonJson,
  walkFiles,
  writeJsonFile,
  writeTextFile,
} from "./asset/paths.ts";

export {
  analyzeBaseline,
  type BaselineReport,
  type FrameBaseline,
  probeSheet,
  type ProbeResult,
} from "./asset/sheet.ts";

export { collectSizes, type SizeRow, sizesToCsv } from "./asset/sizes.ts";

export {
  cropBox,
  exportMapRender,
  exportTilesetGrid,
  type FillRect,
  loadManifestJson,
  makeSelftestMap,
  MANIFEST_JSON_CANDIDATES,
  MAP_MAX,
  MAP_MIN,
  newMap,
  nonEmptyTileIds,
  normalizeMapData,
  parseTilemap,
  sanitizeTilesets,
  tileCount,
  tileIdFromColRow,
  type TilemapDoc,
  tilemapPayload,
  type TilesetMeta,
  tilesetMetaFromManifest,
} from "./asset/tilemap.ts";

export { globFrames } from "./sprite/frames.ts";

export {
  cleanChroma,
  despillChroma,
  HIGH_FRINGE_REMOVAL_RATIO,
  keyMatte,
  removeChromaFringe,
} from "./sprite/chroma.ts";

export { normalizeCanvas } from "./sprite/normalize.ts";

export {
  ACTIONS,
  actionFacts,
  canonicalProfiles,
  coerceFrameCount,
  formatPythonValue,
  PROFILES,
  resolveProfile,
} from "./sprite/presets.ts";

export { recoverFrames } from "./sprite/recover.ts";

export { buildSequenceGif } from "./sprite/sequence-gif.ts";

export { runQc } from "./sprite/qc.ts";

export { DEFAULT_SNAP_CONFIG, snapImage, snapSheet, snapWarning } from "./sprite/pixel-snap.ts";

export {
  auditSizeContract,
  deriveSizeContract,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  loadSizeContract,
  promptGuidanceForContract,
} from "./sprite/size-contract.ts";

export {
  canPaintLegs,
  getDirection,
  renderAnchorPrompt,
  renderPoseBoardPrompt,
  renderRepairPrompt,
  resolvePoseBoardPreset,
  totalCells,
  withStyle,
} from "./sprite/prompt.ts";

export { packSpritesheet } from "./sprite/pack.ts";

export {
  dropUserDataAssignment,
  HEADER,
  MARKER,
  normalizeFactory,
} from "./skill/normalize-factory.ts";

export { roundHalfToEven } from "./pymath.ts";

export { processSheet } from "./sprite/process-sheet.ts";
