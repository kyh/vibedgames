import type Phaser from "phaser";
import { Scene, Scenes } from "phaser";
import { notifyGameStarted, watchControlContext } from "@repo/embed";
import { PhysicalGamepad } from "@vibedgames/gamepad/phaser";
import { sfx } from "../audio/sfx.ts";
import { BASE_H, BASE_W, GUESSED_VIEW, HERO_ORIGIN_Y } from "../config.ts";
import { firstFrame } from "../data/animations.ts";
import { HERO_ORDER, HEROES } from "../data/heroes.ts";
import {
  buyUpgrade,
  isUnlocked,
  loadBestScore,
  loadMeta,
  unlockHero,
  UPGRADES,
  whyNot,
} from "../data/meta.ts";
import type { MetaState } from "../data/meta.ts";
import { HubView } from "../hub/hub-view.ts";
import { parseRoomCode, partyLink } from "../hub/party-link.ts";
import { isCoarse } from "../sys/screen.ts";
import { HELD_UPRIGHT, keepHero, keptHero } from "../sys/upright.ts";
import type { HeroName } from "../data/animations.ts";

const PETALS = 34;
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const randomCode = () => {
  let code = "";

  for (let i = 0; i < 4; i += 1) {
    code += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
  }

  return code;
};

/** Screen-space hub: the DOM (HubView) lays out and takes input, Phaser draws
 * the hero sprites over it. Only this scene resizes the game; the expedition
 * keeps its baked BASE_W/H camera. */
interface SelectEntry {
  /** Back from a run that ended, so the same room starts a new one. */
  fell?: boolean;
  roomFull?: boolean;
}

export class SelectScene extends Scene {
  private index = 0;
  private sprites: Phaser.GameObjects.Sprite[] = [];
  private showcase: Phaser.GameObjects.Sprite | null = null;
  private backdrop: Phaser.GameObjects.Image | null = null;
  private shade: Phaser.GameObjects.Rectangle | null = null;
  private petals: { petal: Phaser.GameObjects.Rectangle; seed: number }[] = [];
  private grain = 1;
  private view: HubView | null = null;
  private meta: MetaState = { bestNight: 0, runs: 0, shards: 0, unlocked: [], upgrades: {} };
  private net: "off" | "coop" | "vs" = "off";
  private code = "";
  private shopOpen = false;
  private shopIndex = 0;
  private pad: PhysicalGamepad | null = null;
  private fell = false;
  private fellRoom: { code: string; mode: "coop" | "vs" } | null = null;
  private roomFull = false;
  private k = 1;
  private plate: Phaser.GameObjects.Rectangle | null = null;
  private kept: string | null = null;
  private stay: (() => void) | null = null;

  constructor() {
    super("select");
  }

  init(data: SelectEntry | undefined) {
    this.fell = data?.fell === true;
    this.roomFull = data?.roomFull === true;
    this.sys.settings.data = {};
    this.kept = keptHero();
  }

