import { TILE } from "../config";
import { DAYS_PER_SEASON, seasonOfDay } from "../data/calendar";
import type { Season } from "../data/calendar";
import { NPCS } from "../data/npcs";
import type { NpcId } from "../data/npcs";
import type { SpawnResolver } from "./footing";
import { REQUESTS } from "./requests";
import type { Request } from "./requests";
import { tileIdx } from "../world/world";
import type { World } from "../world/world";

interface Story {
  title: string;
  lines: readonly [string, string, string];
}

interface Outing {
  phase: 0 | 1 | 2;
  offset: readonly [number, number];
  stories: Record<Season, Story>;
}

// The first day of each week is for home. Each of the next three shifts
// repeats twice, rotating weekdays each week. A new season restarts the rota.
const scheduled = (outing: Outing, day: number): boolean => {
  const date = (day - 1) % DAYS_PER_SEASON;
  const weekday = date % 7;
  const week = Math.floor(date / 7);
  return weekday !== 0 && (weekday + 1 + week) % 3 === outing.phase;
};

// Offsets keep the landing, lantern and fishing casts clear.
const outings = new Map<string, Outing>(
  Object.entries({
    cape: {
      offset: [-3, 1],
      phase: 2,
      stories: {
        fall: {
          lines: [
            "A letter came on the last boat. It smells of cloves.",
            "He drew a map of the whole coast on the envelope.",
            "Our two lamps are the biggest things on it.",
          ],
          title: "The letter",
        },
        spring: {
          lines: [
            "Two flashes from the boat. Two back from the shore.",
            "My brother made up that code when we were kids.",
            "It means I see you. We still do it every time.",
          ],
          title: "Two flashes",
        },
        summer: {
          lines: [
            "My brother asked for a blue curtain for his bunk.",
            "I tried sewing. He said it looked like a landing net.",
            "So I fitted blue glass in his porthole instead.",
          ],
          title: "Blue glass",
        },
        winter: {
          lines: [
            "He came home this morning. I almost missed him.",
            "We both got up before dawn to surprise the other.",
            "Two fools with cold tea at opposite ends of the pier.",
          ],
          title: "Home port",
        },
      },
    },
    forge: {
      offset: [-3, -1],
      phase: 1,
      stories: {
        fall: {
          lines: [
            "I kept the first nail I ever made. It curls like a fern.",
            "Dad once asked if I was building a round house.",
            "Today I saw it on his key ring.",
          ],
          title: "The bent nail",
        },
        spring: {
          lines: [
            "See those marks on the post? One for every cart home.",
            "We counted in the dark that night. One cart short.",
            "I walked the rails till I found Dad asleep on his coat.",
          ],
          title: "The last cart",
        },
        summer: {
          lines: [
            "Dad wants a brass bird on the front of his cart.",
            "I made it a little too well. The wings turn in the wind.",
            "He pushes it around the yard on his days off.",
          ],
          title: "A bird on the rails",
        },
        winter: {
          lines: [
            "The wheels go quiet on fresh snow. It scares me.",
            "So I hung a bell under each cart, all different notes.",
            "The last one home plays the lowest note. That’s Dad.",
          ],
          title: "Snow bells",
        },
      },
    },
    garden: {
      offset: [-2, -1],
      phase: 0,
      stories: {
        fall: {
          lines: [
            "A leaf fell out of the sketchbook beside her grave.",
            "She wrote our heights on it one autumn. I was tiny.",
            "I put it back. The book closes a little crooked now.",
          ],
          title: "The pressed leaf",
        },
        spring: {
          lines: [
            "Look at this page. She drew us picking mushrooms.",
            "She always drew me taller. I was the little sister.",
            "I brought a pencil today. There’s room for you, too.",
          ],
          title: "The sketchbook",
        },
        summer: {
          lines: [
            "I tried to mix the blue she used for the sea.",
            "Three ruined brushes. Then I found her recipe.",
            "Crushed petals, a little rain, and use your fingers.",
          ],
          title: "Blue fingertips",
        },
        winter: {
          lines: [
            "I used to skip the last page. I wanted her to fill it.",
            "This morning I drew the two of us here in the snow.",
            "I gave her the taller boots this time.",
          ],
          title: "The blank page",
        },
      },
    },
    mill: {
      offset: [1, -2],
      phase: 1,
      stories: {
        fall: {
          lines: [
            "The miller taught me to braid dough for the harvest.",
            "I kept pulling too tight. He said to think of hair.",
            "I could almost feel Mum brushing mine by the fire.",
          ],
          title: "Three braids",
        },
        spring: {
          lines: [
            "I caught the miller dusting flour along the lane.",
            "He lost his way in the storm. The flour was his map.",
            "Now he follows the lamp. We get an extra loaf!",
          ],
          title: "The flour trail",
        },
        summer: {
          lines: [
            "My first loaf came out small enough to fit in a cup.",
            "The miller tried it, took a long drink and said,",
            "‘Well, Willow. You’ve made a very fine doorstop.’",
          ],
          title: "The stubborn loaf",
        },
        winter: {
          lines: [
            "The mill windows fog up when I make kale soup.",
            "I draw a bowl in the steam so people know to come in.",
            "There used to be two bowls. Now we need a bench.",
          ],
          title: "Window soup",
        },
      },
    },
    pine: {
      offset: [1, 0],
      phase: 0,
      stories: {
        fall: {
          lines: [
            "I taught Hazel to cast here. She caught six fish.",
            "I spent the morning untangling my own line.",
            "She still calls me Captain when she wants a laugh.",
          ],
          title: "A quiet lesson",
        },
        spring: {
          lines: [
            "Keep still. See the little mouths under the boards?",
            "I drop a crumb here every time I light the lamp.",
            "They know the sound of my boots. Try a softer step.",
          ],
          title: "The silver shoal",
        },
        summer: {
          lines: [
            "See that red bobber? My first catch was a boot.",
            "I ran home with it like I’d landed a whale.",
            "Mum made a vase of it. Still on her windowsill.",
          ],
          title: "The red float",
        },
        winter: {
          lines: [
            "The lake sounds different in winter. Listen.",
            "Between the creaks you can hear every little fin.",
            "I leave the rod at home some mornings, just for that.",
          ],
          title: "Breathing room",
        },
      },
    },
    porch: {
      offset: [-3, 2],
      phase: 2,
      stories: {
        fall: {
          lines: [
            "I opened Granddad’s old seed tin last night.",
            "He wrote the name of a friend on every packet.",
            "The last one was blank. May I write yours?",
          ],
          title: "The seed tin",
        },
        spring: {
          lines: [
            "I nearly dug up your first seed to see if it was growing.",
            "My granddad did that. He called it checking the roots.",
            "Now I count the leaves instead. Much kinder to the plant.",
          ],
          title: "The porch garden",
        },
        summer: {
          lines: [
            "Granddad grew sunflowers taller than the house.",
            "Every July he’d move his chair to follow their shade.",
            "He said it was his summer exercise.",
          ],
          title: "A little shade",
        },
        winter: {
          lines: [
            "I thought the frost had taken the carrots.",
            "Then I saw that little tuft of green through the snow.",
            "I wish Granddad could see how well your farm is doing.",
          ],
          title: "A green promise",
        },
      },
    },
  } satisfies Record<string, Outing>),
);

