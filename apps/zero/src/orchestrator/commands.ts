import { readSync } from "node:fs";

import { CRITICS, isCritic } from "../agents.ts";
import type { CriticRole, RoleName } from "../agents.ts";
import { defineCommand } from "../cli.ts";
import { zeroHome, zeroThread } from "../env.ts";
import { log } from "../log.ts";
import { path } from "../node-path.ts";
import { goalSkillsNote, skillNames } from "../skills.ts";
import { blackboard } from "../state.ts";
import { remember } from "./memory.ts";
import { hasStore, openStore } from "./store.ts";
import type { Store, Thread } from "./store.ts";
import { REVIEW_ASKED } from "./review.ts";
import { passes } from "./verdict.ts";

const STARTABLE: readonly RoleName[] = [
  "designer",
  "visual",
  "skeptic",
  "artist",
  "sound",
  "engineer",
];

const fail = (problem: string) => {
  log.error(problem);
  process.exit(1);
};

const pipedText = () => {
  if (process.stdin.isTTY) {
    return "";
  }

  const chunks: Buffer[] = [];
  const chunk = Buffer.alloc(65_536);

  try {
    for (let n = readSync(0, chunk); n > 0; n = readSync(0, chunk)) {
      chunks.push(Buffer.from(chunk.subarray(0, n)));
    }
  } catch {
    return Buffer.concat(chunks).toString("utf-8");
  }

  return Buffer.concat(chunks).toString("utf-8");
};

const textFrom = (given: string, what: string) => {
  const text = (given === "" ? pipedText() : given).trim();

  return text === "" ? fail(`Give ${what} as an argument or through stdin.`) : text;
};

const agentHome = () => {
  const home = zeroHome();

  return home === undefined
    ? fail("This command is for the agents Zero runs.")
    : blackboard(home).dir;
};

const withStore = (dir: string, run: (store: Store) => void) => {
  if (!hasStore(dir)) {
    fail("Zero has not run this game yet.");
  }

  const store = openStore(dir);

  try {
    run(store);
  } finally {
    store.close();
  }
};

const asOrchestrator = (run: (store: Store) => void) => {
  const dir = agentHome();

  if (zeroThread() !== 0) {
    fail(
      "Only the orchestrator does this. Put what you need in your report, or use your own subagents.",
    );
  }

  withStore(dir, run);
};

const threadFrom = (store: Store, raw: string) => {
  const id = Number(raw.replace(/^t/iu, ""));

  return (
    (Number.isInteger(id) ? store.thread(id) : null) ??
    fail(`There is no thread "${raw}". ${store.threads().length} exist.`)
  );
};

/** The skills folder that Zero found for this run, as agents read it. */
export const SKILLS_DIR = "skills";

const BUILDERS = new Set<RoleName>(["engineer", "artist", "sound"]);

const skillsNote = (store: Store, raw: string) => {
  const dir = store.meta(SKILLS_DIR);
  const known = new Set(skillNames(path.resolve(zeroHome() ?? "", dir)));
  const names = raw.split(/[\s,]+/u).filter((name) => name !== "");
  const unknown = names.filter((name) => !known.has(name));

  return unknown.length === 0
    ? goalSkillsNote(names, dir)
    : fail(`There is no skill called ${unknown.join(", ")}. There are: ${[...known].join(", ")}.`);
};

const startThread = (
  store: Store,
  { role, skills, title }: { role: string; skills: string; title: string },
) => {
  const known = STARTABLE.find((name) => name === role);

  if (known === undefined) {
    fail(
      `--role is one of ${STARTABLE.join(", ")}. The critics start with \`review\`, and Zero publishes by itself once a build passes.`,
    );

    return;
  }

  if (title.trim() === "") {
    fail("Give the thread a short --title.");
  }

  if (BUILDERS.has(known) && skills.trim() === "") {
    fail(
      "Say with --skills which skills this work needs, such as `--skills game-feel,vfx`: the ones on the Skills lines of the milestone and the sections it builds.",
    );
  }

  const goal = `${textFrom("", "the goal")}${skillsNote(store, skills)}`;
  const id = store.addThread({ goal, role: known, title: title.trim() });

  log.log(`Started t${id}. Zero runs it as soon as there is room.`);
};

const refuseClosed = (thread: Thread) => {
  if (thread.role === "shipper") {
    fail("That thread only publishes one build, and Zero's own checks decide when.");
  }

  if (isCritic(thread.role)) {
    fail("A critic judges one build and is done. `review` has new ones judge the build of now.");
  }
};

const sendTo = (store: Store, thread: Thread, skills: string) => {
  refuseClosed(thread);
  store.addMessage({
    author: "zero",
    body: `${textFrom("", "the message")}${skillsNote(store, skills)}`,
    thread: thread.id,
  });
  log.log(
    thread.state === "working" || thread.state === "landing"
      ? `t${thread.id} is working. It gets this when its turn ends.`
      : `Sent. t${thread.id} picks it up as soon as there is room.`,
  );
};

const readThread = (store: Store, thread: Thread) => {
  const messages = store
    .messages(thread.id, 40)
    .map(({ at, author, body }) => `--- ${author}, ${at}\n${body}`);

  log.log(
    [
      `t${thread.id} · ${thread.state} · ${thread.role} · "${thread.title}"`,
      `--- goal\n${thread.goal}`,
      ...messages,
    ].join("\n\n"),
  );
};

