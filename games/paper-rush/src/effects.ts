import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";
import type { Scene } from "three";
import type { Actor, Match, Point, SimEvent } from "./sim.ts";
import { chest, eye } from "./motion.ts";
import { InkBatch, gold, ink, jade, surfaceNormal, turn, white } from "./ink-effects.ts";
import { Confetti, pool } from "./paper-effects.ts";
import { Trail } from "./trail-effects.ts";
import { CastArt } from "./cast-effects.ts";
import { drawRipple, ripple, ribbon, speedLines, spells } from "./spell-effects.ts";

const pigments = [0x19_49_ed, 0xf3_2c_1c];
const paint = (color: number | undefined) => new MeshBasicMaterial({ color, side: DoubleSide });

const geometry = (points: number[]) => {
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(points, 3));

  return geo;
};

const razor = (team: number) => {
  const root = new Group();
  const shell = paint(ink);
  const fill = paint(pigments[team]);
  const edgePaint = paint(0xff_fa_eb);

  for (const side of [1, -1]) {
    const fin = new Mesh(geometry([0, 0, -0.4, side * 0.8, 0.05, 0.32, 0, 0, -0.035]), shell);

    const face = new Mesh(
      geometry([0, 0.013, -0.35, side * 0.735, 0.062, 0.27, 0, 0.014, -0.06]),
      fill,
    );

    const edge = new Mesh(
      geometry([0, 0.023, -0.23, side * 0.735, 0.072, 0.27, 0, 0.024, -0.06]),
      edgePaint,
    );

    root.add(fin, face, edge);
  }

  return root;
};

const mark = () => ({ normal: new Vector3(), p: new Vector3(), size: 0, spin: 0, tint: ink });

const ray = () => ({
  actor: 0,
  fresh: true,
  from: new Vector3(),
  tint: ink,
  to: new Vector3(),
  width: 0,
});

const muzzle = () => ({ point: new Vector3(), valid: false });

export class Effects {
  private readonly small = globalThis.matchMedia?.("(pointer:coarse)").matches ?? false;
  private readonly batch = new InkBatch(this.small ? 15_000 : 30_000);
  readonly powers = new CastArt(this.batch, this.small);
  private seed = 1;
  private readonly random = () => {
    this.seed = (this.seed * 16_807) % 2_147_483_647;

    return this.seed / 2_147_483_647;
  };
  private readonly scraps = new Confetti(this.small, this.random);
  private readonly tracers = pool(this.small ? 32 : 48, ray);
  private readonly marks = pool(this.small ? 34 : 68, mark);
  private readonly stars = pool(34, mark);
  private readonly waves = pool(12, ripple);
  private readonly muzzles = Array.from({ length: 6 }, muzzle);
  private readonly trails = Array.from({ length: 6 }, () => new Trail());
  private readonly wings = Array.from({ length: 2 }, () => new Trail());
  private readonly razors = [razor(0), razor(1)];
  private readonly links = Array.from({ length: 10 }, ribbon);
  private readonly flash = speedLines();
  private readonly direction = new Vector3();
  private readonly point = new Vector3();
  private readonly end = new Vector3();
  private link = 0;
  private reduced = false;

  constructor(scene: Scene) {
    scene.add(this.batch.mesh, this.flash.mesh, ...this.razors);
    this.reset();
  }
  reset() {
    this.seed = 1;
    this.flash.reset();
    this.powers.reset();
    this.batch.mesh.visible = false;
    this.link = 0;

    for (const emitter of [
      this.tracers,
      this.marks,
      this.stars,
      this.waves,
      this.scraps,
      ...this.links,
      ...this.trails,
      ...this.wings,
    ]) {
      emitter.reset();
    }

    for (const model of this.razors) {
      model.visible = false;
    }

    for (const tip of this.muzzles) {
      tip.valid = false;
    }
  }

  muzzle(actor: Actor, point: Point) {
    const tip = this.muzzles[actor.id];

    if (tip) {
      tip.point.copy(point);
      tip.valid = true;
    }
  }

  private star(p: Point, color: number, size: number) {
    const s = this.stars.emit(0.14);
    s.p.copy(p);
    s.size = size;
    s.tint = color;
    s.spin = this.random() * turn;
  }

  private wave(p: Point, color: number, radius: number, rays = 16, twist = 0) {
    const w = this.waves.emit(0.48);
    w.p.copy(p);
    w.p.y += 0.056;
    w.color = color;
    w.radius = radius;
    w.rays = rays;
    w.twist = twist;
  }

