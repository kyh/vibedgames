import * as T from "three";
import { column } from "./beams.ts";
import { bolt } from "./bolts.ts";
import { crack } from "./cracks.ts";
import { dust, dustRing } from "./dust.ts";
import { flames } from "./flames.ts";
import { flare, flash } from "./flash.ts";
import { crown } from "./hit.ts";
import { rubble, shards } from "./rubble.ts";
import type { Skin } from "./skin.ts";
import { fates, skinOf } from "./skin.ts";
import { embers, sparks } from "./sparks.ts";
import { spike } from "./spikes.ts";
import { streak } from "./streaks.ts";
import type { Body, Stage } from "./types.ts";

export type Element = keyof typeof fates | "lava";

const slain: Element[] = ["rift", "ember", "ice", "sun", "storm", "void"];

/** What kills, by hero: Cael, Varr, Iria, Sola, Ren, Nyx. */
export const elementOf = (hero: number) => slain[hero] ?? "rift";

export interface DeathOptions {
  body: Body;
  element: Element;
  /** Direction of the last blow, on the ground. */
  way: T.Vector3;
  /** Seconds from the kill until its end begins. Default 0.28, and none in lava. */
  wait?: number;
}

const seconds = { ember: 2, ice: 0.85, lava: 1.1, rift: 1.7, storm: 1.6, sun: 1.7, void: 1.5 };

const tones = {
  ember: "#ff6a22",
  ice: "#7cc9f2",
  lava: "#ff5a18",
  rift: "#4fc6ff",
  storm: "#6af0d0",
  sun: "#ffc24a",
  void: "#a252f0",
};

const spot = new T.Vector3();
const other = new T.Vector3();
const up = new T.Vector3(0, 1, 0);
const head = new T.Vector3();
const foot = new T.Vector3();

interface Scene {
  body: Body;
  skin: Skin;
  p: number;
  dt: number;
  way: T.Vector3;
  wound: T.Vector3;
  pull: T.Vector3;
  big: number;
}

const times = ([from, to]: readonly [number, number], by: number) => [from * by, to * by] as const;

const shed = (stage: Stage, { dt, skin }: Scene, rate: number, act: () => void) => {
  const many = rate * dt * (stage.low ? 0.5 : 1);
  const whole = Math.floor(many) + (Math.random() < many % 1 ? 1 : 0);

  for (let i = 0; i < whole; i += 1) {
    skin.point(spot);
    act();
  }
};

const ignites = (stage: Stage, { big, wound }: Scene) => {
  flames(stage, {
    at: wound,
    color: "#ff6a22",
    count: 16,
    drag: 2.4,
    life: [0.4, 0.8],
    over: 0.25,
    radius: 0.55,
    rise: 2.6,
    size: times([0.2, 0.42], big),
    speed: [0.5, 2],
    tall: 2,
    way: up,
  });
  embers(stage, {
    at: wound,
    color: "#ff7a2a",
    count: 26,
    life: [0.6, 1.4],
    radius: 0.5,
    size: times([0.012, 0.03], big),
    speed: [1.5, 4.5],
  });
};

const burns = (stage: Stage, scene: Scene) => {
  const { big, p, wound } = scene;
  const front = p * 1.45 - 0.12;

  shed(stage, scene, 260, () => {
    const gap = spot.distanceTo(wound) / 1.75 - front;

    if (gap < -0.16 || gap > 0.22) {
      return;
    }

    if (Math.random() < 0.34) {
      flames(stage, {
        at: spot,
        count: 1,
        life: [0.3, 0.58],
        size: times([0.14, 0.3], big),
        speed: 0.2,
        tall: 1.7,
      });
    } else if (Math.random() < 0.5) {
      rubble(stage, {
        at: spot,
        color: "#1b1715",
        count: 1,
        gravity: 1.1,
        heat: 0.5,
        life: [1.1, 2],
        long: 0.16,
        size: times([0.02, 0.05], big),
        speed: [0.3, 1.1],
        spread: 0.9,
      });
    } else {
      embers(stage, {
        at: spot,
        color: "#ff7a2a",
        count: 1,
        life: [0.7, 1.5],
        size: times([0.01, 0.024], big),
        speed: [0.3, 1.2],
      });
    }

    if (Math.random() < 0.1) {
      dust(stage, {
        at: spot,
        color: "#2a2422",
        count: 1,
        density: 0.34,
        life: [0.8, 1.4],
        rise: 0.9,
        size: [0.2, 0.42],
        speed: 0.3,
      });
    }
  });
};

