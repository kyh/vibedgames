import { bindings } from "./controls.ts";
import { icon, iconButton } from "./icons.ts";
import { heroes } from "./types.ts";
import type { Hero, Level, Mode, Player, Stage } from "./types.ts";

export const sceneNames: Record<Stage, string> = {
  dusk: "Ember City",
  moon: "Moonveil",
  summit: "Windpeak",
};

export const modes: Record<Mode, string> = {
  local: "Local Versus",
  online: "Online Duel",
  solo: "Solo Battle",
  training: "Training",
};

export const titles = {
  bao: ["Earthshaker", "Slam the ground on both sides."],
  kage: ["Night Feather", "Fire a bolt of shadow energy."],
  kiro: ["Blaze Rush", "Dash forward with a fiery punch."],
  yuna: ["Flash Flurry", "Rush in with a rapid combo."],
};

export const stageList: Stage[] = ["summit", "dusk", "moon"];
export const levels: Level[] = ["easy", "normal", "hard"];
export const modeList: Mode[] = ["solo", "local", "online", "training"];

export const home = () =>
  `<div class="title">
    <h1><img draggable="false" src="./art/logo.webp" alt="Skybreak"></h1>
    <nav aria-label="Battle modes">
      ${modeList
        .map(
          (m) => `<button type="button" class="mode" data-action="${m}">
        ${icon(m)}<span>${modes[m]}</span>${icon("right")}
      </button>`,
        )
        .join("")}
    </nav>
  </div>
  <button type="button" class="help" data-action="help">${icon("gamepad")}How to play</button>`;

export interface Setup {
  mode: Mode;
  fighters: [Hero, Hero];
  stage: Stage;
  level: Level;
  editing: Player;
}

export const tag = (mode: Mode, side: number) => {
  if (!side) {
    return "P1";
  }

  if (mode === "solo") {
    return "CPU";
  }

  if (mode === "training") {
    return "BOT";
  }

  return "P2";
};

const undo = iconButton("home", "back", "Main menu");

export const primary = (action: string, label: string) =>
  `<button type="button" class="primary" data-action="${action}">${label}${icon("right")}</button>`;

const face = (h: Hero, c: Setup) => {
  const labels = c.fighters
    .map((fighter, p) =>
      fighter === h && (p === 0 || c.mode !== "online")
        ? `<b class="tag p${p}">${tag(c.mode, p)}</b>`
        : "",
    )
    .join("");

  return `<button type="button" class="card ${c.fighters[c.editing] === h ? "chosen" : ""}" data-action="${h}" aria-label="Choose ${h}" aria-pressed="${c.fighters[c.editing] === h}">
    <span class="portrait ${h}"></span>
    <span class="tags">${labels}</span>
    <span class="name">${h}</span>
  </button>`;
};

const tab = (c: Setup, p: Player) => {
  const label =
    p === 0
      ? "Player 1"
      : { local: "Player 2", online: "Rival", solo: "CPU", training: "Dummy" }[c.mode];

  return `<button type="button" data-action="edit${p}" class="tab p${p}" aria-pressed="${c.editing === p}">${label}<span>${c.fighters[p]}</span></button>`;
};

const difficulty = (c: Setup) => {
  if (c.mode === "solo") {
    return `<div class="difficulty"><h3>CPU Level</h3><div>${levels.map((l) => `<button type="button" class="chip" aria-pressed="${c.level === l}" data-action="${l}">${l}</button>`).join("")}</div></div>`;
  }

  if (c.mode === "local") {
    return `<div class="note">Two players<br>One keyboard or two pads</div>`;
  }

  if (c.mode === "training") {
    return `<div class="note">Unlimited time<br>Press R to reset</div>`;
  }

  return `<div class="note">Private match<br>The host picks the arena</div>`;
};

export const setup = (c: Setup) => {
  const [skill, desc] = titles[c.fighters[c.editing]];

  return `<div class="top-left">${undo}<span>${modes[c.mode]}</span></div>
  <div class="setup p${c.editing}">
    <h2>Choose your fighter</h2>
    <div class="tabs">${c.mode === "online" ? "" : tab(c, 0) + tab(c, 1)}</div>
    <div class="roster">${heroes.map((h) => face(h, c)).join("")}</div>
    <div class="skill"><strong>${skill}</strong>${desc}</div>
    <div class="settings">
      <div class="arenas"><h3>Arena</h3><div>${stageList.map((s) => `<button type="button" data-action="${s}" aria-pressed="${c.stage === s}" class="stage ${s}">${sceneNames[s]}</button>`).join("")}</div></div>
      ${difficulty(c)}
      ${primary("start", { local: "Fight!", online: "Friend room", solo: "Fight!", training: "Train" }[c.mode])}
    </div>
  </div>`;
};

