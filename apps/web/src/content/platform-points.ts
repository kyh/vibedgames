import type { Block } from "#/lib/doc.ts";

/** What Vibedgames does for an agent, in points: the one wording for every page that explains it. */
export const platformPoints = {
  items: [
    {
      text: "Skills teach it the terms and the craft, so it knows what to aim for.",
      title: "Your agent works like a studio",
    },
    {
      text: "Art, audio and 3D models, and then it plays the game to see what is wrong.",
      title: "It makes more than code",
    },
    {
      text: "[References](/references) give it effects and models to build on, and games to study.",
      title: "It starts from finished examples",
    },
    {
      text: "No engine to learn, no server to rent, no art pipeline to build.",
      title: "You have nothing to assemble",
    },
  ],
  kind: "points",
} satisfies Block;
