/**
 * The games the site features, in its order: the home page, /discover and
 * `games.browse` (`vg games browse`, the `games_browse` tool) all read this one
 * list, so a game added here shows up everywhere at once.
 */

export const GAME_TAGS = ["3d", "multiplayer"] as const;

export type GameTag = (typeof GAME_TAGS)[number];

/** What someone goes looking for, in the order the site lists them. A game is in every one that fits. */
export const GAME_CATEGORIES = [
  "shooter",
  "battle",
  "driving",
  "sports",
  "co-op",
  "webcam",
] as const;

export type GameCategory = (typeof GAME_CATEGORIES)[number];

export interface FeaturedGame {
  /** Colour of its cartridge's translucent shell and lights, picked from the cover. */
  accent: string;
  /** The first is the one printed on its cartridge. */
  categories: readonly [GameCategory, ...GameCategory[]];
  /** Address of its cover video, which `node scripts/add-cover.ts` uploads and prints: a silent loop, 16:9 like the label. */
  clip?: string;
  name: string;
  slug: string;
  description: string;
  /** Other words people search for it by, that nothing else here says; never shown. */
  keywords: readonly string[];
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
    categories: ["shooter"],
    clip: "https://starfall.vibedgames.com/__vg/cover/d9672ea7a7ba6a10.mp4",
    colorScheme: "dark",
    description:
      "A top-down arena shooter for 32 players: drop in, level up and fight for the top of the board.",
    keywords: ["space", "asteroids", "mining", "pvp", "io"],
    name: "Starfall",
    preview: "/covers/starfall.webp",
    previewPortrait: "/covers/starfall-portrait.webp",
    slug: "starfall",
    tags: ["multiplayer"],
  },
  {
    accent: "#ff3d6e",
    categories: ["sports", "driving"],
    clip: "https://turbo-tackle.vibedgames.com/__vg/cover/005d319b29ddb04e.mp4",
    colorScheme: "dark",
    description:
      "Play 3D car soccer, basketball or beach volleyball. Boost, jump and powerslide against the CPU or a friend in local split screen.",
    keywords: ["football", "cars", "racing", "2 player", "two player"],
    name: "Turbo Tackle",
    preview: "/covers/turbo-tackle.webp",
    previewPortrait: "/covers/turbo-tackle-portrait.webp",
    slug: "turbo-tackle",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#ff742e",
    categories: ["battle"],
    colorScheme: "dark",
    description:
      "Pick one of eight fighters and knock rivals off floating arenas. Duel online or battle with up to four players on one screen.",
    keywords: ["rift", "platform fighter", "fighting", "brawler", "pvp", "1v1", "local"],
    name: "Skybreak",
    preview: "/covers/skybreak.webp",
    previewPortrait: "/covers/skybreak-portrait.webp",
    slug: "skybreak",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#2fd6d0",
    categories: ["battle"],
    clip: "https://riftveil.vibedgames.com/__vg/cover/9dc6f3f610508543.mp4",
    colorScheme: "dark",
    description:
      "An eight-player spell battle above a lava sea: pick one of six mages, equip two spells and be the last one standing as the arena shrinks.",
    keywords: ["magic", "wizard", "anime", "pvp", "battle royale", "fighting"],
    name: "Riftveil",
    preview: "/covers/riftveil.webp",
    previewPortrait: "/covers/riftveil-portrait.webp",
    slug: "riftveil",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#4a68ff",
    categories: ["shooter"],
    clip: "https://paper-rush.vibedgames.com/__vg/cover/3ba38a9a5a821301.mp4",
    colorScheme: "light",
    description:
      "Choose one of ten origami heroes and race across the rooftops in a 3v3 first-person capture the flag match with bots.",
    keywords: ["fps", "ctf", "guns", "anime"],
    name: "Paper Rush",
    preview: "/covers/paper-rush.webp",
    previewPortrait: "/covers/paper-rush-portrait.webp",
    slug: "paper-rush",
    tags: ["3d"],
  },
  {
    accent: "#f2c14a",
    categories: ["battle"],
    clip: "https://showdown.vibedgames.com/__vg/cover/9978fef24d110c02.mp4",
    colorScheme: "light",
    description:
      "A 3D battle royale brawler: pick one of nine medieval champions and be the last one standing as the poison gas closes in.",
    keywords: ["pvp", "fighting", "knights"],
    name: "Showdown",
    preview: "/covers/showdown.webp",
    previewPortrait: "/covers/showdown-portrait.webp",
    slug: "showdown",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#ff5a4d",
    categories: ["battle", "driving"],
    clip: "https://bonk-derby.vibedgames.com/__vg/cover/508f81c060698495.mp4",
    colorScheme: "light",
    description:
      "A toy-car battle on a table with no walls: pick one of six cars, grab a power cube and knock the other seven off the edge.",
    keywords: ["demolition", "racing", "fighting", "pvp"],
    name: "Bonk Derby",
    preview: "/covers/bonk-derby.webp",
    previewPortrait: "/covers/bonk-derby-portrait.webp",
    slug: "bonk-derby",
    tags: ["multiplayer"],
  },
  {
    accent: "#ffd02e",
    categories: ["battle"],
    clip: "https://kapow.vibedgames.com/__vg/cover/e60a671d3023e007.mp4",
    colorScheme: "light",
    description: "A comic-book bomb battle royale: 64 kids, one board, and the pink closing in.",
    keywords: ["bomberman", "pvp", "last one standing"],
    name: "Kapow!",
    preview: "/covers/kapow.webp",
    previewPortrait: "/covers/kapow-portrait.webp",
    slug: "kapow",
    tags: ["multiplayer"],
  },
  {
    accent: "#6fd64f",
    categories: ["co-op"],
    clip: "https://flockfort.vibedgames.com/__vg/cover/cc9ee38562a482e1.mp4",
    colorScheme: "light",
    description:
      "Six sheep, three wolves, one meadow: build a fort with gaps only sheep fit through, dodge the pack and free your caught friends.",
    keywords: ["coop", "hide and seek", "tag", "animals", "building"],
    name: "Flockfort",
    preview: "/covers/flockfort.webp",
    previewPortrait: "/covers/flockfort-portrait.webp",
    slug: "flockfort",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#ff8a5c",
    categories: ["shooter", "co-op"],
    clip: "https://skyreavers.vibedgames.com/__vg/cover/cc7c8b63cac7f222.mp4",
    colorScheme: "dark",
    description:
      "A co-op air raid for up to four pilots: break the escort, spike the flak guns and gut a sky dreadnought.",
    keywords: ["coop", "plane", "flying", "airplane", "boss"],
    name: "Skyreavers",
    preview: "/covers/skyreavers.webp",
    previewPortrait: "/covers/skyreavers-portrait.webp",
    slug: "skyreavers",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#e0903c",
    categories: ["shooter"],
    clip: "https://strikeforce.vibedgames.com/__vg/cover/7000ee4e26514d4e.mp4",
    colorScheme: "dark",
    description:
      "Vault barricades and cross rooftops in a rain-soaked city at dusk. Play online deathmatch with bots or take on a solo mission.",
    keywords: ["fps", "guns", "war", "pvp"],
    name: "Strikeforce",
    preview: "/covers/strikeforce.webp",
    previewPortrait: "/covers/strikeforce-portrait.webp",
    slug: "strikeforce",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#a68bff",
    categories: ["webcam"],
    clip: "https://flappy-dragons.vibedgames.com/__vg/cover/cdaf0d9fe1049d82.mp4",
    colorScheme: "light",
    description:
      "Flap a dragon through the gaps by flapping your arms at the webcam, with other players as ghost dragons.",
    keywords: ["arcade", "flappy bird", "body", "motion"],
    name: "Flappy Dragons",
    preview: "/covers/flappy-dragons.webp",
    previewPortrait: "/covers/flappy-dragons-portrait.webp",
    slug: "flappy-dragons",
    tags: ["multiplayer"],
  },
  {
    accent: "#ff9fb0",
    categories: ["webcam"],
    clip: "https://pacman.vibedgames.com/__vg/cover/15e71df37e024bdf.mp4",
    colorScheme: "dark",
    description:
      "A 3D maze chase in a plush clinic: open your mouth to chomp and turn your head to steer.",
    keywords: ["arcade", "classic", "ghosts", "face"],
    name: "Pacman",
    preview: "/covers/pacman.webp",
    previewPortrait: "/covers/pacman-portrait.webp",
    slug: "pacman",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#a9c7a6",
    categories: ["sports", "webcam"],
    clip: "https://pong.vibedgames.com/__vg/cover/04309eebeda7dfd5.mp4",
    colorScheme: "light",
    description:
      "Pong in dithered 3D, steered by your hand in front of the webcam, online one on one.",
    keywords: ["arcade", "classic", "table tennis", "2 player", "two player", "1v1"],
    name: "Pong",
    preview: "/covers/pong.webp",
    previewPortrait: "/covers/pong-portrait.webp",
    slug: "pong",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#5cc8ff",
    categories: ["driving"],
    clip: "https://crazy-waymo.vibedgames.com/__vg/cover/ccdc6da6bc026c99.mp4",
    colorScheme: "light",
    description:
      "Drive a Waymo around a real San Francisco picking up fares, with day and night on the city's own clock.",
    keywords: ["taxi", "car", "racing", "open world", "sf"],
    name: "Crazy Waymo",
    preview: "/covers/crazy-waymo.webp",
    previewPortrait: "/covers/crazy-waymo-portrait.webp",
    slug: "crazy-waymo",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#4fd6cf",
    categories: ["battle"],
    clip: "https://moba.vibedgames.com/__vg/cover/0f0f4d9ef9fff2ef.mp4",
    colorScheme: "light",
    description:
      "A keyboard-first action MOBA on a two-lane map: six heroes, creep waves, towers and jungle camps.",
    keywords: ["strategy", "pvp", "teams", "boss", "lanes"],
    name: "Ancients of Eldermoor",
    preview: "/covers/moba.webp",
    previewPortrait: "/covers/moba-portrait.webp",
    slug: "moba",
    tags: ["multiplayer"],
  },
  {
    accent: "#7ccf4b",
    categories: ["battle"],
    clip: "https://battle-arena.vibedgames.com/__vg/cover/e3bfcc1846a78a4a.mp4",
    colorScheme: "dark",
    description:
      "A 3D online action RPG: pick a champion and fight five rivals for the throne in a forest of rivers, bridges and hills.",
    keywords: ["pvp", "moba", "fighting"],
    name: "Battle Arena",
    preview: "/covers/battle-arena.webp",
    previewPortrait: "/covers/battle-arena-portrait.webp",
    slug: "battle-arena",
    tags: ["3d", "multiplayer"],
  },
  {
    accent: "#3fe0b5",
    categories: ["co-op"],
    clip: "https://lunerfall.vibedgames.com/__vg/cover/144742537a8da1b3.mp4",
    colorScheme: "dark",
    description:
      "A pixel-art platform survival game: hold out each night until the moon sets, solo or in co-op, or duel first to three.",
    keywords: ["coop", "platformer", "roguelike", "fighting", "boss"],
    name: "Lunerfall",
    preview: "/covers/lunerfall.webp",
    previewPortrait: "/covers/lunerfall-portrait.webp",
    slug: "lunerfall",
    tags: ["multiplayer"],
  },
  {
    accent: "#a6d84f",
    categories: ["co-op"],
    clip: "https://farm.vibedgames.com/__vg/cover/87da654ce2761b91.mp4",
    colorScheme: "light",
    description:
      "A farming RPG: grow crops, fish, fight in the mines, raise animals and befriend the town through the seasons.",
    keywords: ["coop", "cozy", "stardew", "sim", "simulation", "animals"],
    name: "Farm",
    preview: "/covers/farm.webp",
    previewPortrait: "/covers/farm-portrait.webp",
    slug: "farm",
    tags: ["multiplayer"],
  },
];

export interface GameFilter {
  category?: GameCategory;
  query?: string;
  tag?: GameTag;
}

/** The featured games in a category, with a tag, and matching every word of `query`, `keywords` included. */
export const filterGames = ({ category, query = "", tag }: GameFilter) => {
  const words = query.toLowerCase().split(/\s+/u).filter(Boolean);

  return featuredGames.filter((game) => {
    const text = [game.name, game.description, ...game.categories, ...game.tags, ...game.keywords]
      .join(" ")
      .toLowerCase();

    return (
      (category === undefined || game.categories.includes(category)) &&
      (tag === undefined || game.tags.includes(tag)) &&
      words.every((word) => text.includes(word))
    );
  });
};