export const howTo = () =>
  `<div class="guide">
    <h2>How to play</h2>
    <p>Launch your rival off the stage three times. Higher damage sends a fighter farther!</p>
    <table>
      <thead><tr><th>Move</th><th>Player 1</th><th>Player 2</th><th>Gamepad</th></tr></thead>
      <tbody>${bindings.map((row) => `<tr>${row.map((key) => `<td>${key}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>
    <p>Aim strikes up or down. A gold bar means your special is ready. <strong>Up + special</strong> works once per airtime, even while recharging.</p>
    <p>On touchscreens, drag the left stick to move and aim. Use the buttons on the right to fight.</p>
  </div>${primary("close", "Got it")}`;

export const roomForm = () =>
  `<h2>Friend room</h2>
    <p>Create a room and give a friend your code.</p>
    ${primary("host", "Create room")}
    <div class="line">or</div>
    <form><input name="code" aria-label="Room code" minlength="6" maxlength="6" pattern="[a-zA-Z0-9]{6}" required placeholder="Room code" autocomplete="off" autocapitalize="characters"><button type="submit" class="chip">Join</button></form>`;

export const lobby = (code: string, guest: boolean, waiting: boolean, message: string) => {
  const back = `<button type="button" class="secondary" data-action="pick">Back to fighters</button>`;

  if (message) {
    return `<h2>Room closed</h2><p>${message}</p>${back}`;
  }

  const status = waiting ? "Room ready" : "Connecting";

  return `<h2>${guest ? "Joining room" : status}</h2>
    <div class="code">${code}${guest ? "" : iconButton("copy", "copy", "Copy room code")}</div>
    <p>${guest ? "Looking for the host…" : "Share this code with your friend. The duel starts when they join."}</p>${back}`;
};

export const pausePanel = (online: boolean) =>
  `<h2>${online ? "Match menu" : "Paused"}</h2>${online ? "<p>The duel is still in progress.</p>" : ""}
    ${primary("close", "Resume")}
    ${online ? "" : '<button type="button" class="secondary" data-action="restart">Restart</button>'}
    <button type="button" class="secondary" data-action="help">How to play</button>
    <button type="button" class="secondary" data-action="home">Main menu</button>`;

export const results = (winner: Hero | null, who: string, voted: boolean, rival: boolean) =>
  `${winner ? `<div class="medal"><span class="portrait ${winner}"></span></div><h3>${who} wins</h3>` : ""}
    <h2>${winner ?? "Draw"}</h2>
    ${rival ? "<p>Rival ready for a rematch!</p>" : ""}
    ${voted ? "<p>Waiting for your rival…</p>" : primary("rematch", "Rematch")}
    <button type="button" class="secondary" data-action="pick">Change fighters</button>
    <button type="button" class="secondary" data-action="home">Main menu</button>`;

export const playTips = (mode: Mode, pad: boolean) => {
  const row = pad
    ? [
        ["Stick", "Move"],
        ["A", "Jump"],
        ["X", "Strike"],
        ["B", "Special"],
        ["RB", "Dodge"],
        ["Up+B", "Recover"],
      ]
    : [
        ["A D", "Move"],
        ["Space", "Jump"],
        ["J", "Strike"],
        ["K", "Special"],
        ["L", "Dodge"],
        ["W+K", "Recover"],
      ];

  if (mode === "training" && !pad) {
    row.push(["R", "Reset"]);
  }

  const tips =
    mode === "local" && !pad
      ? [
          ["P1", "WASD · Space · J K L"],
          ["P2", "Arrows · Enter · 1 2 3"],
        ]
      : row;

  return `<div class="bindings">${tips.map(([key, text]) => `<span><kbd>${key}</kbd>${text}</span>`).join("")}</div>
    <div class="phone-tip">Use <strong>up + special</strong> to recover in the air</div>`;
};