const ashes = (stage: Stage, { body }: Scene) => {
  body.chest(spot).setY(0.06);
  dust(stage, {
    at: spot,
    color: "#3a3330",
    count: 6,
    density: 0.4,
    life: [0.8, 1.4],
    radius: 0.5,
    rise: 0.25,
    size: [0.3, 0.5],
    speed: 0.5,
  });
  embers(stage, {
    at: spot,
    color: "#ff7a2a",
    count: 14,
    life: [0.6, 1.4],
    radius: 0.6,
    speed: [0.3, 1.3],
  });
};

const freezes = (stage: Stage, scene: Scene) => {
  shed(stage, scene, 34 * (1 - scene.p), () => {
    dust(stage, {
      at: spot,
      color: "#cfe5f5",
      count: 1,
      density: 0.2,
      life: [0.5, 0.9],
      rise: -0.3,
      size: [0.14, 0.28],
      speed: 0.2,
    });
  });
};

const erupts = (stage: Stage, { big, body }: Scene, tall: number, hold: number) => {
  body.chest(other).setY(0);

  for (let i = 0; i < 9; i += 1) {
    const turn = (i / 9) * Math.PI * 2 + Math.random() * 0.5;
    const far = 0.45 + Math.random() * 0.4;
    spot.set(other.x + Math.cos(turn) * far, 0, other.z + Math.sin(turn) * far);

    spike(stage, {
      at: spot,
      color: "#5fb4e6",
      delay: Math.random() * 0.14,
      hold,
      lean: turn + Math.PI,
      melts: 0.1,
      tall: (0.7 + Math.random() * 0.6) * big * tall,
      tilt: 0.3 + Math.random() * 0.4,
      wide: 0.13 * big,
    });
  }
};

const entombs = (stage: Stage, scene: Scene) => {
  erupts(stage, scene, 1, 0.16);
};

const shatters = (stage: Stage, { big, body, skin, way }: Scene) => {
  const many = stage.low ? 44 : 110;
  body.chest(other);

  for (let i = 0; i < many; i += 1) {
    skin.point(spot);
    head.copy(spot).sub(other).multiplyScalar(0.9).addScaledVector(way, 0.5);
    head.y = Math.abs(head.y) * 0.6 + 0.7;
    const large = i % 3 === 0;

    shards(stage, {
      at: spot,
      color: i % 3 === 0 ? "#b9def2" : "#5faede",
      count: 1,
      life: [1.1, 1.9],
      long: large ? [1.1, 1.8] : [1.4, 3],
      size: times(large ? [0.1, 0.19] : [0.035, 0.08], big),
      speed: [1.6, 5.6],
      spread: 0.5,
      way: head,
    });
  }

  flash(stage, { at: other, color: "#bfeaff", life: 0.18, size: 1.4 * big });
  flare(stage, { at: other, color: "#9fdcff", intensity: 16, life: 0.25 });
  dust(stage, {
    at: other,
    color: "#d4e8f6",
    count: 9,
    density: 0.4,
    life: [0.35, 0.7],
    radius: 0.6,
    size: times([0.25, 0.5], big),
    speed: [1.5, 4],
  });
  other.setY(0);
  crack(stage, { at: other, color: "#8fd0f0", life: 3, radius: 2.1, style: "frost" });
  sparks(stage, {
    at: spot,
    color: "#dff4ff",
    count: 20,
    heat: 1.3,
    life: [0.25, 0.6],
    radius: 0.5,
    size: [0.006, 0.014],
    speed: [1, 4],
    spread: 2,
    stretch: 0,
  });
  stage.shake(other, 0.2);
};

const kindles = (stage: Stage, { big, wound }: Scene) => {
  flash(stage, { at: wound, color: "#ffc04a", life: 0.3, size: 1.1 * big });
  column(stage, {
    at: other.copy(wound).setY(0),
    color: "#ffbe4a",
    life: 0.5,
    tall: 3.4,
    width: 0.5 * big,
  });
};

