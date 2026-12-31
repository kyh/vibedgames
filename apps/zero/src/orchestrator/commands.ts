import { readSync } from "node:fs";

import type { RoleName } from "../agents.ts";
import { defineCommand } from "../cli.ts";
import { normalizeSlug, resolveWorkspace } from "../config.ts";
import { zeroHome, zeroThread } from "../env.ts";
import { log } from "../log.ts";
import { blackboard } from "../state.ts";
import { remember } from "./memory.ts";
import { hasStore, openStore } from "./store.ts";
import type { Store, Thread } from "./store.ts";
import { PASSING_SCORE, passes, SCORED } from "./verdict.ts";

const STARTABLE: readonly RoleName[] = [
  "creative",
  "designer",
  "visual",
  "artist",
  "engineer",
  "qa",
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
    ? fail("This command is for the agents Zero runs. To write to Zero, use `vgz tell <slug>`.")
    : blackboard(home).dir;
};

const withStore = (dir: string, run: (store: Store) => void) => {
  if (!hasStore(dir)) {
    fail("No orchestrator has run this game. Start it with `vgz start <slug> --orchestrator`.");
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

const startThread = (store: Store, role: string, title: string) => {
  const known = STARTABLE.find((name) => name === role);

  if (known === undefined) {
    fail(
      `--role is one of ${STARTABLE.join(", ")}. Zero publishes by itself once a build passes its playtest.`,
    );

    return;
  }

  if (title.trim() === "") {
    fail("Give the thread a short --title.");
  }

  const goal = textFrom("", "the goal");
  const id = store.addThread({ goal, role: known, title: title.trim() });

  log.log(`Started t${id}. Zero runs it as soon as there is room.`);
};

const refusePublisher = (thread: Thread | null) => {
  if (thread?.role === "shipper") {
    fail("That thread only publishes one build, and Zero's own checks decide when.");
  }
};

const sendTo = (store: Store, thread: Thread) => {
  refusePublisher(thread);
  store.addMessage({ author: "zero", body: textFrom("", "the message"), thread: thread.id });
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
        startThread(store, args.option("role"), args.option("title"));

        return;
      }

      const thread = threadFrom(store, args.positional("id"));

      switch (action) {
        case "send": {
          sendTo(store, thread);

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

const scoreOption = (part: string) =>
  ({ default: "", description: `Score for ${part}, 1 to 5.`, type: "string" }) as const;

const wholeNumber = (name: string, raw: string, min: number, max: number) => {
  const value = Number(raw);

  return raw.trim() !== "" && Number.isInteger(value) && value >= min && value <= max
    ? value
    : fail(`--${name} takes a whole number from ${min} to ${max}.`);
};

export const verdictCommand = defineCommand({
  args: {
    blockers: {
      default: "",
      description: "How many blocker and major issues are open.",
      type: "string",
    },
    core: scoreOption("the main mechanic"),
    feel: scoreOption("game feel"),
    look: scoreOption("the image"),
    reason: { default: "", description: "What holds it back most.", type: "string" },
    sound: scoreOption("sound"),
    stability: scoreOption("stability"),
    start: scoreOption("the first 30 seconds"),
  },
  meta: { description: "For the playtester: score the build it played.", name: "verdict" },
  run: (args) => {
    withStore(agentHome(), (store) => {
      const thread = store.thread(zeroThread());

      if (thread?.role !== "qa") {
        fail("Only a playtest thread scores a build.");

        return;
      }

      const scores = {
        core: wholeNumber("core", args.option("core"), 1, 5),
        feel: wholeNumber("feel", args.option("feel"), 1, 5),
        look: wholeNumber("look", args.option("look"), 1, 5),
        sound: wholeNumber("sound", args.option("sound"), 1, 5),
        stability: wholeNumber("stability", args.option("stability"), 1, 5),
        start: wholeNumber("start", args.option("start"), 1, 5),
      };

      const blockers = wholeNumber("blockers", args.option("blockers"), 0, 999);
      const passed = passes(scores, blockers);

      store.addVerdict({
        blockers,
        build: thread.build,
        passed: passed ? 1 : 0,
        reason: textFrom(args.option("reason"), "a --reason"),
        scores: JSON.stringify(scores),
        thread: thread.id,
      });
      log.log(
        passed
          ? "Recorded: this build passes."
          : `Recorded: this build does not pass. It needs ${PASSING_SCORE} or more in ${SCORED.join(", ")}, and no blockers.`,
      );
    });
  },
});

export const tellCommand = defineCommand({
  args: {
    dir: { description: "Game directory (if you set --dir on start).", type: "string" },
    slug: { description: "Game slug.", required: true, type: "positional" },
    text: { description: "What to say, or on stdin.", required: false, type: "positional" },
    thread: {
      default: "",
      description: "A thread's number, to write to that agent and not to Zero.",
      type: "string",
    },
  },
  meta: {
    description: "Write to a game's orchestrator, or with --thread to one of its agents.",
    name: "tell",
  },
  run: (args) => {
    const slug = normalizeSlug(args.positional("slug")) ?? fail("That is not a game's slug.");

    withStore(blackboard(resolveWorkspace(slug, args.option("dir"))).dir, (store) => {
      const to = args.option("thread") === "" ? null : threadFrom(store, args.option("thread"));

      refusePublisher(to);

      const thread = to?.id ?? 0;

      store.addMessage({
        author: "user",
        body: textFrom(args.positional("text"), "the message"),
        thread,
      });
      log.success(
        thread === 0 ? `Zero reads this next, while "${slug}" is running.` : `Sent to t${thread}.`,
      );
    });
  },
});