export const visitHint = (request: Request, day: number, present: boolean): string => {
  const outing = outings.get(request.id);
  if (!outing) {
    return "";
  }
  let date = day;
  if (!present) {
    do {
      date += 1;
    } while (!scheduled(outing, date));
  }
  const when = present ? "today" : `on day ${date}`;
  const story = outing.stories[seasonOfDay(date)];
  return `${NPCS[request.author].name} visits ${request.place.name} ${when} · ${story.title}`;
};

export const dailyPost = (
  id: NpcId,
  day: number,
  completed: ReadonlySet<string>,
  world: World,
  resolve: SpawnResolver,
) => {
  for (const request of REQUESTS) {
    const outing = outings.get(request.id);
    if (request.author !== id || !completed.has(request.id) || !outing || !scheduled(outing, day)) {
      continue;
    }
    const { x, y } = request.place;
    const [dx, dy] = outing.offset;
    // A farmer may have planted at yesterday's meeting spot. Look on the
    // same side of the trail first, then on the opposite side.
    for (const [a, b] of [
      [dx, dy],
      [dx, -dy],
      [dx, 0],
      [-dx, dy],
      [-dx, 0],
      // The verge can be completely cultivated at the mill. Its north
      // lane remains open even when both growing beds are full.
      [0, -3],
    ] as const) {
      const tx = x + a;
      const ty = y + b;
      if (world.tilled[tileIdx(tx, ty)] || world.objectAt(tx, ty) || world.isSolidTile(tx, ty)) {
        continue;
      }
      const point = { x: (tx + 0.5) * TILE, y: ty * TILE + 10 };
      const safe = resolve(point);
      if (safe.x === point.x && safe.y === point.y) {
        return {
          home: safe,
          visit: { id: request.id, lines: outing.stories[seasonOfDay(day)].lines },
        };
      }
    }
  }
  const { tx, ty } = NPCS[id].homeTile;
  return { home: resolve({ x: tx * TILE + 8, y: ty * TILE + 12 }), visit: null };
};