  create() {
    this.meta = loadMeta();
    this.sprites = [];
    this.shopOpen = false;
    this.shopIndex = 0;
    const search = new URLSearchParams(location.search);
    const code = parseRoomCode(search.get("party") ?? "");
    this.code = code ?? "";
    this.net = "off";

    if (code !== null && code !== "") {
      this.net = search.get("mode") === "vs" ? "vs" : "coop";
    }

    this.fellRoom = this.fell && this.net !== "off" ? { code: this.code, mode: this.net } : null;
    this.syncRoomUrl();
    this.backdrop = this.add.image(0, 0, "env:title").setOrigin(0.5, 1);
    this.shade = this.add.rectangle(0, 0, 1, 1, 0x05_07_0b, 0.18).setOrigin(0);
    this.petals = Array.from({ length: PETALS }, (_, i) => {
      const petal = this.add.rectangle(0, 0, 1, 1, i % 3 === 0 ? 0x34_e5_c8 : 0xe8_3f_a0);

      return { petal, seed: Math.random() };
    });

    this.plate = this.add.rectangle(0, 0, 1, 1, 0x07_0b_13, 0.8).setOrigin(0);

    for (const name of HERO_ORDER) {
      const sprite = this.add
        .sprite(0, 0, name, firstFrame(this, name))
        .setOrigin(0.5, HERO_ORIGIN_Y);

      sprite.play(`${name}:idle`);
      this.sprites.push(sprite);
    }

    this.showcase = this.add
      .sprite(0, 0, "axion", firstFrame(this, "axion"))
      .setOrigin(0.5, HERO_ORIGIN_Y);
    this.view = new HubView({
      forge: () => {
        this.toggleShop();
      },
      go: () => {
        this.go();
      },
      hero: (index) => {
        this.pickHero(index);
      },
      join: (room) => {
        this.joinRoom(room);
      },
      layout: this.layout,
      mode: (mode) => {
        this.toggleNet(mode);
      },
      offer: (index) => {
        this.pickUpgrade(index);
      },
    });
    this.pad = new PhysicalGamepad();
    this.pad.update();
    const kb = this.input.keyboard;
    kb?.on("keydown", this.keyDown);

    const unwatch = watchControlContext(() => {
      this.refresh();
    });

    window.addEventListener("resize", this.layout);
    window.addEventListener("storage", this.recount);
    this.events.once(Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener("resize", this.layout);
      window.removeEventListener("storage", this.recount);
      this.stay?.();
      unwatch();
      kb?.off("keydown", this.keyDown);
      this.pad?.destroy();
      this.pad = null;
      this.view?.destroy();
      this.view = null;
      this.scale.setGameSize(BASE_W, BASE_H);
    });
    this.refresh();

    if (this.roomFull) {
      this.view.announce("Room full. Join another code or play Solo.");
    }

    const kept = HERO_ORDER.map(String).indexOf(this.kept ?? "");

