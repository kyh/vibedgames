import { imageInput } from "@repo/contract/generate/media-schema";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

/** `generate_game_art`'s input: a design asset of one type, never an edit of someone's image. */
export const gameArtInput = z.object({
  asset_type: z
    .enum(["sprite", "tileset", "texture", "icon", "ui", "logo"])
    .describe(
      "`sprite` a character, creature or prop on a transparent background; `tileset` tiles on a grid; `texture` a seamless surface; `icon` a UI icon; `ui` a button, panel, frame or meter; `logo` a game logo or wordmark",
    ),
  image_size: imageInput.shape.image_size,
  num_images: imageInput.shape.num_images,
  prompt: z
    .string()
    .min(1)
    .max(2000)
    .describe(
      "The asset and its art style, up to 2,000 characters, e.g. `pixel-art knight, side view, 32x32, limited palette`",
    ),
  quality: imageInput.shape.quality,
  wait_seconds: imageInput.shape.wait_seconds,
});

type GameArtInput = z.infer<typeof gameArtInput>;

type AssetType = GameArtInput["asset_type"];

const ASSETS = {
  icon: {
    background: "transparent",
    brief: "a game UI icon: one flat symbol, bold outline, readable at 32 pixels",
  },
  logo: {
    background: "transparent",
    brief: "a video game logo or title wordmark, graphic and stylized",
  },
  sprite: {
    background: "transparent",
    brief:
      "a 2D game sprite of one character, creature or prop, centred, whole, with a clean silhouette",
  },
  texture: {
    background: "opaque",
    brief: "a seamless, tileable surface texture for a game material, seen flat-on",
  },
  tileset: {
    background: "opaque",
    brief: "a 2D game tileset: matching tiles laid out on a regular grid",
  },
  ui: {
    background: "transparent",
    brief: "a game UI element such as a button, panel, frame or meter, flat-on",
  },
} as const satisfies Record<AssetType, { background: "opaque" | "transparent"; brief: string }>;

const NOT_DESIGN_ART =
  /\b(?:photo(?:graph)?s?|photo-?real(?:istic|ism)?|hyper-?real(?:istic|ism)?|lifelike|selfies?|headshots?|celebrit(?:y|ies)|real (?:person|people|man|woman|human)|likeness(?:es)?|deep-?fakes?|nud(?:e|ity)|naked)\b/iu;

const GUARDRAIL =
  "Stylized design asset for a video game, not a photograph; no real people and no recognizable likeness of anyone.";

/**
 * The `generate.image` input for a game-art request: the prompt framed as the
 * asset type's design brief, with its background. Refuses a prompt that asks
 * for a photograph or a real person, which is not design art.
 */
export const gameArtImage = (input: GameArtInput) => {
  if (NOT_DESIGN_ART.test(input.prompt)) {
    throw new ORPCError("BAD_REQUEST", {
      message:
        "generate_game_art draws stylized game design assets; it does not make photographs, photorealistic people or anyone's likeness. Describe the sprite, tile, texture, icon, UI element or logo instead.",
    });
  }

  const asset = ASSETS[input.asset_type];

  return imageInput.parse({
    background: asset.background,
    image_size: input.image_size,
    num_images: input.num_images,
    prompt: `${asset.brief}. ${input.prompt}. ${GUARDRAIL}`,
    quality: input.quality,
    wait_seconds: input.wait_seconds,
  });
};