  private impact(match: Match, p: Point, tint: number, pellet: boolean) {
    const normal = surfaceNormal(p, this.direction, match.court.boxes);

    if (!normal) {
      return;
    }

    const m = this.marks.emit(3.2);
    m.p.copy(p);
    m.normal.copy(normal);
    m.size = (pellet ? 0.088 : 0.153) * (0.75 + this.random() * 0.4);
    m.spin = this.random() * turn;
    m.tint = tint;
    const spot = this.point.copy(p).addScaledVector(normal, 0.083);
    this.star(spot, gold, pellet ? 0.115 : 0.27);
    this.scraps.burst(spot, tint, pellet ? 1 : 4, 0.069, "shard", normal);

    if (!pellet && !this.reduced) {
      this.scraps.burst(spot, gold, 5, 0.035, "spark", normal);
    }
  }

  private shot(match: Match, a: Actor, from: Point, points: Point[], tint: number) {
    const pellet = points.length > 1;
    const heavy = a.hero === 4 || a.hero === 6;
    const scale = heavy ? 1.65 : 1;
    const color = a.boost > 0 ? spells[a.hero].tint : tint;
    const local = a.id === 0;

    for (const [i, p] of points.entries()) {
      if (pellet && this.small && i % 2 !== 0) {
        continue;
      }

      const line = this.tracers.emit(heavy ? 0.16 : 0.105);
      line.actor = a.id;
      line.fresh = true;
      const x = local ? 0.16 : 0.108;
      line.from.set(
        from.x + Math.cos(a.yaw) * x - Math.sin(a.yaw),
        from.y - 0.23 + Math.sin(a.pitch),
        from.z - Math.sin(a.yaw) * x - Math.cos(a.yaw),
      );
      line.to.copy(p);
      line.width = (pellet ? 0.009 : 0.016) * scale;
      line.tint = color;
      this.impact(match, p, color, pellet);
    }
  }

  private cast(a: Actor, slot: "shift" | "ability") {
    const spell = spells[a.hero];
    this.powers.emit(a, slot);

    const moving = a.dash > 0 || a.haste > 0 || a.hero === 3 || a.hero === 2;

    if (a.id === 0 && !this.reduced && slot === "shift" && moving) {
      this.flash.cast(a, spell);
    }

    this.scraps.burst(a, spell.tint, slot === "shift" ? 8 : 12, 0.12);
  }

  private connect(a: Actor, from: Point, to: Point) {
    const color = spells[a.hero].tint;
    this.links[this.link % this.links.length]?.emit(a, from, to, color, this.powers.socket(a.id));
    this.link += 1;
    this.scraps.burst(a.hero === 8 || a.hero === 3 ? from : to, color, 8, 0.115);
  }

  private capture(a: Actor, color: number) {
    this.wave(a, color, 6, 24, 0.07);
    this.wave(a, gold, 4, 16, -0.09);
    const forward = a.id === 0 ? 2.3 : 0;
    const sin = Math.sin(a.yaw);
    const cos = Math.cos(a.yaw);

    for (const side of [-1, 1]) {
      this.point.set(
        a.x + side * cos * 1.7 - sin * forward,
        a.y + 0.75,
        a.z - side * sin * 1.7 - cos * forward,
      );
      this.scraps.burst(this.point, color, 43, a.id === 0 ? 0.105 : 0.21, "confetti");
    }
  }

  event(match: Match, event: SimEvent) {
    const a = match.actors[event.actor ?? -1];

    if (!a) {
      return;
    }

    const tint = pigments[a.team] ?? ink;

    switch (event.type) {
      case "shot": {
        this.shot(match, a, event.from, event.to, tint);
        break;
      }

      case "hit": {
        if (event.target === 0) {
          break;
        }

        const color = event.head ? gold : tint;
        this.direction.subVectors(eye(match.player), event.point).normalize();
        const spot = this.point.copy(event.point).addScaledVector(this.direction, 0.48);
        this.star(spot, color, event.head ? 0.41 : 0.29);
        this.scraps.burst(spot, color, 7, 0.092);

        if (!this.reduced) {
          this.scraps.burst(spot, color, 6, 0.043, "spark");
        }

        break;
      }

      case "kill": {
        const target = match.actors[event.target];

        if (target) {
          const color = pigments[target.team] ?? ink;
          const center = chest(target);
          this.star(center, gold, 0.96);
          this.wave(target, color, 2.3);
          this.scraps.burst(center, color, 42, 0.245);
        }

        break;
      }

      case "heal": {
        const b = match.actors[event.target];

        if (b) {
          this.scraps.burst(chest(b), jade, 7, 0.118, "cross");
          this.wave(b, jade, 1.3);
        }

        break;
      }

      case "jump": {
        this.scraps.burst(a, tint, 7, 0.081);
        break;
      }

      case "cast": {
        this.cast(a, event.slot);
        break;
      }

      case "link": {
        this.connect(a, event.from, event.to);
        break;
      }

      case "flag": {
        if (event.action === "capture") {
          this.capture(a, tint);
        }

        break;
      }

      default: {
        break;
      }
    }
  }