    if (kept !== -1 && !this.roomFull) {
      this.index = kept;
      this.confirm();
    }
  }

  private layRoster(view: HubView) {
    const first = view.heroes[0]?.getBoundingClientRect();
    const last = view.heroes.at(-1)?.getBoundingClientRect();
    const { top } = view.title.getBoundingClientRect();

    if (first && last) {
      this.plate
        ?.setPosition((first.left - 8) * this.k, (top - 4) * this.k)
        .setDisplaySize((last.right - first.left + 16) * this.k, (last.bottom - top + 8) * this.k);
    }

    for (const [index, sprite] of this.sprites.entries()) {
      const node = view.heroes[index];
      const name = HERO_ORDER[index];

      if (!node || !name) {
        continue;
      }

      const rect = node.getBoundingClientRect();
      const art = node.querySelector(".lf-hub-art")?.getBoundingClientRect();

      if (!art) {
        continue;
      }

      const selected = index === this.index;
      const scale = Math.min(rect.width / 32, art.height / 34, 2.4) * this.k;
      const x = (rect.left + rect.width / 2) * this.k;
      const y = (art.bottom - 5) * this.k;
      const locked = !isUnlocked(this.meta, name);
      sprite
        .setPosition(x, y)
        .setScale(scale)
        .setVisible(rect.bottom > 0 && art.top < window.innerHeight);
      let alpha = 0.9;

      if (selected) {
        alpha = 1;
      } else if (locked) {
        alpha = 0.68;
      }

      sprite.setAlpha(alpha);
      sprite.setTint(locked ? 0xaa_b2_c0 : 0xff_ff_ff);
    }
  }

  private readonly layout = () => {
    const { view } = this;

    if (!view) {
      return;
    }

    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.k = Math.min(1, 720 / h);
    const rw = Math.round(w * this.k);
    const rh = Math.round(h * this.k);

    if (this.scale.width !== rw || this.scale.height !== rh) {
      this.scale.setGameSize(rw, rh);
    }

    const { backdrop } = this;

    if (backdrop) {
      this.grain = Math.max(1, Math.ceil(Math.max(rw / backdrop.width, rh / backdrop.height)));
      backdrop.setPosition(Math.round(rw / 2), rh).setScale(this.grain);
    }

    this.shade?.setDisplaySize(rw, rh);
    this.layRoster(view);

    const hero = HERO_ORDER[this.index] ?? "axion";
    const stage = view.showcase.getBoundingClientRect();
    const scale = Math.min(stage.width / 58, stage.height / 38, 8) * this.k;
    const visible = stage.bottom > 0 && stage.top < h;
    this.showcase
      ?.setPosition((stage.left + stage.width / 2) * this.k, (stage.bottom - 22) * this.k)
      .setScale(scale)
      .setAlpha(isUnlocked(this.meta, hero) ? 1 : 0.65)
      .setVisible(visible)
      .play(`${hero}:idle`, true);
  };

  private drift() {
    const { height, width } = this.scale;
    const now = this.time.now / 1000;

    for (const { petal, seed } of this.petals) {
      const pace = 14 + seed * 26;
      const x = width - ((seed * 7919 + now * pace * this.grain) % (width + 20));
      const fall = (seed * 104_729 + now * pace * 0.5 * this.grain) % (height + 20);
      const g = this.grain;
      petal
        .setPosition(
          Math.round((x + Math.sin(now + seed * 9) * 8 * g) / g) * g,
          Math.round(fall / g) * g,
        )
        .setDisplaySize(g * (seed < 0.5 ? 2 : 1), g)
        .setAlpha(0.35 + seed * 0.5);
    }
  }

  update() {
    this.pad?.update();
    this.drift();

    if (this.view?.blocksGameInput() === true) {
      return;
    }

    if (this.pad?.justPressed("left") === true) {
      this.move(-1);
    }

    if (this.pad?.justPressed("right") === true) {
      this.move(1);
    }

    if (this.shopOpen) {
      if (this.pad?.justPressed("up") === true) {
        this.move(-1);
      }

      if (this.pad?.justPressed("down") === true) {
        this.move(1);
      }
    }

    if (this.pad?.justPressed("a") === true) {
      this.confirm();
    }
  }

  private readonly keyDown = (event: KeyboardEvent) => {
    if (event.repeat || this.view?.blocksGameInput() === true) {
      return;
    }

    if (
      event.target instanceof Element &&
      event.target.closest("button, summary") &&
      (event.key === "Enter" || event.key === " ")
    ) {
      return;
    }

    if (event.code.startsWith("Arrow") || event.code === "Space") {
      event.preventDefault();
    }

    sfx.unlock();
    this.keyActions.get(event.code)?.();
  };

  private readonly keyActions = new Map<string, () => void>(
    Object.entries({
      ArrowDown: () => {
        this.shopMove(1);
      },
      ArrowLeft: () => {
        this.move(-1);
      },
      ArrowRight: () => {
        this.move(1);
      },
      ArrowUp: () => {
        this.shopMove(-1);
      },
      Enter: () => {
        this.confirm();
      },
      Escape: () => {
        if (this.shopOpen) {
          this.toggleShop();
        }
      },
      KeyA: () => {
        this.move(-1);
      },
      KeyC: () => {
        this.toggleNet("coop");
      },
      KeyD: () => {
        this.move(1);
      },
      KeyJ: () => {
        this.confirm();
      },
      KeyM: () => {
        this.toggleShop();
      },
      KeyS: () => {
        this.shopMove(1);
      },
      KeyU: () => {
        this.buyUnlock();
      },
      KeyV: () => {
        this.toggleNet("vs");
      },
      KeyW: () => {
        this.shopMove(-1);
      },
      Space: () => {
        this.confirm();
      },
    }),
  );

  private shopMove(delta: number) {
    if (this.shopOpen) {
      this.move(delta);
    }
  }

  private refresh() {
    this.view?.update({
      bestScore: loadBestScore(),
      coarse: isCoarse(),
      code: this.code,
      index: this.index,
      inviteUrl: this.net === "off" ? "" : partyLink(location.href, this.code, this.net),
      meta: this.meta,
      net: this.net,
      shop: this.shopOpen ? { index: this.shopIndex } : null,
    });
    this.layout();
  }

  private move(delta: number) {
    this.view?.focusSelection();

    if (this.shopOpen) {
      this.shopIndex = (this.shopIndex + delta + UPGRADES.length) % UPGRADES.length;
    } else {
      this.index = (this.index + delta + HERO_ORDER.length) % HERO_ORDER.length;
    }

    sfx.select();
    this.refresh();
  }

  private pickHero(index: number) {
    if (this.shopOpen) {
      return;
    }

    sfx.unlock();

    if (index !== this.index) {
      this.index = index;
      sfx.select();
      this.refresh();
    }
  }

  private go() {
    sfx.unlock();
    const name = HERO_ORDER[this.index] ?? "axion";

    if (isUnlocked(this.meta, name)) {
      this.confirm();
    } else {
      this.buyUnlock();
    }
  }

  private toggleShop() {
    sfx.unlock();
    this.shopOpen = !this.shopOpen;
    sfx.select();
    this.refresh();
  }

  private pickUpgrade(index: number) {
    if (!this.shopOpen) {
      return;
    }

    if (this.shopIndex === index) {
      this.buySelected();
    } else {
      this.shopIndex = index;
      sfx.select();
      this.refresh();
    }
  }

  private buySelected() {
    const upgrade = UPGRADES[this.shopIndex];

    if (!upgrade) {
      return;
    }

    this.meta = loadMeta();

    if (buyUpgrade(this.meta, upgrade.id)) {
      sfx.pickup();
      this.view?.announce(`${upgrade.name} upgraded.`);
    } else {
      sfx.hurt();
      this.view?.announce(whyNot(this.meta, upgrade));
    }

    this.refresh();
  }

  private buyUnlock() {
    if (this.shopOpen) {
      return;
    }

    const name = HERO_ORDER[this.index] ?? "axion";

    this.meta = loadMeta();

    if (isUnlocked(this.meta, name)) {
      this.refresh();

      return;
    }

    sfx.unlock();

    if (unlockHero(this.meta, name)) {
      sfx.pickup();
      this.view?.announce(`${HEROES[name].title} unlocked. Ready to descend.`);
    } else {
      sfx.hurt();
      this.view?.announce("More moondust needed to unlock this hero.");
    }

    this.refresh();
  }

  private toggleNet(mode: "off" | "coop" | "vs") {
    if (this.shopOpen) {
      return;
    }

    sfx.unlock();
    sfx.select();

    if (mode === "off") {
      this.net = "off";
      this.code = "";
    } else {
      if (this.net === "off") {
        this.code = randomCode();
      }

      this.net = mode;
    }

    this.syncRoomUrl();
    this.view?.announce("");
    this.refresh();
  }

  private joinRoom(value: string) {
    if (this.shopOpen || this.net === "off") {
      return;
    }

    const code = parseRoomCode(value);

    if (code === null || code === "") {
      this.view?.announce("Enter a 4-character room code.");

      return;
    }

    this.code = code;
    this.syncRoomUrl();
    this.refresh();
    this.view?.announce("Room selected. Press Play to join.");
    this.view?.focusSelection();
  }

  private syncRoomUrl() {
    const url = new URL(location.href);

    if (this.net === "off") {
      url.searchParams.delete("party");
      url.searchParams.delete("mode");
      history.replaceState(null, "", url.toString());
    } else {
      history.replaceState(null, "", partyLink(location.href, this.code, this.net));
    }
  }

  private readonly recount = () => {
    this.meta = loadMeta();
    this.refresh();
  };

  private awaitTurn(hero: HeroName) {
    const asking = document.querySelector("#rotate");
    this.stay?.();
    keepHero(hero);
    this.view?.setShown(false);

    const turned = () => {
      if (!GUESSED_VIEW) {
        this.stay?.();
        this.confirm();
      }
    };

    const back = () => {
      this.stay?.();
      keepHero(null);
    };

    HELD_UPRIGHT.addEventListener("change", turned);
    asking?.addEventListener("click", back);
    this.stay = () => {
      this.stay = null;
      HELD_UPRIGHT.removeEventListener("change", turned);
      asking?.removeEventListener("click", back);
      this.view?.setShown(true);
    };
  }

  private confirm() {
    if (this.shopOpen) {
      this.buySelected();

      return;
    }

    const hero = HERO_ORDER[this.index] ?? "axion";

    if (!isUnlocked(this.meta, hero)) {
      sfx.hurt();
      this.view?.announce("Unlock this warrior before descending.");

      return;
    }

    if (HELD_UPRIGHT.matches) {
      this.awaitTurn(hero);

      return;
    }

    keepHero(null);
    sfx.door();
    this.registry.set("hero", hero);
    this.registry.set("party", this.net === "off" ? "" : this.code);
    this.registry.set("mode", this.net === "vs" ? "vs" : "");
    this.registry.set(
      "restartExpedition",
      this.net === "coop" && this.fellRoom?.mode === "coop" && this.fellRoom.code === this.code,
    );
    notifyGameStarted();
    this.scene.start("game", { hero });
  }
}
