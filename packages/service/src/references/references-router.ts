import type { ListedReference } from "@repo/contract/references/references-schema";
import { referenceClip } from "@repo/db/drizzle-schema";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

import type { ORPCContext } from "../orpc.ts";
import { os, rejectApiKey, requireAdmin, requireSession } from "../orpc.ts";
import type { EffectSource } from "./effect-source.ts";
import {
  advanceClip,
  clipDetail,
  findClip,
  managed,
  removeClip,
  siteUrl,
  updateClip,
} from "./reference-clips.ts";
import { searchReferences } from "./reference-search.ts";

const authed = os.references.use(requireSession);
const contributor = authed.use(requireAdmin);
const admin = authed.use(rejectApiKey).use(requireAdmin);

const COPY_EFFECT =
  "Copy the files into the game and import from there. Look at the sheet first, then set the colour, size and timing to the game's own look rather than shipping the defaults. Warm it during loading, and check it in the game at the real camera distance.";

const STUDY_CLIP =
  "Look at the moment sheet and read the timing off its labels. Take the timing, spacing and weight; do not copy the game's art, characters or names. Then compare your own frames with it at the same millisecond steps.";

const listEffect: (context: ORPCContext, effect: EffectSource) => ListedReference = (
  context,
  effect,
) => ({
  engine: effect.engine,
  game: null,
  id: effect.id,
  image_url: siteUrl(context, effect.imagePath),
  summary: effect.summary,
  tags: effect.tags,
  title: effect.title,
  type: "effect",
  video_url: siteUrl(context, effect.videoPath),
});

const publishedClips = async (context: ORPCContext) => {
  const rows = await context.db.query.referenceClip.findMany({
    orderBy: { publishedAt: "desc" },
    where: { publishedAt: { isNotNull: true } },
  });

  return rows.flatMap((row) => {
    const clip = clipDetail(context, row);

    return clip === null
      ? []
      : [
          {
            engine: null,
            game: clip.game,
            id: clip.id,
            image_url: clip.image_url,
            summary: clip.summary,
            tags: clip.tags,
            title: clip.title,
            type: "clip",
            video_url: clip.video_url,
          } satisfies ListedReference,
        ];
  });
};

const searchGuidance = (found: number, input: { query: string }) =>
  found === 0
    ? `Nothing matches${input.query === "" ? "" : ` "${input.query}"`}. Try one plainer word or a tag from \`tags\`; if the library has none, build it yourself from the vfx or game-feel skill.`
    : "Open the closest ones with references get before building. A clip shows what good looks like; an effect is code to start from. Set `engine` to `three` or `phaser` to leave out effects your game cannot use.";

const newClipId = () => `clip-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;

export const referencesRouter = {
  add: contributor.add.handler(async ({ context, input }) => {
    if (!context.mediaJobs) {
      throw new ORPCError("PRECONDITION_FAILED", {
        message: "This deployment cannot cut clips. Add them on www.vibedgames.com.",
      });
    }

    const id = newClipId();

    await context.db.insert(referenceClip).values({
      createdBy: context.session.user.id,
      effects: input.effects,
      game: input.game,
      id,
      momentSeconds: input.moment_seconds,
      sourceUrl: input.video_url,
      state: "processing",
      summary: input.summary,
      tags: input.tags,
      take: input.take,
      title: input.title,
    });

    try {
      return managed(context, await advanceClip(context, id, 0));
    } catch (error) {
      await context.db.delete(referenceClip).where(eq(referenceClip.id, id));
      throw error;
    }
  }),

  delete: admin.delete.handler(async ({ context, input }) => {
    await removeClip(context, input.id);

    return { success: true as const };
  }),

  get: os.references.get.handler(async ({ context, input }) => {
    const effect = context.effects.find(({ id }) => id === input.id);

    if (effect) {
      const { imagePath, videoPath, ...rest } = effect;

      return {
        ...rest,
        files: [...rest.files],
        guidance: COPY_EFFECT,
        image_url: siteUrl(context, imagePath),
        type: "effect" as const,
        video_url: siteUrl(context, videoPath),
      };
    }

    const row = await context.db.query.referenceClip.findFirst({
      where: { id: input.id, publishedAt: { isNotNull: true } },
    });

    const clip = row === undefined ? null : clipDetail(context, row);

    if (clip === null) {
      throw new ORPCError("NOT_FOUND", {
        message: `No reference "${input.id}". References search lists the ids.`,
      });
    }

    return { ...clip, guidance: STUDY_CLIP };
  }),

  list: admin.list.handler(async ({ context }) => {
    const rows = await context.db.query.referenceClip.findMany({ orderBy: { createdAt: "desc" } });

    return { clips: rows.map((row) => managed(context, row)) };
  }),

  process: contributor.process.handler(async ({ context, input }) =>
    managed(context, await advanceClip(context, input.id, input.wait_seconds)),
  ),

  recut: admin.recut.handler(async ({ context, input }) => {
    const row = await findClip(context, input.id);

    await updateClip(context, row.id, {
      createdBy: context.session.user.id,
      error: null,
      jobId: null,
      momentSeconds: input.moment_seconds,
      state: "processing",
      timings: [],
    });

    return managed(context, await advanceClip(context, row.id, 0));
  }),

  search: os.references.search.handler(async ({ context, input }) => {
    const all = [
      ...(await publishedClips(context)),
      ...context.effects.map((effect) => listEffect(context, effect)),
    ];

    const found = searchReferences(all, input);

    return {
      guidance: searchGuidance(found.length, input),
      references: found.slice(0, input.limit),
      tags: [...new Set(all.flatMap(({ tags }) => tags))].toSorted(),
      total: found.length,
    };
  }),

  update: admin.update.handler(async ({ context, input }) => {
    const { id, published, ...text } = input;
    const row = await findClip(context, id);

    if (published === true && (row.cut === null || (text.title ?? row.title) === "")) {
      throw new ORPCError("PRECONDITION_FAILED", {
        message: "A clip needs its frames and a title before it is published.",
      });
    }

    if (published === undefined) {
      return managed(context, await updateClip(context, id, text));
    }

    const publishedAt = published ? (row.publishedAt ?? new Date()) : null;

    return managed(context, await updateClip(context, id, { ...text, publishedAt }));
  }),
};