const ascends = (stage: Stage, { big, body }: Scene) => {
  body.chest(other).setY(0);
  column(stage, {
    at: other,
    color: "#ffbe4a",
    life: 0.75,
    tall: 9,
    width: 0.34 * big,
  });
  dustRing(stage, {
    at: other,
    color: "#e9c48a",
    count: 14,
    delay: 0.05,
    density: 0.4,
    inner: "#ffb43c",
    life: [0.4, 0.8],
    size: times([0.16, 0.34], big),
    speed: [2.5, 5],
  });
  crack(stage, {
    at: other,
    color: "#ffb43c",
    heat: 1.4,
    life: 3,
    radius: 1.7,
    spread: 0.3,
  });
};

const shines = (stage: Stage, scene: Scene) => {
  const { big, body, p } = scene;
  body.chest(other);

  stage.shine({
    color: new T.Color(tones.sun),
    distance: 8,
    intensity: 26 * Math.sin(Math.PI * Math.min(1, p * 1.15)),
    position: other,
  });

  shed(stage, scene, p > 0.25 ? 260 : 30, () => {
    embers(stage, {
      at: spot,
      color: "#ffd27a",
      cold: "#ff9a2e",
      count: 1,
      gravity: -1.5,
      heat: 1.7,
      life: [0.7, 1.5],
      size: times([0.01, 0.03], big),
      speed: [0.2, 0.8],
    });

    if (p > 0.25 && Math.random() < 0.2) {
      shards(stage, {
        at: spot,
        color: "#f0a838",
        count: 1,
        gravity: -3.4,
        heat: 0.45,
        life: [0.7, 1.2],
        long: [1.2, 2.2],
        size: times([0.02, 0.055], big),
        speed: [0.3, 1],
      });
    }

    if (p > 0.3 && Math.random() < 0.09) {
      other.copy(spot).setY(spot.y + 0.9 + Math.random() * 1.4);
      streak(stage, {
        color: "#ffd98c",
        from: spot,
        heat: 1.35,
        life: 0.45,
        solid: 0.7,
        to: other,
        width: 0.035 * big,
      });
    }
  });
};

const struck = (stage: Stage, { big, body }: Scene) => {
  body.chest(other).setY(0.05);

  spot.set(other.x + Math.random() * 3 - 1.5, 9, other.z + Math.random() * 3 - 1.5);
  bolt(stage, {
    branches: 4,
    color: tones.storm,
    from: spot,
    life: 0.26,
    stray: 0.12,
    to: other,
    width: 0.34 * big,
  });
  flash(stage, { at: other, color: "#9ff5de", life: 0.12, size: 1.1 * big });
  rubble(stage, {
    at: other,
    color: "#2a2b2b",
    count: 9,
    heat: 0.3,
    life: [0.7, 1.2],
    size: times([0.03, 0.08], big),
    speed: [3, 6],
    spread: 0.8,
    way: up,
  });
  dustRing(stage, {
    at: other,
    color: "#4a4f50",
    count: 9,
    density: 0.45,
    life: [0.4, 0.8],
    size: times([0.16, 0.34], big),
    speed: [2, 4],
  });

  flare(stage, { at: other, color: tones.storm, intensity: 26, life: 0.3 });
  stage.shake(other, 0.14);
};

