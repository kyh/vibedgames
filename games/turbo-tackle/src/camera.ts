import { MathUtils, PerspectiveCamera } from "three";
import type { Match, Team } from "./sim.ts";

const { clamp, damp, degToRad } = MathUtils;

const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class ChaseCamera {
  readonly lens = new PerspectiveCamera(56, 16 / 9, 1, 1500);
  private heading = 0;
  private height = 0;
  private speed = 0;
  private z = 0;
  private reset = true;
  private focusX = 0;
  private focusZ = 0;
  private range = 0;
  private time = 0;

  snap() {
    this.reset = true;
  }

  private overlook(m: Match, team: Team, dt: number, snap: boolean) {
    const c = m.cars[team];
    const b = m.ball;
    const dx = b.x - c.x;
    const dz = b.y - c.y;
    const yaw = team * Math.PI - 0.94;
    const x = Math.cos(yaw);
    const z = Math.sin(yaw);
    const camera = this.lens;
    camera.fov = 47;
    const pitch = 0.72;
    const cos = Math.cos(pitch);
    const sin = Math.sin(pitch);
    const slope = Math.tan(degToRad(camera.fov / 2));
    const weight = snap ? 1 : 1 - Math.exp(-dt * 11);
    this.focusX += (c.x + dx * 0.48 - this.focusX) * weight;
    this.focusZ += (c.y + dz * 0.48 - this.focusZ) * weight;

    const fit = (px: number, py: number, pz: number, r: number) => {
      const side = -(px - this.focusX) * z + (pz - this.focusZ) * x;
      const along = (px - this.focusX) * x + (pz - this.focusZ) * z;
      const vertical = along * sin + (py - 6) * cos;
      const forward = along * cos - (py - 6) * sin;
      const width = (Math.abs(side) + r) / (camera.aspect * 0.85);
      const height = (Math.abs(vertical) + r) / 0.73;

      return Math.max(width, height) / slope - forward;
    };

    const minimum = Math.max(fit(c.x, 5 + c.z, c.y, 17), fit(b.x, 10 + b.z, b.y, 12));
    const desired = Math.max(201 + Math.hypot(dx, dz) * 0.42, minimum * 1.07);
    this.range = Math.max(minimum, this.range + (desired - this.range) * weight);
    camera.position.set(
      this.focusX - x * this.range * cos,
      6 + this.range * sin,
      this.focusZ - z * this.range * cos,
    );
    camera.lookAt(this.focusX, 6, this.focusZ);
  }

  private goal(m: Match, reduced: boolean) {
    const cam = this.lens;
    const sign = m.lastGoal === 0 ? 1 : -1;
    const net = sign === 1 ? 400 : 0;
    const progress = reduced ? 0.5 : MathUtils.smoothstep(1.75 - m.phaseTime, 0, 1.75);
    const back = Math.max(111, 118 / cam.aspect) + progress * 10;
    const side = (m.ball.y > 120 ? -1 : 1) * (39 - 29 * progress);
    cam.fov = 51;
    cam.position.set(net - sign * back, 43 + 12 * progress, 120 + side);
    cam.lookAt(net, 39, 120 + (m.ball.y - 120) * 0.17);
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
    const close = 1 - MathUtils.smoothstep(distance, 23, 78);
    const intro = m.phase === "kickoff" && !reduced ? MathUtils.smoothstep(m.phaseTime, 0.3, 2) : 0;
    this.height = follow(this.height, 30 + 17 * close + narrow * 4 + intro * 4, 8);
    this.z = follow(this.z, c.z, 18);

    const back = 88 + narrow * 5 + this.speed * 3 + intro * 9;
    const height = this.height + this.z * 1.24;
    camera.fov = 63 + 2 * this.speed + narrow * 5;
    const slope = Math.tan(degToRad(camera.fov / 2));
    const down = Math.atan2(height - this.z - 5, back) - Math.atan(slope * 0.42);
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
  ) {
    const snap = this.reset || m.phase === "kickoff" || !dt;
    const camera = this.lens;
    camera.aspect = aspect;
    this.time += dt;

    if (m.phase === "goal") {
      this.goal(m, reduced);
    } else if (wide) {
      this.overlook(m, team, dt, snap);
    } else {
      this.drive(m, team, dt, snap, track, reduced);
    }

    this.reset = false;

    if (inverted) {
      camera.rotateZ(Math.PI);
    }

    if (shake && !reduced) {
      camera.rotateX(shake * Math.sin(this.time * 127));
      camera.rotateY(shake * Math.cos(this.time * 91));
    }

    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
