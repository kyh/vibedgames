import { bindings, keyLabel } from "./keyboard.ts";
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
  training: "Practice lab",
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

const choices = [
  {
    action: "solo",
    glyph: "solo",
    title: "Solo battle",
    tip: "Choose a rival and fight a single match.",
  },
  {
    action: "local",
    glyph: "local",
    title: "Local versus",
    tip: "Play side by side on one keyboard or two controllers.",
  },
  {
    action: "online",
    glyph: "online",
    title: "Online duel",
    tip: "Find a player or start a private match with a friend.",
  },
  {
    action: "arcade",
    glyph: "crown",
    title: "Arcade run",
    tip: "Beat three rivals in a row to claim the summit.",
  },
  {
    action: "blitz",
    glyph: "bolt",
    title: "Daily Blitz",
    tip: "One life, 80% damage. Set today’s fastest time.",
  },
  {
    action: "training",
    glyph: "training",
    title: "Practice lab",
    tip: "Try new moves, slow time or learn with guided drills.",
  },
] as const;

export const home = () =>
  `<div class="title">
    <h1><img draggable="false" src="./art/logo.webp" alt="Skybreak"></h1>
    <nav aria-label="Battle modes">
      ${choices
        .map(
          ({
            action,
            title,
            glyph,
            tip,
          }) => `<button type="button" class="mode" data-action="${action}" data-tip="${tip}">
        ${icon(glyph)}<span>${title}</span>${icon("right")}
      </button>`,
        )
        .join("")}
    </nav>
    <p id="description">${choices[0].tip}</p>
  </div>
  <footer>
    <button type="button" class="help" data-action="learn">${icon("training")}Learn to play</button>
    <button type="button" class="help" data-action="help">${icon("gamepad")}Moves</button>
    <button type="button" class="help" data-action="keys">${icon("keyboard")}Keyboard</button>
    <a class="help" href="./index.html${location.search}">Rift 3D</a>
    <span id="demo-label"><i></i> Exhibition <b>Kiro vs Bao</b></span>
  </footer>`;

export interface Setup {
  mode: Mode;
  fighters: [Hero, Hero];
  stage: Stage;
  level: Level;
  editing: Player;
  arcade: boolean;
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
      fighter === h && (p === 0 || (c.mode !== "online" && !c.arcade))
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
  if (c.arcade) {
    return '<div class="note">Three stages<br>Easy to hard</div>';
  }

  if (c.mode === "solo") {
    return `<div class="difficulty"><h3>CPU Level</h3><div>${levels.map((l) => `<button type="button" class="chip" aria-pressed="${c.level === l}" data-action="${l}">${l}</button>`).join("")}</div></div>`;
  }

  if (c.mode === "local") {
    return `<div class="note">Two players<br>One keyboard or two pads</div>`;
  }

  if (c.mode === "training") {
    return `<div class="note">Unlimited lives<br>Adjust speed and rival</div>`;
  }

  return `<div class="note">Quick match<br>or private room</div>`;
};

export const setup = (c: Setup) => {
  const [skill, desc] = titles[c.fighters[c.editing]];

  return `<div class="top-left">${undo}<span>${c.arcade ? "Arcade run" : modes[c.mode]}</span></div>
  <div class="setup p${c.editing}">
    <h2>Choose your fighter</h2>
    <div class="tabs">${c.mode === "online" || c.arcade ? "" : tab(c, 0) + tab(c, 1)}</div>
    <div class="roster">${heroes.map((h) => face(h, c)).join("")}</div>
    <div class="skill"><strong>${skill}</strong>${desc}</div>
    <div class="settings">
      <div class="arenas"><h3>Arena</h3><div>${stageList.map((s) => `<button type="button" data-action="${s}" aria-pressed="${c.stage === s}" class="stage ${s}">${sceneNames[s]}</button>`).join("")}</div></div>
      ${difficulty(c)}
      ${primary("start", c.arcade ? "Start run" : { local: "Fight!", online: "Play online", solo: "Fight!", training: "Practice" }[c.mode])}
    </div>
  </div>`;
};

export const howTo = () =>
  `<div class="guide">
    <h2>How to play</h2>
    <p>Launch your rival off the stage three times. Higher damage sends a fighter farther!</p>
    <table>
      <thead><tr><th>Move</th><th>Player 1</th><th>Player 2</th><th>Gamepad</th></tr></thead>
      <tbody>${bindings()
        .map((row) => `<tr>${row.map((key) => `<td>${key}</td>`).join("")}</tr>`)
        .join("")}</tbody>
    </table>
    <p>Tap jump for a short hop. Aim strikes and smashes up or down. Use <strong>up + special</strong> to recover, even when the gold bar is empty.</p>
    <p>Hold shield to block. Move as you shield to roll. Grab beats shield. At high damage, a smash can finish the fight.</p>
  </div>${primary("close", "Got it")}`;

export const roomForm = () =>
  `<h2>Online duel</h2>
    ${primary("quick", "Quick match")}
    <p>Find an opponent for a casual 1v1.</p>
    <div class="line">Play with a friend</div>
    <button class="secondary" type="button" data-action="host">Create room</button>
    <form><input name="code" aria-label="Room code" minlength="6" maxlength="6" pattern="[a-zA-Z0-9]{6}" required placeholder="Room code" autocomplete="off" autocapitalize="characters"><button type="submit" class="chip">Join</button></form>`;

export const searching = (error = false) =>
  `<h2>${error ? "Search unavailable" : "Finding a rival"}</h2>
 <p>${error ? "Check your connection and make sure online play is enabled." : "Waiting for another player. Your duel will start automatically."}</p>
 ${error ? primary("quick", "Retry") : '<div class="queue-pulse" aria-hidden="true"></div>'}
 <button class="secondary" data-action="pick" type="button">${error ? "Back to fighters" : "Cancel"}</button>`;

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

const local = (p: Player) =>
  [
    keyLabel("left", p),
    keyLabel("right", p),
    keyLabel("jump", p),
    keyLabel("attack", p),
    keyLabel("special", p),
    keyLabel("shield", p),
    keyLabel("grab", p),
    keyLabel("smash", p),
  ].join(" ");

export const playTips = (mode: Mode, pad: boolean) => {
  const row = pad
    ? [
        ["Stick", "Move"],
        ["A", "Jump"],
        ["X", "Strike"],
        ["B", "Special"],
        ["Y", "Smash"],
        ["RT", "Shield"],
        ["LB", "Grab"],
      ]
    : [
        [`${keyLabel("left")} ${keyLabel("right")}`, "Move"],
        [keyLabel("jump"), "Jump"],
        [keyLabel("attack"), "Strike"],
        [keyLabel("special"), "Special"],
        [keyLabel("smash"), "Smash"],
        [keyLabel("shield"), "Shield"],
        [keyLabel("grab"), "Grab"],
      ];

  const tips =
    mode === "local" && !pad
      ? [
          ["P1", local(0)],
          ["P2", local(1)],
        ]
      : row;

  return `<div class="bindings">${tips.map(([key, text]) => `<span><kbd>${key}</kbd>${text}</span>`).join("")}</div>
    <div class="phone-tip">Use <strong>up + special</strong> to recover in the air</div>`;
};
