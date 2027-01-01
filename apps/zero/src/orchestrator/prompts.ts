import { existsSync, readdirSync } from "node:fs";

import { isCritic } from "../agents.ts";
import type { RoleName } from "../agents.ts";
import { truncate } from "../run-setup.ts";
import { readDirective } from "../state.ts";
import type { AgentState, Blackboard } from "../state.ts";
import { skillsReminder } from "../skills.ts";
import { libraryDir } from "../steam-library.ts";
import { memoryIndex, roleMemory } from "./memory.ts";
import type { Message, Store, Thread } from "./store.ts";
import { describeReviews } from "./verdict.ts";

const RECENT_MESSAGES = 24;
const REPORT_CHARS = 2500;

const cut = (body: string, limit: number) =>
  body.length > limit ? `${body.slice(0, limit)}… (cut: \`thread read\` has all of it)` : body;

const section = (title: string, body: string) => (body === "" ? "" : `## ${title}\n\n${body}`);

const joined = (sections: readonly string[]) => sections.filter((part) => part !== "").join("\n\n");

const quoted = (body: string) =>
  body
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");

const FROM = {
  system: "Zero's checks",
  thread: "You",
  user: "The user",
  zero: "The orchestrator",
} satisfies Record<Message["author"], string>;

const inbox = (messages: readonly Message[]) =>
  messages.map(({ author, body }) => `${FROM[author]}:\n${quoted(body)}`).join("\n\n");

const documents = (dir: string) =>
  (existsSync(dir) ? readdirSync(dir) : [])
    .filter((name) => name.endsWith(".md") && name !== "directive.md")
    .toSorted()
    .map((name) => `.vgzero/${name}`)
    .join(", ");

const inspiration = (state: AgentState) =>
  state.inspiration === null
    ? ""
    : `INSPIRATION: "${state.inspiration.name}", picked from the user's Steam wishlist. Its pitch, tags, screenshots and full trailers are in ${libraryDir(state.inspiration.appid)}. Start at game.md there.`;

const steering = (bb: Blackboard) => {
  const directive = readDirective(bb);

  return directive === null
    ? ""
    : `The user steers this game. Until they change it, this comes before any other priority:\n${quoted(directive)}`;
};

const gameLine = (state: AgentState) => {
  const name = state.named
    ? `The game is "${state.slug}".`
    : "The game has no name yet: the designer writes one to .vgzero/slug.";

  const seed = state.idea === "" ? "" : ` The user asked for: "${state.idea}".`;

  const existing = state.existingProject
    ? " The folder already had a project before Zero: build on it, never start over."
    : "";

  return `${name}${seed}${existing}`;
};

const draws = (thread: Thread, state: AgentState) =>
  thread.role === "designer" &&
  state.phase === "concept" &&
  state.inspiration === null &&
  state.draws !== ""
    ? `These are for a brief that leaves the idea open. Where the user asked for something, that comes first. Make one of your three directions from each, because every run that chooses freely ends up with the same game. Keep its place, verb, force and light plain to see in the game, and find the surprising reason why they belong together. Where one of the four really can't work, change that one. Never swap a draw for an idea you like better.\n\n${state.draws}`
    : "";

/** A thread's task for its next turn: the goal the first time, and what is new after that. */
export const threadPrompt = ({
  bb,
  messages,
  skillsDir,
  state,
  thread,
}: {
  bb: Blackboard;
  messages: readonly Message[];
  skillsDir: string;
  state: AgentState;
  thread: Thread;
}) => {
  const interrupted =
    thread.failures > 0
      ? "Your last turn was cut off before you reported. Check what is already done (git status, git log, the files you touched), then finish only what is left."
      : "";

  if (thread.session !== "") {
    return joined([
      steering(bb),
      interrupted,
      inbox(messages),
      interrupted === "" ? "" : section("Your goal, for reference", thread.goal),
      skillsReminder(thread.role, skillsDir),
      "Your copy of the game has what other threads landed since your last turn. End with a new report.",
    ]);
  }

  const shared =
    thread.folder === bb.root
      ? "This game is part of a larger git repository, so you have no copy or branch of your own: your working directory is the game folder itself. Commit nothing, and change only what your goal needs."
      : "";

  if (isCritic(thread.role)) {
    return joined([
      gameLine({ ...state, idea: "" }),
      shared,
      interrupted,
      section(`Your goal: ${thread.title}`, thread.goal),
    ]);
  }

  const lessons = roleMemory(bb.dir, thread.role);

  return joined([
    steering(bb),
    thread.role === "shipper" ? "" : inspiration(state),
    gameLine(state),
    shared,
    interrupted,
    section(`Your goal: ${thread.title}`, thread.goal),
    section("Three random draws", draws(thread, state)),
    section("Messages since", inbox(messages)),
    section("Documents that exist", documents(bb.dir)),
    section("Memory", memoryIndex(bb.dir)),
    section(`What earlier ${thread.role} threads learned`, lessons),
  ]);
};

