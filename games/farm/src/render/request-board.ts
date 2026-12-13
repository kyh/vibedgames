import type { GameScene } from "../scenes/game-scene.ts";
import { visitHint } from "../systems/lantern-visits.ts";
import { seasonName } from "../data/calendar.ts";
import { NPCS } from "../data/npcs.ts";
import { itemName, sellValue } from "../data/items.ts";
import { store } from "../systems/store.ts";
import { REQUESTS, requestStatus, deliver } from "../systems/requests.ts";
import type { Request } from "../systems/requests.ts";
import type { Landmark } from "../world/landmarks.ts";
import { Sound } from "./audio.ts";
import "./request-board.css";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = "") => {
  const element = document.createElement(tag);
  element.className = `trail-${cls}`;
  element.textContent = text;

  return element;
};

const action = (label: string, fn: () => void) => {
  const btn = el("button", "action", label);
  btn.type = "button";
  btn.addEventListener("click", fn);

  return btn;
};

const state = (game: GameScene) => ({
  completed: game.completedRequests,
  inv: store.inv,
  tendedCrop: game.tendedCrop,
  world: game.world,
  ...game.feetTile(),
});

const statusOf = (game: GameScene, r: Request) => requestStatus(state(game), r);

const nearStop = (game: GameScene, r: Request) => {
  const { tx, ty } = game.feetTile();

  return Math.max(Math.abs(tx - r.place.x), Math.abs(ty - r.place.y)) <= 3;
};

const stamp = (g: GameScene, r: Request) =>
  g.trailSeason.progress(r.id, g.day, g.timeMin, nearStop(g, r));

const phaseOf = (g: GameScene, r: Request) => {
  const phase = statusOf(g, r).kind;

  if (phase !== "lit") {
    return phase;
  }

  return stamp(g, r).ready ? "stamp" : "lit";
};

const addSeason = (
  game: GameScene,
  request: Request,
  buttons: HTMLElement,
  task: HTMLElement,
  refresh: (award: number) => void,
) => {
  const goal = stamp(game, request);
  const page = game.trailSeason.page(game.day);

  const heading = el(
    "strong",
    "season",
    `${seasonName(game.season())} · ${page.claimed.length}/6 stamps`,
  );

  const body = el(
    "p",
    "note",
    goal.signed
      ? `✓ ${goal.title} · Signed`
      : `${goal.title} · ${goal.count}/${goal.target} — ${goal.task}`,
  );

  const visit = visitHint(request, game.day, game.npcs.isVisiting(request.id));
  task.append(heading, body, el("p", "visit", visit));

  const lesson = store.lessons.describe(
    request.author,
    request.id,
    store.npcFriendship[request.author] ?? 0,
  );

  if (lesson !== null) {
    task.append(el("p", "note", lesson));
  }

  if (page.ribbons && page.ribbons.length > 0) {
    task.append(
      el("small", "prize", `Lantern ribbons · ${page.ribbons.map(seasonName).join(" · ")}`),
    );
  }

  if (goal.signed) {
    return;
  }

  const award = page.claimed.length === 5 ? 250 : 35;
  task.append(el("small", "prize", `Sign here for ${award}g and 20 ${goal.skill} XP.`));

  if (goal.ready) {
    buttons.append(
      action("Sign book", () => {
        if (!game.trailSeason.sign(request.id, game.day, game.timeMin, nearStop(game, request))) {
          return;
        }

        store.gold += award;
        store.work.goldEarned += award;
        game.awardXP(goal.skill, 20);
        game.save();
        Sound.wake();

        if (page.claimed.length === 6) {
          game.events.emit("trail-ribbon");
        }

        refresh(award);
      }),
    );
  }
};

