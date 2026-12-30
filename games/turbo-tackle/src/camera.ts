import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { GOAL_TIME } from "./sim.ts";
import type { Car, Match, Team } from "./sim.ts";
import { HEIGHT, HOOP, MID_Y, NET_X, WIDTH } from "./sport.ts";

const { clamp, damp, degToRad } = MathUtils;

const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class ChaseCamera {
  readonly lens = new PerspectiveCamera(56, 16 / 9, 1, 4200);
  private heading = 0;
  private height = 0;
  private speed = 0;
  private z = 0;
  private reset = true;
  private focusX = 0;
  private focusZ = 0;
  private focusY = 0;
  private range = 0;
  private time = 0;
  private pull = 0;
  private readonly view = new Vector3();

  snap() {
    this.reset = true;
  }

  private overlook(m: Match, team: Team, dt: number, snap: boolean, reduced: boolean) {
    const c = m.cars[team];
    const b = m.ball;
    const dx = b.x - c.x;
    const dz = b.y - c.y;
    const narrow = clamp((1.25 - this.lens.aspect) / 0.85, 0, 1);
    const yaw = team * Math.PI - (Math.PI / 4 - 0.53 * narrow);
    const x = Math.cos(yaw);
    const z = Math.sin(yaw);
    const camera = this.lens;
    camera.fov = 21;
    const pitch = 0.66 + 0.18 * narrow;
    const cos = Math.cos(pitch);
    const sin = Math.sin(pitch);
    const slope = Math.tan(degToRad(camera.fov / 2));
    const weight = snap ? 1 : 1 - Math.exp(-dt * 7);
    const midpointX = c.x + dx * 0.46;
    const midpointZ = c.y + dz * 0.46;
    const advance = clamp(midpointX - NET_X, -115, 115);
    const centerX = midpointX - advance * (0.24 - 0.18 * narrow);
    const centerZ = midpointZ - clamp(midpointZ - MID_Y, -75, 75) * (0.38 - 0.28 * narrow);
    const offset = advance * 0.15 * (1 - narrow);

    const opening =
      m.phase === "kickoff" && !reduced ? MathUtils.smoothstep(m.phaseTime, 0.1, 1.8) : 0;

    const gap = Math.hypot(dx, dz);
    const slim = MathUtils.smoothstep(1.55 - camera.aspect, 0, 0.52);

    const lineup =
      m.sport === "volleyball" ? 0.62 + 0.38 * slim : MathUtils.smoothstep(gap, 95, 215) * slim;

    const intro = m.lastTouch === null ? Math.max(opening, lineup) : opening;
    const reveal = intro * (1 - narrow) * (1 - slim);
    const lead = m.sport === "basketball" ? 0 : (team === 0 ? 1 : -1) * reveal;

    const openingX = MathUtils.lerp(centerX, NET_X, 0.68 * intro * slim);

    this.focusX += (openingX + 48 * lead - this.focusX) * weight;
    this.focusY += (9 + b.z * 0.38 + 35 * reveal - this.focusY) * weight;
    this.focusZ += (centerZ - offset - 46 * lead - this.focusZ) * weight;

    const fit = (px: number, py: number, pz: number, r: number) => {
      const side = -(px - this.focusX) * z + (pz - this.focusZ) * x;
      const along = (px - this.focusX) * x + (pz - this.focusZ) * z;
      const vertical = along * sin + (py - this.focusY) * cos;
      const forward = along * cos - (py - this.focusY) * sin;
      const width = (Math.abs(side) + r) / (camera.aspect * 0.85);
      const height = (Math.abs(vertical) + r) / 0.73;

      return Math.max(width, height) / slope - forward;
    };

    const minimum = Math.max(fit(c.x, 5 + c.z, c.y, 17), fit(b.x, 10 + b.z, b.y, 12));

    const pullback = (m.sport === "basketball" ? 560 : 450) + 300 * narrow;
    const desired = Math.max(541 + 187 * narrow + gap * 0.82 + pullback * intro, minimum * 1.07);

    this.range = Math.max(minimum, this.range + (desired - this.range) * weight);
    camera.near = this.range / 10;
    camera.far = this.range + 2400;
    camera.position.set(
      this.focusX - x * this.range * cos,
      this.focusY + this.range * sin,
      this.focusZ - z * this.range * cos,
    );
    camera.lookAt(this.focusX, this.focusY, this.focusZ);
  }

  private goal(m: Match, reduced: boolean) {
    const cam = this.lens;
    const sign = m.lastGoal === 0 ? 1 : -1;
    const inside = m.sport === "basketball";
    const volley = m.sport === "volleyball";
    const net = volley ? m.ball.x : NET_X + sign * (NET_X - (inside ? HOOP.inset : 0));
    const center = volley ? m.ball.y : MID_Y;
    const progress = reduced ? 0.5 : MathUtils.smoothstep(GOAL_TIME - m.phaseTime, 0, 1.1);
    const back = Math.max(119, 175 / cam.aspect) + progress * 10;
    const side = (m.ball.y > MID_Y ? -1 : 1) * (39 - 29 * progress);
    cam.fov = 51;
    cam.position.set(net - sign * back, (inside ? 77 : 43) + 12 * progress, center + side);
    cam.lookAt(net, inside ? 52 : 35, center + (m.ball.y - center) * 0.17);
  }

  private chaseBlast(m: Match, age: number, cut: boolean) {
    const hardest = Math.max(...m.cars.map((car) => car.blown));
    const thrown = m.cars.filter((car) => car.blown > Math.max(0.12, hardest / 2));

    if (!thrown.length) {
      return;
    }

    const cam = this.lens;
    const ease = MathUtils.lerp(cut ? 0.5 : 0, 1, MathUtils.smoothstep(age, 0, 0.5));
    const view = cam.getWorldDirection(this.view);
    const length = Math.hypot(view.x, view.z);
    const fx = view.x / length;
    const fz = view.z / length;
    const tilt = MathUtils.lerp(Math.atan2(view.y, length), -0.3, ease);
    const { x, z } = cam.position;
    const y = MathUtils.lerp(cam.position.y, 84, ease);
    cam.fov += 18 * ease * clamp((1 - cam.aspect) * 2, 0, 1);
    const slope = Math.tan(degToRad(cam.fov / 2)) * cam.aspect * 0.82;
    const side = (car: Car) => (car.y - z) * fx - (car.x - x) * fz;
    const sides = thrown.map(side);
    const middle = (Math.min(...sides) + Math.max(...sides)) / 2;

    for (const car of thrown) {
      const across = (Math.abs(side(car) - middle) + 18) / slope;
      const below = Math.max(0, 92 - car.z) / 0.72;
      const ahead = (car.x - x) * fx + (car.y - z) * fz;
      this.pull = Math.max(this.pull, Math.max(across, below, 145) - ahead);
    }

    const back = this.pull * ease;
    const shift = middle * ease * 0.8;
    cam.position.set(
      clamp(x - fx * back - fz * shift, -20, WIDTH + 20),
      y,
      clamp(z - fz * back + fx * shift, -20, HEIGHT + 20),
    );
    cam.lookAt(cam.position.x + fx, y + Math.tan(tilt), cam.position.z + fz);
  }

  private replay(m: Match, impactY: number, progress: number) {
    const cam = this.lens;
    const b = m.ball;
    const dir = m.lastGoal === 0 ? 1 : -1;
    const side = impactY <= MID_Y ? 1 : -1;
    const t = MathUtils.smoothstep(progress, 0, 1);
    const angle = (0.91 - 0.55 * t) * side;
    const car = m.cars[m.lastTouch ?? m.lastGoal ?? 0];
    const gap = Math.hypot(car.x - b.x, car.y - b.y);
    const near = 1 - MathUtils.smoothstep(gap, 65, 205);
    const follow = (1 - t) * near;
    const dist = (177 - 47 * t + gap * follow * 0.45) * Math.max(1, 0.91 / cam.aspect);
    const x = b.x - dir * 12 + follow * 0.4 * (car.x - b.x);
    const y = b.y + follow * 0.4 * (car.y - b.y);
    const z = 20 + b.z * 0.74;
    cam.fov = 54;
    cam.position.set(x - dir * dist * Math.cos(angle), z + dist * 0.47, y + dist * Math.sin(angle));
    cam.lookAt(x, z, y);
  }

  private drive(m: Match, team: Team, dt: number, snap: boolean, track: boolean, reduced: boolean) {
    const c = m.cars[team];
    const b = m.ball;
    const dx = b.x - c.x;
    const dy = b.y - c.y;
    const distance = Math.hypot(dx, dy);
    const camera = this.lens;
    const narrow = clamp((1.6 - camera.aspect) * 1.35, 0, 1);

    const follow = (from: number, to: number, rate: number) =>
      snap ? to : damp(from, to, rate, dt);

    const bearing = Math.atan2(dy, dx);
    const target = track ? bearing : c.angle;
    const wish = track && distance <= 10 && !snap ? this.heading : target;
    const error = turn(this.heading, wish);
    const limit = (track ? 3.65 : 5.4) * dt;
    const travel = error * (1 - Math.exp(-dt * (track ? 8 : 12)));
    this.heading = snap ? wish : this.heading + clamp(travel, -limit, limit);
    const fx = Math.cos(this.heading);
    const fz = Math.sin(this.heading);
    const speed = Math.hypot(c.vx, c.vy);
    this.speed = reduced ? 0 : follow(this.speed, clamp((speed - 91) / 49, 0, 1), 5);
    const close = 1 - MathUtils.smoothstep(distance, 22, 82);
    const above = track ? clamp((c.z - b.z) / 20, 0, 1) : 0;
    const intro = m.phase === "kickoff" && !reduced ? MathUtils.smoothstep(m.phaseTime, 0.3, 2) : 0;
    this.height = follow(
      this.height,
      42 + (m.sport === "basketball" ? 11 : 0) + 18 * close + narrow * 5 + intro * 4 + 10 * above,
      9,
    );
    this.z = follow(this.z, c.z, 18);

    const back = 82 + narrow * 11 + this.speed * 4 + intro * 7;
    const height = this.height + this.z * 1.12;
    camera.fov = 60 + 3 * this.speed + narrow * 6;
    const slope = Math.tan(degToRad(camera.fov / 2));
    const down = Math.atan2(height - this.z - 5, back) - Math.atan(slope * 0.425);
    const forward = Math.max(1, back + dx * fx + dy * fz);
    const lift = Math.atan2(height - b.z - 10, forward) + Math.atan(0.57 * slope);
    const pitch = track && forward > 50 ? clamp(lift, down - 0.1, down) : down;
    camera.position.set(c.x - fx * back, height, c.y - fz * back);
    camera.lookAt(c.x, height - Math.tan(pitch) * back, c.y);
  }

  update(
    m: Match,
    team: Team,
    aspect: number,
    dt: number,
    wide: boolean,
    inverted: boolean,
    shake: number,
    reduced = false,
    track = false,
    replay?: { impactY: number; progress: number },
  ) {
    const snap = this.reset || m.phase === "kickoff" || !dt;
    const camera = this.lens;
    camera.aspect = aspect;
    camera.near = 1;
    camera.far = 4200;
    this.time += dt;

    if (m.phase !== "goal") {
      this.pull = 0;
    }

    if (replay) {
      this.replay(m, replay.impactY, replay.progress);
    } else if (m.phase === "goal") {
      this.goal(m, reduced);
    } else if (wide) {
      this.overlook(m, team, dt, snap, reduced);
    } else {
      this.drive(m, team, dt, snap, track, reduced);
    }

    if (m.phase === "goal" && !reduced) {
      this.chaseBlast(m, GOAL_TIME - m.phaseTime, !replay);
    }

    this.reset = false;

    if (inverted) {
      camera.rotateZ(Math.PI);
    }

    if (shake && !reduced) {
      const kick = wide && m.phase === "play" && !replay ? shake * 0.35 : shake;
      camera.rotateX(kick * Math.sin(this.time * 127));
      camera.rotateY(kick * Math.cos(this.time * 91));
    }

    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
