import { isOfflineRequested } from "@vibedgames/multiplayer";
import { installOffline } from "./offline.ts";
import { RiftRoom } from "./room.ts";
import { connect } from "./session.ts";
import type { Engine } from "./session.ts";
import "./rift.css";
import "./duel.css";
import { roster } from "./roster.ts";

const element = (id: string) => {
  const node = document.querySelector(`#${id}`);

  if (!(node instanceof HTMLElement)) {
    throw new TypeError(`Missing Rift control ${id}`);
  }

  return node;
};

const dialog = element("duel-room");
const arena = element("duel-map");
const image = element("duel-scene");
const code = element("duel-code");
const again = element("again");

if (
  !(dialog instanceof HTMLDialogElement) ||
  !(arena instanceof HTMLSelectElement) ||
  !(image instanceof HTMLImageElement) ||
  !(code instanceof HTMLInputElement) ||
  !(again instanceof HTMLButtonElement)
) {
  throw new TypeError("Invalid duel controls");
}

for (const key of ["keydown", "keyup"]) {
  window.addEventListener(
    key,
    (event) => {
      if (dialog.open) {
        event.stopImmediatePropagation();
      }
    },
    true,
  );
}

declare global {
  var skybreakRift: Engine;
}

const path = new URL("engine/main.js", document.baseURI).href;

await import(
  /* @vite-ignore */
  path
);

const client = globalThis.skybreakRift;
const shell = element("shell");
const picks = element("duel-picks");
const status = element("duel-status");
const share = element("duel-share");
const pin = element("duel-pin");
const notice = element("duel-notice");
const close = element("duel-close");
const copy = element("duel-copy");
const options = element("duel-options");
const choice = { fighter: "bolt" };

for (const id of roster) {
  const button = document.createElement("button");
  const portrait = document.createElement("img");
  const name = document.createElement("span");
  portrait.src = `./assets/cast/${id}.jpg`;
  portrait.alt = "";
  name.textContent = id;
  button.dataset.fighter = id;
  button.setAttribute("aria-pressed", String(choice.fighter === id));
  button.append(portrait, name);
  button.addEventListener("click", () => {
    picks.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
    choice.fighter = id;
    button.setAttribute("aria-pressed", "true");
  });

  picks.append(button);
}

for (let stage = 2; stage <= 9; stage += 1) {
  arena.add(new Option(client.stages[stage]?.name, String(stage)));
}

const preview = () => {
  image.src = `./assets/stages/${arena.value}.jpg`;
};

arena.addEventListener("change", preview);

preview();

let active: AbortController | null = null;
let room: RiftRoom | null = null;
let playing = false;

const reset = () => {
  if (playing) {
    client.release();
  }

  active?.abort();
  active = null;
  room = null;
  playing = false;
  share.hidden = true;
  notice.hidden = true;
  close.textContent = "Back";
  options.hidden = false;
  again.disabled = false;

  for (const button of picks.querySelectorAll("button")) {
    button.disabled = false;
  }
};

const lobby = (message = "") => {
  reset();
  status.textContent = message;

  if (!dialog.open) {
    dialog.showModal();
  }
};

const leave = () => {
  reset();
  dialog.close();
};

dialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  leave();
});

close.addEventListener("click", leave);

const copyCode = async () => {
  try {
    await navigator.clipboard.writeText(pin.textContent);
    copy.textContent = "Copied";
  } catch {
    window.getSelection()?.selectAllChildren(pin);
    copy.textContent = "Select code";
  }
};

copy.addEventListener("click", () => {
  void copyCode();
});

const lost = (message: string) => {
  if (playing) {
    element("quit").click();
  }

  lobby(message);
};