const discharges = (stage: Stage, scene: Scene) => {
  const { big, body, p } = scene;
  const fierce = 1 - T.MathUtils.smoothstep(p, 0.55, 0.9);
  body.chest(other);

  stage.shine({
    color: new T.Color(tones.storm),
    distance: 7,
    intensity: 20 * fierce * (stage.reduced ? 0.5 : 0.5 + 0.5 * Math.random()),
    position: other,
  });

  shed(stage, scene, 30 * fierce, () => {
    const turn = Math.random() * 6.28;
    const far = 0.5 + Math.random() * 1.1;
    other.set(spot.x + Math.cos(turn) * far, 0.02, spot.z + Math.sin(turn) * far);
    bolt(stage, {
      branches: 1,
      color: tones.storm,
      from: spot,
      life: 0.12,
      stray: 0.26,
      to: other,
      width: 0.12 * big,
    });
    sparks(stage, {
      at: other,
      color: "#b8fff0",
      count: 3,
      life: [0.15, 0.35],
      size: 0.009,
      speed: [1, 3.5],
      spread: 0.8,
    });
  });

  if (p > 0.35) {
    shed(stage, scene, 70, () => {
      if (Math.random() < 0.5) {
        embers(stage, {
          at: spot,
          color: "#8ff5dc",
          count: 1,
          gravity: -0.3,
          life: [0.35, 0.8],
          speed: [0.4, 1.6],
        });
      } else {
        const ash = { color: "#15191a", gravity: 2.4, life: [0.7, 1.3] as const, long: 0.2 };
        rubble(stage, {
          ...ash,
          at: spot,
          count: 1,
          size: times([0.016, 0.045], big),
          speed: [0.3, 1.3],
        });
      }

      if (Math.random() < 0.1) {
        dust(stage, {
          at: spot,
          color: "#20262a",
          count: 1,
          density: 0.32,
          life: [0.6, 1.1],
          rise: 0.7,
          size: [0.2, 0.36],
          speed: 0.3,
        });
      }
    });
  }
};

const swallows = (stage: Stage, scene: Scene) => {
  const { big, p, pull } = scene;
  const force = Math.sin(Math.PI * Math.min(1, p * 1.02));
  stage.lens(pull, 0.55 * big, 0.9 * force);

  shed(stage, scene, p < 0.72 ? 46 : 0, () => {
    other.copy(pull).sub(spot);
    const far = other.length();
    other.normalize();
    dust(stage, {
      at: spot,
      color: "#1b1024",
      count: 1,
      density: 0.8,
      drag: 0.6,
      heat: 0.5,
      inner: "#7a35c8",
      life: [0.35, 0.6],
      rise: 0,
      size: times([0.16, 0.38], big),
      speed: far * 1.7,
      spread: 0.2,
      way: other,
    });

    if (Math.random() < 0.5) {
      other.copy(spot).lerp(pull, 0.5);
      other.x += (Math.random() - 0.5) * 1.5;
      other.z += (Math.random() - 0.5) * 1.5;
      streak(stage, {
        color: Math.random() < 0.5 ? "#2a1240" : "#a866e8",
        from: spot,
        life: 0.34,
        over: other,
        solid: 0.9,
        to: pull,
        width: 0.07 * big,
      });
    }
  });
};

const closes = (stage: Stage, { big, pull }: Scene) => {
  flash(stage, { at: pull, color: "#b070ff", life: 0.18, size: 1.2 * big });
  flare(stage, { at: pull, color: "#9a4cf0", intensity: 14, life: 0.3 });
  sparks(stage, {
    at: pull,
    color: "#c18cff",
    count: 26,
    gravity: 2,
    life: [0.25, 0.6],
    size: times([0.01, 0.022], big),
    speed: [2, 7],
    spread: 3,
  });
  dust(stage, {
    at: pull,
    color: "#1b1024",
    count: 9,
    density: 0.7,
    life: [0.35, 0.75],
    size: times([0.2, 0.42], big),
    speed: [1.5, 4.5],
    spread: 3,
  });
  stage.shock(pull, 0.4);
};

const parted = (stage: Stage, scene: Scene) => {
  const { big, p, skin, way } = scene;
  const open = 1 - (1 - Math.min(1, p / 0.55)) ** 3;
  const far = open * 0.38 + p * 0.4;
  const { cutA, cutB, fate, slide } = skin.uniforms;
  const a = cutA.value;
  const b = cutB.value;
  slide.value
    .set(a.x, a.y, a.z)
    .multiplyScalar(-far * 0.9)
    .addScaledVector(up, far * 0.9);

  for (const { mesh, uniforms } of skin.pieces()) {
    mesh.visible = true;
    uniforms.fate.value.set(fates.rift, p, uniforms.fate.value.z, 0);

    if (uniforms.fate.value.z === 2) {
      uniforms.slide.value
        .set(b.x, b.y, b.z)
        .multiplyScalar(far)
        .addScaledVector(up, far * 1.35);
    } else {
      uniforms.slide.value
        .copy(way)
        .multiplyScalar(far * 0.5)
        .addScaledVector(up, far * 0.4);
    }
  }

  fate.value.z = 0;

  if (p > 0.3) {
    shed(stage, scene, 130, () => {
      if (Math.random() < 0.4) {
        shards(stage, {
          at: spot,
          color: "#3aa6e0",
          count: 1,
          gravity: -0.6,
          heat: 0.35,
          life: [0.4, 0.8],
          long: [2, 5],
          size: times([0.014, 0.04], big),
          speed: [0.2, 0.8],
        });
      } else {
        embers(stage, { at: spot, color: "#7fdcff", count: 1, life: [0.4, 0.9], speed: [0.2, 1] });
      }
    });
  }
};

