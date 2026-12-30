import * as THREE from "three";
import type { Car, Team } from "./sim.ts";
import type { Bursts } from "./particles.ts";
import { Wake } from "./trails.ts";
import type { TireMarks } from "./tire-marks.ts";
import { createCar } from "./sprites.ts";

const material = (color: string) => new THREE.MeshBasicMaterial({ color });

const flat = (inner: number, outer: number, color: string, opacity = 1) => {
  const geometry = inner
    ? new THREE.RingGeometry(inner, outer, 32)
    : new THREE.CircleGeometry(outer, 24);

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color,
      depthWrite: opacity === 1,
      opacity,
      transparent: opacity < 1,
    }),
  );

  mesh.rotation.x = -Math.PI / 2;

  return mesh;
};

export const texture = () => {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");

  if (!ctx) {
    throw new Error("Missing 2D canvas");
  }

  const ramp = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  ramp.addColorStop(0, "#fff");
  ramp.addColorStop(0.47, "#ffffffdc");
  ramp.addColorStop(0.78, "#ffffff70");
  ramp.addColorStop(1, "#ffffff00");
  ctx.fillStyle = ramp;
  ctx.fillRect(0, 0, 64, 64);

  return new THREE.CanvasTexture(c);
};

let soft: THREE.CanvasTexture | undefined;

export const lightPool = (color: string, opacity: number, additive = true) => {
  soft ??= texture();

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      color,
      depthWrite: false,
      map: soft,
      opacity,
      transparent: true,
    }),
  );

  mesh.rotation.x = -Math.PI / 2;

  return mesh;
};

export const shadow = () => lightPool("#050932", 0.8, false);
export const ballIndicator = () => flat(11.5, 12.5, "#fffada");

export const makePad = (x: number, z: number) => {
  const base = new THREE.Group();
  base.position.set(x, 0.1, z);
  const disc = flat(0, 7.1, "#22324b");
  const light = flat(5, 6.1, "#ffb622");
  light.position.y = 0.09;
  const center = flat(0, 3.9, "#ffed8f");
  center.position.y = 0.2;
  const symbol = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(2.5), material("#fff3a1"));
  core.scale.set(1, 0.68, 1);
  const cap = new THREE.Mesh(new THREE.OctahedronGeometry(2.6), material("#ffa218"));
  cap.position.y = -0.6;
  cap.scale.set(1, 0.5, 1);
  const halo = lightPool("#ffc03b", 0.6);
  halo.scale.setScalar(11);
  light.add(halo);
  halo.rotation.x = 0;
  halo.position.set(0, 0, 0.12);
  symbol.add(core, cap);
  base.add(disc, light, center, symbol);

  return { base, center, light, symbol };
};

const thruster = (team: Team, side: number) => {
  const socket = new THREE.Group();
  socket.position.set(-15.7, 2.5, 4.6 * side);
  const burn = new THREE.Group();
  socket.add(burn);

  const shell = new THREE.Mesh(
    new THREE.ConeGeometry(1.75, 12, 7),
    material(team === 0 ? "#3abaff" : "#ff601c"),
  );

  shell.material.transparent = true;
  shell.material.depthWrite = false;
  shell.material.opacity = 0.54;
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.02, 8, 7), material("#fffbb7"));
  shell.position.x = -6;
  core.position.x = -4;
  shell.rotation.z = Math.PI / 2;
  core.rotation.z = Math.PI / 2;

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      blending: THREE.AdditiveBlending,
      color: team === 0 ? "#83e6ff" : "#ffc463",
      depthWrite: false,
      map: soft,
      opacity: 0.6,
    }),
  );

  halo.scale.set(5.5, 5.5, 1);
  halo.position.x = -1.7;
  burn.add(shell, core, halo);
  const point = new THREE.Vector3();
  const wake = new Wake(1.85, 0.19);

  const update = (t: number, active: boolean, dash: boolean, reduced: boolean) => {
    socket.visible = active;
    burn.scale.x = 1;

    if (reduced) {
      wake.clear();

      return;
    }

    burn.scale.x = (dash ? 1.5 : 1) + Math.sin(t * 58 + side) * 0.18;
    socket.getWorldPosition(point);
    wake.update(point, t, active, team);
  };

  return { socket, update, wake };
};

