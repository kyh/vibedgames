/**
 * The games the site features, in its order: the home page, /discover and
 * `games.browse` (`vg games browse`, the `games_browse` tool) all read this one
 * list, so a game added here shows up everywhere at once.
 */

export const GAME_TAGS = ["3d", "camera", "multiplayer"] as const;

export type GameTag = (typeof GAME_TAGS)[number];

/** What kind of game it is; every game has exactly one, where tags say how it plays. */
export const GAME_CATEGORIES = ["action", "arcade", "driving", "rpg", "shooter"] as const;

export type GameCategory = (typeof GAME_CATEGORIES)[number];

export interface FeaturedGame {
  /** Colour of its cartridge's translucent shell and lights, picked from the cover. */
  accent: string;
  category: GameCategory;
  /** Site-relative silent gameplay loop, 16:9 like the label it plays on. */
  clip?: string;
  name: string;
  slug: string;
  description: string;
  tags: readonly GameTag[];
  /** Site-relative cover image, e.g. `/covers/pong.webp`. */
  preview: string;
  previewPortrait?: string;
  colorScheme: "light" | "dark";
}

/** Where the site lives, for the absolute cover and gallery URLs `games.browse` returns. */
export const SITE_URL = "https://www.vibedgames.com";

export const gameUrl = (slug: string) => `https://${slug}.vibedgames.com`;