const sever = (stage: Stage, { big, body, skin, way }: Scene) => {
  body.head(head);
  body.foot(foot).setY(0.1);
  const { cutA, cutB } = skin.uniforms;
  const chest = body.chest(new T.Vector3());
  const lifted = way.clone().setY(0.7).normalize();
  const long = new T.Vector3().subVectors(foot, head);

  if (long.length() < 1.2) {
    long.subVectors(chest, head);
  }

  long.normalize();
  const side = new T.Vector3().crossVectors(long, up).normalize();
  const first = long.clone().addScaledVector(side, 0.55).normalize();
  const second = long.clone().addScaledVector(side, -0.4).normalize();
  spot.copy(chest).addScaledVector(long, 0.02);
  cutA.value.set(first.x, first.y, first.z, first.dot(spot));
  other.copy(chest).addScaledVector(long, 0.45);
  cutB.value.set(second.x, second.y, second.z, second.dot(other));

  for (const at of [spot, other]) {
    const reach = new T.Vector3().crossVectors(at === spot ? first : second, up).normalize();

    const from = at
      .clone()
      .addScaledVector(reach, -1.7)
      .setY(at.y + 1);

    const to = at
      .clone()
      .addScaledVector(reach, 1.7)
      .setY(Math.max(0.04, at.y - 0.25));

    streak(stage, {
      color: "#bff0ff",
      from,
      heat: 1.6,
      life: 0.55,
      share: 0.95,
      solid: 1,
      to,
      width: 0.11 * big,
    });
    flash(stage, { at, color: tones.rift, life: 0.16, size: 1.1 * big, way: reach });
    shards(stage, {
      at,
      color: "#3aa6e0",
      count: 10,
      heat: 0.5,
      life: [0.6, 1],
      long: [2, 4],
      size: times([0.025, 0.06], big),
      speed: [2.5, 6],
      spread: 0.9,
      way: lifted,
    });
    sparks(stage, {
      at,
      color: "#9fe8ff",
      count: 12,
      life: [0.2, 0.45],
      speed: [2, 6],
      spread: 0.8,
      way,
    });
  }

  flare(stage, { at: spot, color: tones.rift, intensity: 26, life: 0.35 });
};

const splash = (stage: Stage, { body }: Scene) => {
  body.foot(spot).setY(0.02);
  lavaSplash(stage, spot, 1);
};

/** Something falls into the lava: a crown of it, heavy drops, fire and black smoke. */
export const lavaSplash = (stage: Stage, at: T.Vector3, size = 1) => {
  flare(stage, {
    at: other.copy(at).setY(1),
    color: "#ff6a20",
    distance: 11,
    intensity: 46,
    life: 0.7,
  });

  rubble(stage, {
    at,
    color: "#5a1606",
    count: 30 * size,
    gravity: 9,
    heat: 3.2,
    life: [0.9, 1.5],
    radius: 0.4 * size,
    size: [0.03, 0.12 * size],
    speed: [2.5, 6.5],
    spread: 0.55,
  });
  flames(stage, {
    at,
    count: 16 * size,
    color: "#ff5a14",
    drag: 2,
    life: [0.4, 0.85],
    radius: 0.45 * size,
    size: [0.25, 0.55 * size],
    speed: [2, 5],
    spread: 0.6,
    tall: 1.9,
  });
  sparks(stage, {
    at,
    color: "#ffa04a",
    count: 46,
    heat: 2.2,
    life: [0.5, 1.2],
    radius: 0.4,
    size: [0.012, 0.03],
    speed: [3, 9],
    spread: 0.7,
  });
  dust(stage, {
    at,
    color: "#241a18",
    count: 9,
    delay: 0.12,
    density: 0.55,
    heat: 0.9,
    inner: "#ff5a18",
    life: [1, 1.9],
    radius: 0.5,
    rise: 1.5,
    size: [0.5, 1],
    speed: [0.8, 2.6],
    spread: 0.6,
  });
  embers(stage, { at, color: "#ff8a36", count: 18, life: [0.9, 2], radius: 0.6, speed: [0.5, 2] });
  stage.shake(at, 0.22);
};