export const makeDriver = (team: Team) => {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  const vehicle = createCar(team);
  const shade = shadow();
  const landingRing = flat(12.8, 13.8, "#fffbda", 0.86);
  const echo = flat(10.9, 11.5, "#fffbda", 0.66);
  landingRing.add(echo);
  landingRing.position.y = 0.26;
  const flame = lightPool(team === 0 ? "#22acff" : "#ff6a23", 0.44);
  flame.position.set(-20, 0.38, 0);
  flame.scale.set(14, 11, 1);
  const jets = [thruster(team, -1), thruster(team, 1)];
  const body = new THREE.Group();
  const axis = new THREE.Vector3();
  root.add(chassis, ...jets.map((jet) => jet.wake.mesh));
  chassis.add(body, shade, flame, landingRing);
  vehicle.add(...jets.map((jet) => jet.socket));
  vehicle.position.y = -5;
  body.add(vehicle);
  let lifted = false;
  let settle = 0;
  let driftAt = 0;
  let pitch = 0;

  const clear = () => {
    lifted = false;
    settle = 0;
    driftAt = 0;
    pitch = 0;

    for (const jet of jets) {
      jet.wake.clear();
    }
  };

  const contact = (car: Car, t: number, slip: number, particles: Bursts, marks: TireMarks) => {
    const landing = lifted && !car.z;
    lifted = car.z > 0;

    if (landing) {
      settle = 0.23;
      particles.turf(car, true);
    }

    const speed = Math.hypot(car.vx, car.vy);

    if (car.roll > 0 && t >= driftAt) {
      particles.shed(car);
      driftAt = t + 0.03;
    }

    if (!lifted && speed > 37 && (Math.abs(slip) > 23 || landing) && t >= driftAt) {
      particles.turf(car, false);
      marks.add(car, Math.min(7, 3 + speed * 0.019));
      driftAt = t + 0.038;
    }
  };

  const update = (
    car: Car,
    t: number,
    dt: number,
    active: boolean,
    reduced: boolean,
    particles: Bursts,
    marks: TireMarks,
  ) => {
    chassis.position.set(car.x, 0, car.y);
    chassis.rotation.y = -car.angle;
    vehicle.update(car, active ? dt : 0, reduced);
    const slip = car.vy * Math.cos(car.angle) - car.vx * Math.sin(car.angle);

    if ((active || car.blown > 0) && !reduced) {
      contact(car, t, slip, particles, marks);
    }

    settle = Math.max(0, settle - dt);
    const bounce = Math.sin((0.23 - settle) * 29) * settle;
    body.scale.y = 1 - bounce * 0.62;
    body.position.y = 5 * body.scale.y + car.z;
    landingRing.visible = active && car.z > 3;
    shade.position.set(-car.z * 0.18, 0.19, -car.z * 0.09);
    shade.scale.set(22 + 0.08 * car.z, 13 + 0.08 * car.z, 1);
    shade.material.opacity = Math.max(0.3, 0.89 - car.z * 0.018);
    const tilt = reduced || !active ? 0 : 1;
    const lift = car.boosting ? 0.26 : 0;
    const target = THREE.MathUtils.clamp(lift + car.vz / 360, -0.24, 0.43);
    const clearance = THREE.MathUtils.smoothstep(car.z, 0, 8);
    pitch = tilt && car.z > 0 ? THREE.MathUtils.damp(pitch, target, 16, dt) : 0;
    body.rotation.set((-slip * tilt) / 940, 0, pitch * clearance);

    if (car.dash && tilt) {
      const dir = Math.sin(car.dashAngle - car.angle) < -0.01 ? -1 : 1;
      const roll = dir * (1 - car.dash / 0.16) * 2 * Math.PI;
      body.rotation.set(roll, 0, 0);
      body.position.y = Math.max(body.position.y, 5 + Math.abs(Math.sin(roll)) * 5.2);
    }

    if (car.roll > 0) {
      const away = car.heading - car.angle;
      const sin = Math.sin(car.roll);
      axis.set(Math.sin(away), 0, -Math.cos(away));
      body.quaternion.setFromAxisAngle(axis, car.roll);
      const nose = Math.abs(axis.z * sin) * 15;
      const door = Math.abs(axis.x * sin) * 8;
      body.position.y = car.z + nose + door + Math.abs(Math.cos(car.roll)) * 5;
    }

    const firing = active && (car.boosting || car.dash > 0);
    flame.visible = firing && car.z < 12;
    flame.material.opacity = 0.43 * (1 - car.z / 12);

    for (const jet of jets) {
      jet.update(t, firing, car.dash > 0, reduced);
    }
  };

  return { clear, root, update };
};
