import type { Removal } from "@vibedgames/multiplayer";

import { RULES, isBot, standings } from "./rules.ts";
import type { Fighter, MatchState } from "./rules.ts";

export interface HudView {
  match: MatchState | null;
  me: string;
  /** The server clock, ms. */
  now: number;
  status: string;
  title: boolean;
  /** Puts a player out of the match, or null while this player may not. */
  remove: ((id: string, ban: boolean) => void) | null;
  callsign: (id: string) => string;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));

  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const phaseLine = (m: MatchState, callsign: (id: string) => string) => {
  if (m.phase === "warmup") {
    return "Warmup · waiting for another player";
  }

  if (m.phase === "over") {
    return `${callsign(m.champ)} takes it`;
  }

  return `Deathmatch · first to ${RULES.kills}`;
};

const statusLine = (status: string) => {
  if (status === "connecting") {
    return "Finding a match";
  }

  return status === "offline" ? "Offline · warmup" : "";
};

const el = (tag: string, cls: string, text = "") => {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;

  return node;
};

const killRow = (
  m: MatchState,
  view: HudView,
  ranks: readonly [string, Fighter][],
  left: string,
) => {
  const mine = m.roster.get(view.me)?.kills ?? 0;
  const leading = ranks[0]?.[0] === view.me;
  const lead = ranks.find(([id]) => id !== view.me);
  const you = el("div", "mx-team t0");
  you.append(el("b", "", "You"), el("span", "", leading ? "leading" : "kills"));
  const them = el("div", "mx-team t1");
  them.append(
    el("b", "", lead ? view.callsign(lead[0]) : "—"),
    el("span", "", leading ? "2nd" : "leader"),
  );
  const mid = el("div", "mx-mid");
  mid.append(
    el("strong", "", `${mine}`),
    el("em", "", left || "—"),
    el("strong", "", `${lead?.[1].kills ?? 0}`),
  );
  const row = el("div", "mx-row");
  row.append(you, mid, them);

  return row;
};

const button = (text: string, label: string, act: () => void) => {
  const node = document.createElement("button");
  node.className = "btn small";
  node.type = "button";
  node.textContent = text;
  node.setAttribute("aria-label", label);
  node.addEventListener("click", act);

  return node;
};

export class MatchHud {
  private bar: HTMLElement | null = null;
  private board: HTMLElement | null = null;
  private readonly admin = el("div", "mx-admin");
  private drawnAdmin = "";
  private out: HTMLElement | null = null;
  private drawnBar = "";
  private drawnBoard = "";
  private boardOpen = false;

  mount() {
    const ui = document.querySelector("#ui");

    if (!ui) {
      return;
    }

    this.bar = el("div", "mx");
    this.bar.setAttribute("aria-live", "polite");
    this.board = el("div", "mx-board");
    this.board.setAttribute("role", "dialog");
    this.board.setAttribute("aria-label", "Scoreboard");
    ui.append(this.bar, this.board);

    const toggle = (open: boolean) => (event: KeyboardEvent) => {
      if (event.code !== "Tab") {
        return;
      }

      event.preventDefault();
      this.boardOpen = open;
    };

    addEventListener("keydown", toggle(true));
    addEventListener("keyup", toggle(false));
  }

  update(view: HudView) {
    this.drawBar(view);
    this.drawBoard(view);
    this.drawAdmin(view);
  }

  /** The host put this player out: say so, over everything, with a way on. */
  removed(removal: Removal | null) {
    const ui = document.querySelector("#ui");

    if (this.out !== null || ui === null) {
      return;
    }

    const card = el("div", "m-card");
    card.append(
      el("div", "m-k", removal?.banned === true ? "Banned from this match" : "Out of this match"),
      el("h2", "m-h", "Removed"),
      el("p", "m-line", removal?.reason ?? "The host removed you."),
    );
    const actions = el("div", "m-actions col");

    const next = button("Find another match", "Find another match", () => {
      const url = new URL(location.href);
      url.searchParams.delete("room");
      location.assign(url);
    });

    next.className = "btn primary";
    actions.append(next);
    card.append(actions);
    this.out = el("div", "mx-out");
    this.out.setAttribute("role", "alertdialog");
    this.out.setAttribute("aria-label", "Removed from the match");
    this.out.append(card);
    ui.append(this.out);
    document.exitPointerLock();
    next.focus();
  }

  private drawAdmin(view: HudView) {
    const { remove } = view;

    const ids =
      remove === null
        ? []
        : [...(view.match?.roster.keys() ?? [])].filter((id) => id !== view.me && !isBot(id));

    const key = ids.join(",");

    if (key === this.drawnAdmin) {
      return;
    }

    this.drawnAdmin = key;
    document.querySelector('.menu [data-s="paused"]')?.append(this.admin);
    this.admin.replaceChildren();

    if (remove === null || ids.length === 0) {
      return;
    }

    this.admin.append(el("h3", "", "Players"));

    for (const id of ids) {
      const name = view.callsign(id);
      const row = el("div", "mx-admin-row");
      row.append(
        el("b", "", name),
        button("Kick", `Kick ${name}`, () => {
          remove(id, false);
        }),
        button("Ban", `Ban ${name}`, () => {
          remove(id, true);
        }),
      );
      this.admin.append(row);
    }
  }

  private drawBar(view: HudView) {
    const { bar } = this;

    if (!bar) {
      return;
    }

    const m = view.match;
    const left = m && m.ends > 0 && m.phase !== "warmup" ? clock(m.ends - view.now) : "";
    const status = statusLine(view.status);
    const ranks = m ? standings(m) : [];
    const order = ranks.map(([id, f]) => `${id}:${f.kills}`).join(",");

    const key = m
      ? `${m.phase}|${m.round}|${left}|${order}|${m.champ}|${view.title ? 1 : 0}`
      : `${status}|${view.title ? 1 : 0}`;

    if (key === this.drawnBar) {
      return;
    }

    this.drawnBar = key;
    bar.classList.toggle("on", !view.title && (m !== null || status !== ""));
    bar.replaceChildren();

    if (!m) {
      bar.append(el("div", "mx-line", status));

      return;
    }

    bar.append(killRow(m, view, ranks, left), el("div", "mx-line", phaseLine(m, view.callsign)));
  }

  private drawBoard(view: HudView) {
    const { board } = this;
    const m = view.match;

    if (!board) {
      return;
    }

    const open = this.boardOpen && Boolean(m) && !view.title;

    const rows =
      m && open
        ? [...m.roster]
            .map(([id, f]) => `${id}:${f.alive ? 1 : 0}:${f.kills}:${f.deaths}`)
            .join(",")
        : "";

    const key = `${open ? 1 : 0}|${rows}`;

    if (key === this.drawnBoard) {
      return;
    }

    this.drawnBoard = key;
    board.classList.toggle("on", open);
    board.replaceChildren();

    if (!m || !open) {
      return;
    }

    const col = el("section", "mx-col");
    col.append(el("h3", "", "Deathmatch"));

    for (const [id, f] of standings(m)) {
      const row = el("div", `mx-player${f.alive ? "" : " dead"}${id === view.me ? " me" : ""}`);
      row.append(
        el("b", "", view.callsign(id)),
        el("span", "", `${f.kills}`),
        el("span", "", `${f.deaths}`),
      );
      col.append(row);
    }

    board.append(col);
  }
}