const acts: Record<
  Element,
  {
    begin?: (stage: Stage, scene: Scene) => void;
    run: (stage: Stage, scene: Scene) => void;
    later?: (stage: Stage, scene: Scene) => void;
    end?: (stage: Stage, scene: Scene) => void;
  }
> = {
  ember: {
    begin: (stage, scene) => {
      const { wound } = scene;
      ignites(stage, scene);
      flare(stage, { at: wound, color: "#ff7a2a", intensity: 14, life: 1.5, rise: 0.25 });
      crack(stage, {
        at: wound,
        color: "#ff6a22",
        heat: 0.9,
        life: 6,
        radius: 1.35,
        spread: 1.4,
        style: "scorch",
      });
    },
    end: ashes,
    run: burns,
  },
  ice: {
    begin: (stage, scene) => {
      const { big, wound } = scene;
      erupts(stage, scene, 0.6, 0.35);
      dust(stage, {
        at: wound,
        color: "#d4e8f6",
        count: 7,
        density: 0.5,
        life: [0.35, 0.7],
        radius: 0.4,
        size: times([0.2, 0.4], big),
        speed: [1, 3],
      });
      crack(stage, {
        at: wound,
        color: "#8fd0f0",
        life: 4,
        radius: 1.3,
        spread: 0.6,
        style: "frost",
      });
    },
    end: shatters,
    later: entombs,
    run: freezes,
  },
  lava: { begin: splash, run: burns },
  rift: {
    begin: sever,
    end: (stage, { big, skin, wound }) => {
      flash(stage, { at: wound, color: tones.rift, life: 0.16, size: 1.1 * big });

      shards(stage, {
        at: wound,
        color: "#3aa6e0",
        count: 26,
        heat: 0.45,
        life: [0.7, 1.2],
        long: [2, 4],
        radius: 0.6,
        size: times([0.025, 0.07], big),
        speed: [2, 5.5],
        spread: 3,
      });

      for (const { mesh } of skin.pieces()) {
        mesh.visible = false;
      }
    },
    run: parted,
  },
  storm: {
    begin: (stage, scene) => {
      const { wound } = scene;
      struck(stage, scene);
      crack(stage, {
        at: wound,
        color: "#62e8cc",
        heat: 1.1,
        life: 5,
        radius: 1.5,
        spread: 0.3,
        style: "scorch",
      });
    },
    later: struck,
    run: discharges,
  },
  sun: { begin: kindles, later: ascends, run: shines },
  void: { end: closes, run: swallows },
};

const blown = new T.Vector3();
const ink = new T.Vector4(0.012, 0.008, 0.014, 0.96);

const fells = (stage: Stage, { big, body, way }: Scene, color: string) => {
  body.chest(spot);
  blown.subVectors(spot, stage.camera.position).setLength(0.7).add(spot);
  flash(stage, { at: blown, color, life: HELD + 0.05, size: 2.6 * big });
  flash(stage, { at: blown, color: "#fff4e2", life: HELD, size: 1.5 * big });
  flare(stage, { at: spot, color, distance: 11, intensity: 60, life: 0.35 });
  crown(stage, blown, way, color, 2 * big);
  crown(stage, blown, way, "#0a0710", 2.5 * big);
  stage.shock(spot, 0.9);
  stage.shake(spot, 0.25);
};

const HELD = 0.15;
const LANDED = 0.36;