export const featuredGames: FeaturedGame[] = [
  {
    accent: "#3ba7ff",
    category: "shooter",
    clip: "/clips/starfall.mp4",
    colorScheme: "dark",
    description:
      "A top-down arena shooter for 32 players: drop in, level up and fight for the top of the board.",
    name: "Starfall",
    preview: "/covers/starfall.webp",
    previewPortrait: "/covers/starfall-portrait.webp",
    slug: "starfall",
    tags: ["multiplayer"],
  },
  {
    accent: "#ff3d6e",
    category: "driving",
    clip: "/clips/turbo-tackle.mp4",
    colorScheme: "dark",
    description:
      "Play 3D car soccer in a pixel stadium. Boost, powerslide and score aerial goals against the CPU or a friend in local split screen.",
    name: "Turbo Tackle",
    preview: "/covers/turbo-tackle.webp",
    previewPortrait: "/covers/turbo-tackle-portrait.webp",
    slug: "turbo-tackle",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#4a68ff",
    category: "shooter",
    clip: "/clips/paper-rush.mp4",
    colorScheme: "light",
    description:
      "Choose one of ten origami heroes and race across the rooftops in a 3v3 first-person capture the flag match with bots.",
    name: "Paper Rush",
    preview: "/covers/paper-rush.webp",
    previewPortrait: "/covers/paper-rush-portrait.webp",
    slug: "paper-rush",
    tags: ["3d"],
  },
  {
    accent: "#f2c14a",
    category: "action",
    clip: "/clips/showdown.mp4",
    colorScheme: "light",
    description:
      "A 3D battle royale brawler: pick one of nine medieval champions and be the last one standing as the poison gas closes in.",
    name: "Showdown",
    preview: "/covers/showdown.webp",
    previewPortrait: "/covers/showdown-portrait.webp",
    slug: "showdown",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#ff5a4d",
    category: "driving",
    clip: "/clips/bonk-derby.mp4",
    colorScheme: "light",
    description:
      "A toy-car battle on a table with no walls: pick one of six cars, grab a power cube and knock the other seven off the edge.",
    name: "Bonk Derby",
    preview: "/covers/bonk-derby.webp",
    previewPortrait: "/covers/bonk-derby-portrait.webp",
    slug: "bonk-derby",
    tags: ["multiplayer"],
  },
  {
    accent: "#ffd02e",
    category: "action",
    clip: "/clips/kapow.mp4",
    colorScheme: "light",
    description: "A comic-book bomb battle royale: 64 kids, one board, and the pink closing in.",
    name: "Kapow!",
    preview: "/covers/kapow.webp",
    previewPortrait: "/covers/kapow-portrait.webp",
    slug: "kapow",
    tags: ["multiplayer"],
  },
  {
    accent: "#6fd64f",
    category: "action",
    clip: "/clips/flockfort.mp4",
    colorScheme: "light",
    description:
      "Six sheep, three wolves, one meadow: build a fort with gaps only sheep fit through, dodge the pack and free your caught friends.",
    name: "Flockfort",
    preview: "/covers/flockfort.webp",
    previewPortrait: "/covers/flockfort-portrait.webp",
    slug: "flockfort",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#ff8a5c",
    category: "shooter",
    clip: "/clips/skyreavers.mp4",
    colorScheme: "dark",
    description:
      "A co-op air raid for up to four pilots: break the escort, spike the flak guns and gut a sky dreadnought.",
    name: "Skyreavers",
    preview: "/covers/skyreavers.webp",
    previewPortrait: "/covers/skyreavers-portrait.webp",
    slug: "skyreavers",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#e0903c",
    category: "shooter",
    clip: "/clips/strikeforce.mp4",
    colorScheme: "dark",
    description:
      "Vault barricades and cross rooftops in a rain-soaked city at dusk. Play online deathmatch with bots or take on a solo mission.",
    name: "Strikeforce",
    preview: "/covers/strikeforce.webp",
    previewPortrait: "/covers/strikeforce-portrait.webp",
    slug: "strikeforce",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#a68bff",
    category: "arcade",
    clip: "/clips/flappy-dragons.mp4",
    colorScheme: "light",
    description:
      "Flap a dragon through the gaps by flapping your arms at the webcam, with other players as ghost dragons.",
    name: "Flappy Dragons",
    preview: "/covers/flappy-dragons.webp",
    previewPortrait: "/covers/flappy-dragons-portrait.webp",
    slug: "flappy-dragons",
    tags: ["camera", "multiplayer"],
  },
  {
    accent: "#ff9fb0",
    category: "arcade",
    clip: "/clips/pacman.mp4",
    colorScheme: "dark",
    description:
      "A 3D maze chase in a plush clinic: open your mouth to chomp and turn your head to steer.",
    name: "Pacman",
    preview: "/covers/pacman.webp",
    previewPortrait: "/covers/pacman-portrait.webp",
    slug: "pacman",
    tags: ["3d", "camera", "multiplayer"],
  },
  {
    accent: "#a9c7a6",
    category: "arcade",
    clip: "/clips/pong.mp4",
    colorScheme: "light",
    description:
      "Pong in dithered 3D, steered by your hand in front of the webcam, online one on one.",
    name: "Pong",
    preview: "/covers/pong.webp",
    previewPortrait: "/covers/pong-portrait.webp",
    slug: "pong",
    tags: ["3d", "camera", "multiplayer"],
  },
  {
    accent: "#5cc8ff",
    category: "driving",
    clip: "/clips/crazy-waymo.mp4",
    colorScheme: "light",
    description:
      "Drive a Waymo around a real San Francisco picking up fares, with day and night on the city's own clock.",
    name: "Crazy Waymo",
    preview: "/covers/crazy-waymo.webp",
    previewPortrait: "/covers/crazy-waymo-portrait.webp",
    slug: "crazy-waymo",
    tags: ["3d"],
  },
  {
    accent: "#4fd6cf",
    category: "action",
    clip: "/clips/moba.mp4",
    colorScheme: "light",
    description:
      "A keyboard-first action MOBA on a two-lane map: six heroes, creep waves, towers and jungle camps.",
    name: "Ancients of Eldermoor",
    preview: "/covers/moba.webp",
    previewPortrait: "/covers/moba-portrait.webp",
    slug: "moba",
    tags: [],
  },
  {
    accent: "#7ccf4b",
    category: "rpg",
    clip: "/clips/battle-arena.mp4",
    colorScheme: "dark",
    description:
      "A 3D online action RPG: pick a champion and fight five rivals for the throne in a forest of rivers, bridges and hills.",
    name: "Battle Arena",
    preview: "/covers/battle-arena.webp",
    previewPortrait: "/covers/battle-arena-portrait.webp",
    slug: "battle-arena",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#3fe0b5",
    category: "rpg",
    clip: "/clips/lunerfall.mp4",
    colorScheme: "dark",
    description:
      "A pixel-art platform survival game: hold out each night until the moon sets, solo or in co-op, or duel first to three.",
    name: "Lunerfall",
    preview: "/covers/lunerfall.webp",
    previewPortrait: "/covers/lunerfall-portrait.webp",
    slug: "lunerfall",
    tags: ["multiplayer"],
  },
  {
    accent: "#a6d84f",
    category: "rpg",
    clip: "/clips/farm.mp4",
    colorScheme: "light",
    description:
      "A farming RPG: grow crops, fish, fight in the mines, raise animals and befriend the town through the seasons.",
    name: "Farm",
    preview: "/covers/farm.webp",
    previewPortrait: "/covers/farm-portrait.webp",
    slug: "farm",
    tags: [],
  },
];

export interface GameFilter {
  category?: GameCategory;
  query?: string;
  tag?: GameTag;
}

/** The featured games in a category, with a tag, and matching every word of `query`. */
export const filterGames = ({ category, query = "", tag }: GameFilter) => {
  const words = query.toLowerCase().split(/\s+/u).filter(Boolean);

  return featuredGames.filter((game) => {
    const text = [game.name, game.description, game.category, ...game.tags].join(" ").toLowerCase();

    return (
      (category === undefined || game.category === category) &&
      (tag === undefined || game.tags.includes(tag)) &&
      words.every((word) => text.includes(word))
    );
  });
};
