/**
 * Days we keep what passes through: an upload or a hosted job's output after it is stored (the
 * `files/` rule in `apps/web/infra/r2/vibedgames-games.lifecycle.json`), and a finished cloud
 * Blender scene after it was last used (`apps/media/src/scenes.ts`).
 */
export const KEEP_DAYS = 14;

/** How many of a Blender scene's revisions are kept, the newest included. */
export const KEEP_REVISIONS = 3;