const make = (stage: Stage) => {
  const from = new T.Vector3();
  let held = 0;
  let landed = false;
  let element: Element = "ember";
  let age = 0;
  let begun = false;
  let over = true;
  let scene: Scene | undefined;

  return {
    object: new T.Object3D(),
    start: (options: DeathOptions) => {
      const { body, way } = options;
      ({ element } = options);
      age = -(options.wait ?? (element === "lava" ? 0 : 0.28));
      begun = false;
      over = false;
      landed = false;
      const skin = skinOf(body.model, stage);

      scene = {
        big: T.MathUtils.clamp(body.chest(spot).distanceTo(stage.camera.position) / 4.5, 1, 2.3),
        body,
        dt: 0,
        p: 0,
        pull: skin.uniforms.pull.value,
        skin,
        way: way.clone(),
        wound: skin.uniforms.wound.value,
      };

      held = element === "lava" ? 0 : HELD;

      if (held > 0) {
        fells(stage, scene, tones[element]);
      }
    },
    stop: (model: T.Object3D) => {
      if (scene?.body.model === model) {
        over = true;
      }
    },
    update: (dt: number) => {
      age += dt;

      if (over || !scene) {
        return false;
      }

      const { cutA, cutB, doom, fate, touched } = scene.skin.uniforms;

      if (held > 0) {
        held -= dt;
        touched.value.copy(ink).multiplyScalar(held > 0 ? 1 : 0);
      }

      if (age < 0) {
        return true;
      }

      if (!begun) {
        begun = true;
        doom.value.set(tones[element]);
        scene.body.chest(scene.wound).addScaledVector(scene.way, -0.1);

        if (element === "lava") {
          scene.body.foot(scene.wound);
        }

        scene.body.chest(scene.pull).addScaledVector(scene.way, 0.7);
        scene.pull.y += 1.15;
        from.copy(scene.body.model.position);
        acts[element].begin?.(stage, scene);
      }

      blown.copy(scene.body.model.position).sub(from);
      from.copy(scene.body.model.position);
      scene.wound.add(blown);
      scene.pull.add(blown);

      for (const { value } of [cutA, cutB]) {
        value.w += value.x * blown.x + value.y * blown.y + value.z * blown.z;
      }

      if (!landed && age > LANDED) {
        landed = true;
        acts[element].later?.(stage, scene);
      }

      scene.p = Math.min(1, age / seconds[element]);
      scene.dt = dt;
      const kind = element === "lava" ? fates.ember : fates[element];
      fate.value.set(kind, scene.p, 0, scene.p >= 1 ? 1 : 0);
      acts[element].run(stage, scene);

      if (scene.p > 0.25) {
        for (const mesh of scene.skin.cloth) {
          mesh.visible = false;
        }
      }

      if (scene.p < 1) {
        return true;
      }

      acts[element].end?.(stage, scene);

      return false;
    },
  };
};

const dying = new WeakMap<T.Object3D, ReturnType<typeof make>>();

/**
 * Marks a kill and takes the corpse away by the killer's element. Call it the moment the fighter falls:
 * the body stands black in a burst of the element's color while the blow is held, and after `wait` its
 * end begins. Afterwards the body stays unseen until `revive`. A body has one end: lava takes it only
 * before another has begun, and otherwise splashes.
 */
export const death = (stage: Stage, options: DeathOptions) => {
  const { body, element } = options;
  const { fate } = skinOf(body.model, stage).uniforms;

  if (fate.value.x > 0) {
    if (element === "lava" && fate.value.w === 0) {
      lavaSplash(stage, body.foot(foot).setY(0.02));
    }

    return;
  }

  dying.get(body.model)?.stop(body.model);
  const one = stage.take("death", make);
  one.start(options);
  dying.set(body.model, one);
};

/** Gives a fighter its body back, whatever was happening to it. */
export const revive = (stage: Stage, body: Body) => {
  dying.get(body.model)?.stop(body.model);
  dying.delete(body.model);
  const skin = skinOf(body.model, stage);
  skin.uniforms.fate.value.set(0, 0, 0, 0);
  skin.uniforms.slide.value.set(0, 0, 0);
  skin.uniforms.states.value.set(0, 0, 0, 0);
  skin.uniforms.touched.value.w = 0;

  for (const { mesh } of skin.cut) {
    mesh.visible = false;
  }

  for (const mesh of skin.cloth) {
    mesh.visible = true;
  }
};
