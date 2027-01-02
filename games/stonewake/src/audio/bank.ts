import { asset } from "../asset.ts";

const takes = {
  tick: ["tick"],
  chime: ["chime"],
  cloak: ["cloak"],
  drum: ["drum"],
  ring: ["ring"],
  beam: ["beam"],
  bell: ["bell"],
  blow: ["blow", "blow2"],
  bolt: ["bolt"],
  ember: ["ember", "ember2"],
  fall: ["fall"],
  falling: ["falling"],
  fire: ["fire"],
  frost: ["frost"],
  glass: ["glass"],
  grit: ["grit"],
  gust: ["gust"],
  heal: ["heal"],
  horn: ["horn"],
  land: ["land", "land2"],
  lava: ["lava"],
  lost: ["lost"],
  raven: ["raven", "raven2"],
  roar: ["roar"],
  rubble: ["rubble"],
  shade: ["shade"],
  slam: ["slam"],
  slash: ["slash"],
  snap: ["bolt2"],
  spike: ["spike", "spike2"],
  stab: ["stab"],
  stone: ["stone"],
  sunburst: ["sunburst"],
  swell: ["swell"],
  swing: ["swing"],
  swish: ["swish"],
  tear: ["tear"],
  thunder: ["thunder"],
  tornado: ["tornado"],
  void: ["void"],
  wind: ["wind"],
  wings: ["wings"],
  won: ["won"],
  zap: ["zap"],
} as const;

export type Clip = keyof typeof takes;

const shuffled = <T>(items: readonly T[]) => {
  let bag: T[] = [];
  let last: T | undefined;

  return () => {
    if (bag.length === 0) {
      bag = [...items];
    }

    let k = Math.floor(Math.random() * bag.length);

    if (bag[k] === last && bag.length > 1) {
      k = (k + 1) % bag.length;
    }

    [last] = bag.splice(k, 1);

    return last;
  };
};

const pitches = [0.95, 0.975, 1, 1.025, 1.05];
const silence = 0.006;

const trim = (ctx: BaseAudioContext, whole: AudioBuffer) => {
  const samples = whole.getChannelData(0);
  const from = samples.findIndex((v) => Math.abs(v) > silence);
  const to = samples.findLastIndex((v) => Math.abs(v) > silence) + 1;
  const buffer = ctx.createBuffer(1, Math.max(1, to - from), whole.sampleRate);
  buffer.copyToChannel(samples.subarray(Math.max(0, from), to), 0);

  return buffer;
};

export const createBank = (ctx: BaseAudioContext) => {
  const clips = new Map<string, AudioBuffer>();
  const backwards = new Map<string, AudioBuffer>();
  const draws = new Map<string, () => string | undefined>();
  const tunes = new Map<string, () => number | undefined>();

  const load = async (file: string) => {
    try {
      const response = await fetch(asset(`${file}.mp3`));
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      clips.set(file, file === "wind" ? buffer : trim(ctx, buffer));
    } catch (error) {
      console.error(error);
    }
  };

  for (const [clip, files] of Object.entries(takes)) {
    draws.set(clip, shuffled<string>(files));
    tunes.set(clip, shuffled(pitches));
  }

  return {
    ready: Promise.all(Object.values(takes).flat().map(load)),
    draw: (clip: Clip, back: boolean) => {
      const file = draws.get(clip)?.() ?? clip;
      const buffer = clips.get(file);
      const tune = tunes.get(clip)?.() ?? 1;

      if (!buffer || !back) {
        return { buffer, tune };
      }

      let turned = backwards.get(file);

      if (!turned) {
        turned = ctx.createBuffer(1, buffer.length, buffer.sampleRate);
        turned.copyToChannel(buffer.getChannelData(0).toReversed(), 0);
        backwards.set(file, turned);
      }

      return { buffer: turned, tune };
    },
  };
};
