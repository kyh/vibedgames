import type { Block } from "#/lib/doc.ts";

/** What Vibedgames does for an agent, in points: the one wording for every page that explains it. */
export const platformPoints = {
  items: [
    {
      icon: "craft",
      text: "Skills teach it the terms and the craft, so it knows what to aim for.",
      title: "Your agent works like a studio",
    },
    {
      icon: "make",
      text: "Art, audio and 3D models, and then it plays the game to see what is wrong.",
      title: "It makes more than code",
    },
    {
      icon: "examples",
      text: "[References](/references) give it effects and models to build on, and games to study.",
      title: "It starts from finished examples",
    },
    {
      icon: "setup",
      text: "No engine to learn, no server to rent, no art pipeline to build.",
      title: "You have nothing to assemble",
    },
  ],
  kind: "points",
} satisfies Block;