const renderList = (
  list: HTMLElement,
  game: GameScene,
  current: Request,
  pick: (r: Request) => void,
) => {
  list.replaceChildren();

  for (const r of REQUESTS) {
    const row = action("", () => {
      pick(r);
    });

    const phase = phaseOf(game, r);
    row.dataset.phase = phase;
    row.setAttribute("aria-pressed", String(current === r));
    const summary = el("span", "summary");

    const captions = {
      gather: NPCS[r.author].name,
      lit: "Fast travel",
      plant: NPCS[r.author].name,
      ready: "Ready to light",
      stamp: "Sign book",
      travel: "Bring offering",
    };

    summary.append(el("strong", "place", r.place.name), el("small", "by", captions[phase]));
    row.append(el("span", "lamp"), summary);
    list.append(row);
  }
};

const addLocked = (
  game: GameScene,
  request: Request,
  task: HTMLElement,
  buttons: HTMLElement,
  refresh: (amount: number, gained: number) => void,
) => {
  const status = statusOf(game, request);
  task.append(el("strong", "need", request.need), el("p", "note", request.note));
  const pay = el("strong", "pay");
  task.append(pay);

  if (status.kind !== "ready") {
    const direction = request.accepts
      ? `Deliver at ${request.place.name} for its value plus 50g.`
      : "Light the porch to collect 50g.";

    pay.textContent =
      status.kind === "travel"
        ? `Bring ${itemName(status.item)} to ${request.place.name}.`
        : direction;

    return;
  }

  const bond = Math.max(0, Math.min(25, 500 - (store.npcFriendship[request.author] ?? 0)));
  const value = status.item ? sellValue(status.item) : 0;
  pay.textContent = `Earn ${value + 50}g${bond ? ` and ${bond} friendship` : ""}`;
  buttons.append(
    action(status.label, () => {
      if (game.hasPendingClaims()) {
        pay.textContent = "Waiting for the farm to sync. Try again in a moment.";
        pay.scrollIntoView({ block: "nearest" });

        return;
      }

      const amount = deliver(state(game), request, status.item);

      if (amount) {
        store.gold += amount;
        store.work.goldEarned += amount;
        store.npcFriendship[request.author] = (store.npcFriendship[request.author] ?? 0) + bond;
        game.save();
        Sound.wake();
        game.events.emit("lantern-lit", request);
      }

      refresh(amount, bond);
    }),
  );
};

export const readyRequest = (game: GameScene) =>
  REQUESTS.find((r) => !game.completedRequests.has(r.id) && statusOf(game, r).kind === "ready") ??
  REQUESTS.find((r) => phaseOf(game, r) === "stamp");

interface BoardActions {
  map: (place: Landmark) => void;
  travel: (place: Landmark) => void;
  close: () => void;
}

const chooseRequest = (g: GameScene) => {
  const { tx, ty } = g.feetTile();

  return (
    readyRequest(g) ??
    REQUESTS.find(
      (r) => Math.hypot(tx - r.place.x, ty - r.place.y) < 5 && !g.completedRequests.has(r.id),
    ) ??
    REQUESTS.find((r) => !g.completedRequests.has(r.id)) ??
    REQUESTS[0]
  );
};