const author = (message: Message, threads: readonly Thread[]) => {
  if (message.author !== "thread") {
    return message.author === "user" ? "The user wrote" : "Zero's checks";
  }

  const thread = threads.find(({ id }) => id === message.thread);

  return `t${message.thread} (${thread?.role ?? "?"}, "${thread?.title ?? "?"}") reported`;
};

const threadLine = (thread: Thread) =>
  `- t${thread.id} · ${thread.state} · ${thread.role} · "${thread.title}" · ${thread.turns} turns: ${truncate(thread.goal, 160)}`;

const conversation = (messages: readonly Message[]) =>
  messages
    .map(
      ({ at, author: who, body }) =>
        `[${at.slice(0, 16).replace("T", " ")}] ${who === "zero" ? "you" : who}: ${truncate(body, 700)}`,
    )
    .join("\n");

const LAST_TURN =
  "This run ends after this turn: the user stopped it, or it reached their limit on agent turns. Use `say` to tell them where the game stands: what works, what the last review said, and what is still wrong. Then line up what comes next with `thread start` or `thread send`. It waits, and starts when they run the game again.";

/**
 * The orchestrator's task for one wake. It starts fresh each time, so this is all it knows. `last`
 * is the wake that closes a run.
 */
export const wakePrompt = ({
  bb,
  events,
  last,
  limit,
  release,
  state,
  store,
  turnsLeft,
}: {
  bb: Blackboard;
  events: readonly Message[];
  last: boolean;
  limit: number;
  release: string;
  state: AgentState;
  store: Store;
  turnsLeft: number | null;
}) => {
  const threads = store.threads();
  const open = threads.filter(({ state: at }) => at !== "resolved");
  const resolved = threads.filter(({ state: at }) => at === "resolved").slice(-12);
  const busy = open.filter(({ state: at }) => at === "working" || at === "landing").length;

  const happened =
    events.length === 0
      ? "Nothing new, and no thread is working. Choose what the game needs most now and start it."
      : events
          .map((event) => `${author(event, threads)}:\n${quoted(cut(event.body, REPORT_CHARS))}`)
          .join("\n\n");

  return joined([
    `It is ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC.`,
    steering(bb),
    last ? LAST_TURN : "",
    turnsLeft === null || last
      ? ""
      : `Agent turns left before this run ends: ${turnsLeft}. The threads working now use one each. Yours don't count.`,
    section("What happened since your last turn", happened),
    section("The game", joined([gameLine(state), inspiration(state), release])),
    section(
      `Threads (${busy} of ${limit} running)`,
      open.length === 0 ? "None yet." : open.map(threadLine).join("\n"),
    ),
    section("Resolved lately", resolved.map(threadLine).join("\n")),
    section("Last review", describeReviews(store)),
    section("Documents that exist", documents(bb.dir)),
    section("Memory", memoryIndex(bb.dir)),
    section("What you decided before", roleMemory(bb.dir, "decisions")),
    section("The conversation so far", conversation(store.messages(0, RECENT_MESSAGES))),
  ]);
};

/** The goal of the thread that publishes a build. */
export const publishGoal = (slug: string) =>
  `You are publishing "${slug}". Your copy of the game is exactly the build to publish. Make sure vibedgames.json has the slug "${slug}", then build it, run \`vg deploy ./dist\`, and open the live address to see that it plays. Change nothing about the game itself.`;

/** Whether a role changes the game itself, not only the studio's documents. */
export const isWriter = (role: RoleName) =>
  role === "engineer" || role === "artist" || role === "sound" || role === "shipper";