const resolveThread = (store: Store, thread: Thread) => {
  const done = store.updateThread(thread.id, { state: "resolved" }, ["queued", "idle", "failed"]);

  if (done) {
    store.markRead(store.unreadInThread(thread.id));
    log.log(`Resolved t${thread.id}.`);
  } else {
    fail(`t${thread.id} is ${thread.state}. Wait for its report, or stop it first.`);
  }
};

export const threadCommand = defineCommand({
  args: {
    action: { description: "start, send, read, stop or resolve.", type: "positional" },
    id: { description: "The thread, for all but start.", required: false, type: "positional" },
    role: { default: "", description: `For start: ${STARTABLE.join(", ")}.`, type: "string" },
    skills: {
      default: "",
      description: "For start and send: the skills this work needs, with commas between them.",
      type: "string",
    },
    title: { default: "", description: "For start: a few words.", type: "string" },
  },
  meta: {
    description:
      "For the orchestrator: start and steer threads. Goals and messages go in on stdin.",
    name: "thread",
  },
  run: (args) => {
    asOrchestrator((store) => {
      const action = args.positional("action");

      if (action === "start") {
        startThread(store, {
          role: args.option("role"),
          skills: args.option("skills"),
          title: args.option("title"),
        });

        return;
      }

      const thread = threadFrom(store, args.positional("id"));

      switch (action) {
        case "send": {
          sendTo(store, thread, args.option("skills"));

          return;
        }

        case "read": {
          readThread(store, thread);

          return;
        }

        case "stop": {
          store.askToStop(thread.id);
          log.log(`Stopping t${thread.id}.`);

          return;
        }

        case "resolve": {
          resolveThread(store, thread);

          return;
        }

        default: {
          fail(`Unknown action "${action}". Use start, send, read, stop or resolve.`);
        }
      }
    });
  },
});

export const sayCommand = defineCommand({
  args: {
    text: { description: "What to say, or on stdin.", required: false, type: "positional" },
  },
  meta: { description: "For the orchestrator: write to the user.", name: "say" },
  run: (args) => {
    asOrchestrator((store) => {
      store.addMessage({
        author: "zero",
        body: textFrom(args.positional("text"), "the message"),
        thread: 0,
      });
      log.log("Sent.");
    });
  },
});

export const rememberCommand = defineCommand({
  args: {
    about: { description: "The topic, or a role's name.", type: "positional" },
    fact: { description: "One fact, or on stdin.", required: false, type: "positional" },
  },
  meta: { description: "For agents: save a fact for later threads.", name: "remember" },
  run: (args) => {
    const file = remember(
      agentHome(),
      args.positional("about"),
      textFrom(args.positional("fact"), "the fact"),
    );

    if (file === null) {
      fail("Name the topic in plain words, such as `decisions`.");
    } else {
      log.log(`Saved in ${file}.`);
    }
  },
});

export const reviewCommand = defineCommand({
  args: {},
  meta: {
    description: "For the orchestrator: have four new critics judge the build as it is now.",
    name: "review",
  },
  run: () => {
    asOrchestrator((store) => {
      store.setMeta(REVIEW_ASKED, "1");
      log.log("The critics start as soon as there is room. You hear from them when all are done.");
    });
  },
});

const scoreOption = (role: CriticRole) =>
  ({ default: "", description: `Score by ${role}, 1 to 10.`, type: "string" }) as const;

const wholeNumber = (name: string, raw: string, min: number, max: number) => {
  const value = Number(raw);

  return raw.trim() !== "" && Number.isInteger(value) && value >= min && value <= max
    ? value
    : fail(`--${name} takes a whole number from ${min} to ${max}.`);
};

const scoreArgs = {
  core: scoreOption("player"),
  depth: scoreOption("player"),
  fair: scoreOption("qa"),
  feel: scoreOption("feel"),
  look: scoreOption("look"),
  motion: scoreOption("look"),
  sound: scoreOption("feel"),
  stability: scoreOption("qa"),
  start: scoreOption("player"),
};

export const verdictCommand = defineCommand({
  args: {
    ...scoreArgs,
    blockers: { default: "", description: "Blocker and major problems found.", type: "string" },
    reason: { default: "", description: "What holds it back most.", type: "string" },
  },
  meta: { description: "For a critic: score the build it played.", name: "verdict" },
  run: (args) => {
    withStore(agentHome(), (store) => {
      const thread = store.thread(zeroThread());

      if (thread === null || !isCritic(thread.role)) {
        fail("Only a critic scores a build.");

        return;
      }

      const scores = Object.fromEntries(
        CRITICS[thread.role].map((part) => [part, wholeNumber(part, args.option(part), 1, 10)]),
      );

      const blockers = wholeNumber("blockers", args.option("blockers"), 0, 999);

      store.addVerdict({
        blockers,
        build: thread.build,
        passed: passes(scores, blockers) ? 1 : 0,
        reason: textFrom(args.option("reason"), "a --reason"),
        scores: JSON.stringify(scores),
        thread: thread.id,
      });
      log.log("Recorded.");
    });
  },
});