export const openRequests = (game: GameScene, root: HTMLDialogElement, actions: BoardActions) => {
  const header = el("header", "header");
  const close = action("×", actions.close);
  close.setAttribute("aria-label", "Close requests");
  const progress = el("span", "progress");
  header.append(el("h1", "title", "Lantern trail"), progress, close);
  const list = el("nav", "list");
  list.setAttribute("aria-label", "Village requests");
  const book = el("main", "book");
  const panel = el("article", "panel");
  const page = el("div", "page");
  page.tabIndex = 0;
  panel.append(page);

  const scroller = action("↓ More", () => {
    if (page.scrollTop + page.clientHeight >= page.scrollHeight - 2) {
      page.scrollTop = 0;
    } else {
      page.scrollBy(0, Math.max(40, page.clientHeight - 24));
    }
  });

  scroller.classList.add("trail-scroll");

  const measure = () => {
    scroller.hidden = page.scrollHeight <= page.clientHeight + 2;
    scroller.textContent =
      page.scrollTop + page.clientHeight >= page.scrollHeight - 2 ? "↑ Top" : "↓ More";
  };

  page.addEventListener("scroll", measure);
  const observer = new ResizeObserver(measure);
  observer.observe(page);
  root.addEventListener(
    "close",
    () => {
      observer.disconnect();
    },
    { once: true },
  );
  book.append(list, panel);
  const footer = el("footer", "footer", "Light a lantern to unlock fast travel to its stop.");
  root.setAttribute("aria-label", "Lantern trail requests");
  root.replaceChildren(header, book, footer);

  const choose = (request: Request, earned = 0, gained = 0) => {
    const status = statusOf(game, request);
    const lit = status.kind === "lit";
    progress.textContent = `${game.completedRequests.size} / ${REQUESTS.length} lit`;
    const complete = game.completedRequests.size === REQUESTS.length;

    if (complete) {
      progress.textContent = "6 / 6 complete";
      footer.textContent = "All six lanterns shine. Every stop on the trail is open.";
    }

    renderList(list, game, request, (r) => {
      choose(r);
      panel.querySelector("button")?.focus({ preventScroll: true });
    });

    const refresh = (amount = 0, bond = 0) => {
      choose(request, amount, bond);
      list.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    };

    const { name, role } = NPCS[request.author];
    const line = el("div", "author", `${name} · ${role}`);
    const letter = el("p", "letter", lit ? request.returnNote : request.letter);

    if (complete && earned) {
      letter.textContent =
        "A chain of gold runs from the farmhouse to the sea. We followed it home together. You’ll always have a place at our table. — Willow, Hazel & Finn";
    }

    const reward = earned
      ? `Lantern lit  ·  +${earned}g  ·  ${gained ? `+${gained} friendship` : "Full friendship"}`
      : "Fast travel unlocked";

    const task = el("section", "task");
    const buttons = el("div", "buttons");

    if (lit) {
      task.append(
        el("strong", "reward", reward),
        el(
          "p",
          "note",
          complete
            ? "You can now travel to every marker on the valley map."
            : "Visit this stop from anywhere in the valley using the map.",
        ),
      );
      const { tx, ty } = game.feetTile();

      if (tx !== request.place.x || ty !== request.place.y) {
        buttons.append(
          action("Travel now", () => {
            actions.travel(request.place);
          }),
        );
      }

      addSeason(game, request, buttons, task, (award) => {
        refresh();

        const result =
          award === 250
            ? `${seasonName(game.season())} complete · Ribbon earned for all lanterns`
            : "Book signed";

        page.querySelector(".trail-reward")?.replaceChildren(`${result} · +${award}g · +20 XP`);
      });
    } else {
      addLocked(game, request, task, buttons, refresh);
    }

    if (navigator.getGamepads?.().some((pad) => pad?.connected === true)) {
      buttons.append(el("small", "pad", "LB / RB scroll"));
    }

    buttons.append(
      action("Show on map", () => {
        actions.map(request.place);
      }),
    );
    page.replaceChildren(
      line,
      el("h2", "subject", complete && earned ? "The valley shines" : request.title),
      letter,
      task,
    );
    buttons.append(scroller);
    panel.replaceChildren(page, buttons);

    if (complete && earned) {
      const lights = el("div", "lights");
      lights.setAttribute("aria-hidden", "true");
      lights.dataset.phase = "lit";

      for (const r of REQUESTS) {
        const lamp = el("span", "lamp");
        lamp.title = r.place.name;
        lights.append(lamp);
      }

      page.prepend(lights);
      page.classList.add("trail-finale");
    } else {
      page.classList.remove("trail-finale");
    }

    requestAnimationFrame(measure);
    page.scrollTop = 0;
  };

  const initial = chooseRequest(game);

  if (initial) {
    choose(initial);
  }
};
