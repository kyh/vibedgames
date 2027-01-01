import { shuffled } from "../shuffle.ts";

const DIRECTIONS = 3;

const PLACES = [
  "a night market on the rooftops of a hot city",
  "a salt desert full of stranded ships",
  "the inside of a cathedral clock",
  "a flooded opera house",
  "tea terraces in the monsoon",
  "a bakery that fills a whole street, before dawn",
  "a glasshouse the size of a town, gone wild",
  "a toy shop after closing",
  "a red canyon crossed by rope bridges",
  "an amusement park the jungle took back",
  "a coral city in clear warm water",
  "a natural history museum at night",
  "wheat plains in storm season",
  "an underground railway with too many lines",
  "a marble quarry where statues are cut",
  "a crater town on the moon",
  "a siege camp under a castle wall",
  "a scrapyard in the desert",
  "a film studio with every set standing",
  "a hive, seen from inside",
  "a skyscraper that is still being built",
  "a carnival parade through narrow streets",
  "a potter's village of kilns and clay",
  "a savanna waterhole in the dry season",
  "a garden that orbits a planet",
  "islands that float above the clouds",
  "a library with no floor",
  "a mountain pass used by caravans",
  "an airport for impossible machines",
  "a mangrove swamp on stilts",
  "a volcano with people living on it",
  "a grand hotel in its busiest season",
  "a kitchen table, seen from the height of a spoon",
  "a walled city of canals and laundry lines",
  "a bamboo forest in high wind",
  "a stadium on the day of the final",
] as const;

const VERBS = [
  "swing",
  "throw and catch",
  "stack",
  "drift",
  "slice",
  "paint",
  "herd",
  "parry",
  "climb",
  "dig",
  "dance to a beat",
  "bounce shots off things",
  "jump from one body into another",
  "grow things",
  "pull with a hook",
  "carry something that wants to fall",
  "lead a crowd",
  "sneak and pounce",
  "fold",
  "pour",
  "ram",
  "glide",
  "roll",
  "shape with both hands",
  "aim a beam of light",
  "attract and repel",
  "launch yourself",
  "juggle",
  "tame and ride",
  "knock down",
  "build a way across",
  "steal",
  "lure",
  "spin",
  "wrestle",
  "tie together",
] as const;

const FORCES = [
  "one rival of your own size who learns",
  "hundreds of small things at once",
  "a crowd of people with moods",
  "a machine that runs whether you like it or not",
  "one creature bigger than a house",
  "a pack of five or six hunters",
  "the ground, which doesn't keep its shape",
  "a clever pursuer you can't beat, only mislead",
  "a partner who needs you and is in your way",
  "the thing you carry, which changes as you carry it",
  "weather that redraws the place",
  "two sides that fight each other while you work between them",
] as const;

const LIGHTS = [
  "hard noon sun and short shadows",
  "a long golden evening",
  "neon and rain at night",
  "candles and lanterns in deep dark",
  "soft grey light with one loud colour",
  "moonlight, blue and silver",
  "fog at sunrise",
  "a storm breaking, bright on one side",
  "the clean light of a toy photographed in a studio",
  "glowing things and no sky",
] as const;

/**
 * Three random starting points for a game whose brief leaves the idea open, one line each. They
 * come from here because the same model with the same instructions picks the same game every time.
 */
export const conceptDraws = () => {
  const verbs = shuffled(VERBS);
  const forces = shuffled(FORCES);
  const lights = shuffled(LIGHTS);

  return shuffled(PLACES)
    .slice(0, DIRECTIONS)
    .map(
      (place, at) =>
        `${at + 1}. Place: ${place}. Verb: ${verbs[at]}. What acts back: ${forces[at]}. Light: ${lights[at]}.`,
    )
    .join("\n");
};