  private beams(dt: number) {
    const { batch } = this;
    this.tracers.draw(dt, (line, t) => {
      const tip = this.muzzles[line.actor];

      if (line.fresh && tip?.valid === true) {
        line.from.copy(tip.point);
      }

      line.fresh = false;
      const tail = this.point.lerpVectors(line.from, line.to, t * t);
      const head = this.end.copy(line.to);
      const d = head.distanceTo(batch.eye);

      if (d < 0.86) {
        if (tail.distanceTo(head) < 0.86 - d) {
          return;
        }

        this.direction.subVectors(tail, head).normalize();
        head.addScaledVector(this.direction, 0.86 - d);
      }

      const width = line.width * (1 - t * 0.66);
      const alpha = (1 - t * t) * (this.reduced ? 0.55 : 0.96);
      batch.stroke(tail, head, width * 1.28, width * 0.62, ink, alpha * 0.78);
      batch.stroke(tail, head, width, width * 0.39, line.tint, alpha);
      batch.stroke(tail, head, width * 0.33, 0, white, alpha);
    });

    for (const tip of this.muzzles) {
      tip.valid = false;
    }
  }

  private trailsFor(match: Match, dt: number) {
    for (const a of match.actors) {
      const active = !this.reduced && a.hp > 0 && (a.dash > 0 || a.haste > 0 || !a.grounded);
      const point = active ? this.point.set(a.x, a.y + (a.dash > 0 ? 0.86 : 0.16), a.z) : null;
      this.trails[a.id]?.draw(
        this.batch,
        dt,
        point,
        spells[a.hero].tint,
        a.dash > 0 ? 0.17 : 0.056,
      );
    }
  }

  private blades(match: Match, dt: number) {
    for (const [team, model] of this.razors.entries()) {
      const blade = match.blades.find((b) => match.actors[b.owner]?.team === team);
      model.visible = Boolean(blade);

      if (blade) {
        model.position.copy(blade);
        const scale = Math.min(1, model.position.distanceTo(this.batch.eye) / 2.8);

        if (blade.owner === 0) {
          model.position.y -= 0.4 * (1 - scale);
        }

        model.scale.setScalar(scale);
        model.rotation.set(0.29, blade.age * (this.reduced ? 8 : 23), 0.16);
      }

      const tint = blade?.returning === true ? gold : (pigments[team] ?? ink);

      if (blade && !this.reduced) {
        this.powers.blade(model, tint);
      }

      this.wings[team]?.draw(
        this.batch,
        dt,
        blade && !this.reduced ? model.position : null,
        tint,
        0.12,
      );
    }
  }

  update(match: Match, dt: number, reducedMotion = false) {
    this.reduced = reducedMotion;
    const { batch } = this;
    const { player } = match;
    batch.begin(eye(player), player.yaw, player.pitch);
    this.flash.update(dt, reducedMotion);
    this.powers.draw(dt, reducedMotion);

    for (const arc of this.links) {
      arc.update(batch, dt, reducedMotion);
    }

    this.beams(dt);
    this.trailsFor(match, dt);
    this.blades(match, dt);
    this.stars.draw(dt, (m, t) => {
      const distance = m.p.distanceTo(batch.eye);

      if (distance < 0.82 || reducedMotion) {
        return;
      }

      const radius = Math.min(distance * 0.047, m.size) * (1 - t * 0.74);
      batch.star(m.p, radius, m.tint, 1 - t, m.spin);
    });
    this.scraps.draw(batch, dt, reducedMotion);
    this.waves.draw(dt, (w, t) => {
      drawRipple(batch, w, t, reducedMotion);
    });
    this.marks.draw(dt, (m, t) => {
      batch.puncture(m.p, m.normal, m.size, m.tint, Math.min(1, (1 - t) * 4), m.spin);
    });
    batch.finish();
  }
}