const follow = (duel: RiftRoom, signal: AbortSignal) => {
  let round = 0;
  let hooks: ReturnType<typeof connect> | null = null;

  const fail = (message: string) => {
    if (!signal.aborted) {
      lost(message);
    }
  };

  const prepare = async (match: NonNullable<RiftRoom["match"]>) => {
    try {
      await client.bring(match.fighters);

      if (!signal.aborted) {
        hooks = connect(duel, client.rollback(match, duel.side), fail);
        duel.ready();
        status.textContent = "Waiting for your rival to load…";
      }
    } catch {
      fail("Couldn't load the fighters. Please try again.");
    }
  };

  const waitingRoom = () => {
    if (duel.code !== "" && share.hidden === true) {
      share.hidden = false;
      pin.textContent = duel.code;
    }

    const waiting = duel.code
      ? `Waiting for a friend · ${arena.selectedOptions[0]?.text ?? "Arena"}`
      : "Looking for a rival…";

    if (status.textContent !== waiting) {
      status.textContent = waiting;
    }
  };

  const poll = () => {
    duel.poll();
    const { match, reconnecting } = duel;
    notice.hidden = !reconnecting || dialog.open;

    if (duel.status === "error") {
      fail(duel.message);
    } else if (reconnecting) {
      status.textContent = "Reconnecting…";
    } else if (duel.status === "waiting") {
      waitingRoom();
    } else if (match && duel.status === "preparing" && match.round !== round) {
      ({ round } = match);
      share.hidden = true;
      status.textContent = `Loading ${match.fighters.join(" vs ")}…`;
      void prepare(match);
    } else if (match && duel.status === "playing" && hooks) {
      dialog.close();
      playing = true;
      client.begin(match, duel.side, hooks);
      hooks = null;
    } else if (duel.status === "finished" && shell.dataset.on === "results") {
      const action = duel.rivalVoted ? "Accept rematch" : "Rematch";
      const label = duel.voted ? "Waiting for rival…" : action;

      if (again.textContent !== label) {
        again.textContent = label;
      }
    }
  };

  const timer = window.setInterval(poll, 1000 / 30);
  signal.addEventListener(
    "abort",
    () => {
      clearInterval(timer);
    },
    { once: true },
  );
};

const search = async (kind: "quick" | "join" | "create") => {
  if (active) {
    return;
  }

  active = new AbortController();
  const { signal } = active;
  close.textContent = "Cancel";
  options.hidden = true;
  copy.textContent = "Copy";

  for (const button of picks.querySelectorAll("button")) {
    button.disabled = true;
  }

  close.focus();
  status.textContent = "Connecting…";

  try {
    const duel = await RiftRoom.open(
      { kind, fighter: choice.fighter, stage: Number(arena.value), code: code.value },
      signal,
    );

    if (!signal.aborted) {
      room = duel;
      follow(duel, signal);
    }
  } catch (error) {
    if (!signal.aborted) {
      lobby(error instanceof Error ? error.message : "Couldn't connect. Please try again.");
    }
  }
};

const duelButton = element("duel");

const openDuel = async () => {
  await client.before();
  lobby();
};

duelButton.addEventListener("click", () => {
  void openDuel();
});

if (isOfflineRequested()) {
  duelButton.hidden = true;
  duelButton.classList.remove("cur");
  element("online").classList.add("cur");
  element("menuhint").textContent = "One stock each. Start at 80% and race the clock.";
}

element("classic").addEventListener("click", () => {
  location.assign(`./classic.html${location.search}`);
});

element("duel-create").addEventListener("click", () => {
  void search("create");
});

element("duel-quick").addEventListener("click", () => {
  void search("quick");
});

element("duel-form").addEventListener("submit", (event) => {
  event.preventDefault();
  void search("join");
});

again.addEventListener(
  "click",
  (event) => {
    if (room && playing) {
      event.stopImmediatePropagation();
      room.rematch();
      again.disabled = true;
      again.textContent = "Waiting for rival…";
    }
  },
  true,
);

new MutationObserver(() => {
  if (!playing) {
    return;
  }

  if (shell.dataset.on === "title") {
    reset();
  } else if (shell.dataset.on === "results") {
    again.hidden = false;
    again.disabled = false;
    element("tomenu").hidden = true;
    element("rewatch").hidden = true;
  }
}).observe(shell, { attributeFilter: ["data-on"] });

window.addEventListener("pagehide", leave);

installOffline(client);
