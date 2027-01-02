import { existsSync, readFileSync } from "node:fs";
import { path } from "./node-path.ts";
import { fileURLToPath } from "node:url";

/**
 * What the agents are told that the Vibedgames skills don't say: how this studio runs, never how to
 * make a game. `charter.md` goes to every agent but the orchestrator, `critics.md` to the critics
 * too, and `orchestrator.md` to the one who runs them. The published bundle sits one level below
 * the package root exactly like `src/` does, and ships `agents/` beside it, so one relative path
 * serves both. A native build's `import.meta.url` is where it was compiled, so it finds `agents/`
 * beside its executable's own folder instead.
 */

export type RoleName =
  | "visual"
  | "designer"
  | "engineer"
  | "artist"
  | "sound"
  | "skeptic"
  | "player"
  | "look"
  | "feel"
  | "qa"
  | "shipper";

/** The critics who judge a build together, and the parts each of them scores. */
export const CRITICS = {
  feel: ["feel", "sound"],
  look: ["look", "motion"],
  player: ["start", "core", "depth"],
  qa: ["fair", "stability"],
} as const satisfies Partial<Record<RoleName, readonly string[]>>;

export type CriticRole = keyof typeof CRITICS;

/** Whether a role judges builds. */
export const isCritic = (role: RoleName): role is CriticRole => role in CRITICS;

const PARTS = {
  core: "the main thing you do is satisfying each time, asks for a real decision, and gets better as you get better at it",
  depth:
    "the fifth run surprises you, with new situations and choices. A game that has shown everything in two minutes gets 4 at most",
  fair: "better play wins more often, and every loss is the player's own. If a routine that ignores what is on the screen doesn't lose, or a replayed win wins again, it is 4 at most",
  feel: "every input answers at once, and the main action still feels good after a hundred times. If a hit that matters has no answer you can see and hear, or the main action does the same however well you do it, it is 5 at most",
  look: "stills beside the references. If the blind lineup picked out this game's pictures as amateur, it is 5 at most",
  motion:
    "the film of a run: weight, effects that light and change the scene, a camera that helps, an outcome you can read without text. If the film doesn't show plainly what the pitch promises, or the last minute looks like the first, it is 5 at most",
  sound:
    "a complete soundscape made for this game: action, consequence, place, music and silence. Bare synthesized beeps get 4 at most, and 5 is the most if you couldn't record the output",
  stability: "no crash, stuck state, error or stutter, on desktop and on touch",
  start:
    "within 30 seconds a stranger knows the goal, has done the fun thing once and wants to do it again",
} satisfies Record<(typeof CRITICS)[CriticRole][number], string>;

const SEATS = {
  feel: "the Feel critic and the Sound critic",
  look: "the Taste critic",
  player: "the Cold player",
  qa: "the Breaker and the Release critic. Disprove the acceptance criteria and proofs in `.vgzero/spec.md` one by one, recheck the blockers in `.vgzero/playtest.md`, and append your findings there under today's date",
} satisfies Record<CriticRole, string>;

const STUDIO = {
  artist: {
    does: "You make the art your goal names and put it in the game: pictures, models, rigs and clips. Keep the script that builds each model. Say in your report which files you made, with their frame sizes.",
    emoji: "🎨",
  },
  designer: {
    does: "You own `spec.md`, the design document. Whoever builds the game has only that to go by. Later messages change or extend it in place.",
    emoji: "🧭",
  },
  engineer: {
    does: "You build and fix the game. Play what you change before you report it, as a beginner and as someone good.",
    emoji: "🛠️",
  },
  shipper: {
    does: "You publish one build with the deploy skill, and change nothing but what keeps it from building. Put the live URL in your report.",
    emoji: "🚀",
  },
  skeptic: {
    does: "You are the stranger who doubts the plan, as step 5 of the game-design-doc skill describes. Start as the game-review skill's cold player: play what is there with the step clock, before you open any document or the code, and film one run at full speed afterwards, and write down the second at which you understood the goal and each rule, what you enjoyed, how the main action felt, and the second at which you would have quit. Then play once with the good choices but lazy in the part that is meant to be the skill, such as holding the key and waiting, or driving straight at the target: if that comes close to good play, the action itself isn't needed yet, and that is the flaw to report. A few runs are enough, because you judge the game and don't prove it. Only then read `spec.md` and `visual.md`. Change neither. A core that no bot can beat but that a newcomer doesn't get, or doesn't enjoy, has failed just the same. Report first what the newcomer in you enjoyed, which has to survive any repair. Then the flaws that would keep this from being a game people pay for, worst first, each with the line it comes from and the smallest change that would fix it, and say which one or two matter most. What made you want to quit is always one of them.",
    emoji: "🧐",
  },
  sound: {
    does: "You own everything the player hears: the files, the code that plays them, and the mix.",
    emoji: "🎧",
  },
  visual: {
    does: "You own the references, the look and the bar, as the game-review skill's references/visual-bar.md sets them out: lock the pictures in `.vgzero/refs/` with their SOURCES.md, then write `visual.md` with the look and the bar. What has to be made is in the document's Assets, and the artists make it.",
    emoji: "🎥",
  },
} satisfies Record<Exclude<RoleName, CriticRole>, { does: string; emoji: string }>;

const CRITIC_EMOJI = {
  feel: "🥊",
  look: "🖼️",
  player: "🕹️",
  qa: "🔎",
} satisfies Record<CriticRole, string>;

export interface Role {
  name: RoleName;
  emoji: string;
  /** The charter and the role's own part. A turn adds the skills to them. */
  system: string;
}

const besideSource = fileURLToPath(new URL("../agents", import.meta.url));

const agentsDir = existsSync(besideSource)
  ? besideSource
  : path.resolve(path.dirname(process.execPath), "../agents");

const readAgentFile = (name: string) => readFileSync(path.join(agentsDir, name), "utf-8").trim();

const loadRoles = () => {
  const charter = readAgentFile("charter.md");
  const critics = readAgentFile("critics.md");

  const critic = (name: CriticRole) => {
    const parts: readonly (keyof typeof PARTS)[] = CRITICS[name];

    return {
      emoji: CRITIC_EMOJI[name],
      name,
      system: `${charter}\n\n${critics
        .replace("VERDICT_PARTS", parts.map((part) => `--${part} 4`).join(" "))
        .replace("SEATS", SEATS[name])
        .replace("PARTS", parts.map((part) => `- \`${part}\`: ${PARTS[part]}`).join("\n"))}`,
    };
  };

  const member = (name: keyof typeof STUDIO) => ({
    emoji: STUDIO[name].emoji,
    name,
    system: `${charter}\n\n## Your role: ${name}\n\n${STUDIO[name].does}`,
  });

  return {
    artist: member("artist"),
    designer: member("designer"),
    engineer: member("engineer"),
    feel: critic("feel"),
    look: critic("look"),
    player: critic("player"),
    qa: critic("qa"),
    shipper: member("shipper"),
    skeptic: member("skeptic"),
    sound: member("sound"),
    visual: member("visual"),
  } satisfies Record<RoleName, Role>;
};

/** Everyone who works in the studio. */
export const ROLES: Record<RoleName, Role> = loadRoles();

/** What the orchestrator is told. */
export const ORCHESTRATOR = readAgentFile("orchestrator.md");
