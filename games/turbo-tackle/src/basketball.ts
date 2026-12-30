import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from "three";
import { Scenery } from "./scenery.ts";
import { HEIGHT, HOOP, MID_Y, NET_X, WIDTH } from "./sport.ts";

const dark = "#111534";
const snow = "#fff7dd";

const rim = (frame: Scenery, net: Scenery) => {
  const { tube, inset, height, radius } = HOOP;

  const loop: (angle: number, r: number, y: number) => [number, number, number] = (angle, r, y) => [
    inset + r * Math.cos(angle),
    y,
    r * Math.sin(angle),
  ];

  for (let i = 0; i < 24; i += 1) {
    const a = (i * Math.PI) / 12;
    const b = a + Math.PI / 12;

    for (const [offset, color] of [
      [tube, "#ff6320"],
      [-tube, "#ac2e26"],
    ] as const) {
      const r = radius + offset;
      frame.face(
        color,
        loop(a, r, height - tube),
        loop(b, r, height - tube),
        loop(b, r, height + 1),
        loop(a, r, height + 1),
      );
      frame.face(
        "#ffae41",
        loop(a, r, height + 1),
        loop(b, r, height + 1),
        loop(b, radius, height + tube),
        loop(a, radius, height + tube),
      );
      frame.face(
        "#89203b",
        loop(a, r, height - tube),
        loop(b, r, height - tube),
        loop(b, radius, height - tube),
        loop(a, radius, height - tube),
      );
    }

    if (i % 2 === 0) {
      for (const sign of [-1, 1]) {
        const tint = sign === 1 ? "#fff8d6" : "#abbae2";
        const knot = loop(a + (sign * Math.PI) / 6, radius * 0.67, -11);
        net.beam(loop(a, radius, -1), knot, 1.08, tint);
        net.beam(knot, loop(a, radius * 0.64, -21), 0.98, tint);
      }

      net.beam(loop(a, radius * 0.64, -21), loop(a + Math.PI / 6, radius * 0.64, -21), 1.2, snow);
    }
  }
};

const basket = (left: boolean, color: string) => {
  const { boardInset: x, boardWidth: w, boardBottom: base, boardTop: top } = HOOP;
  const middle = (top + base) / 2;
  const frame = new Scenery();
  const net = new Scenery();
  frame.bar([1, 19, 0], [6, 38, 13], color, dark);
  frame.bar([1, 45, 0], [4, 36, 7], "#465477", dark);
  frame.beam([1, 29, 0], [x, 49, 0], 5, "#7184ac", dark);
  frame.bar([x / 2, 53, 0], [x, 4, 6], "#697fa0", dark);
  frame.bar([x + 1, 42, 0], [9, 5, 14], "#e74522", "#a13036", "#ffa82c");

  for (const y of [base, top]) {
    frame.bar([x, y, 0], [4, 4, w + 4], color, dark, "#ffda99");
    frame.bar([x + 2.3, y, 0], [0.4, 1.7, w + 2], snow, snow);
  }

  for (const sign of [-1, 1]) {
    frame.bar([x, middle, (sign * w) / 2], [4, top - base, 4], color, dark);
    frame.bar([x + 2.3, middle, (sign * w) / 2], [0.4, top - base, 1.8], snow, snow);
    frame.bar([x + 1, 54, sign * 16], [2, 19, 2.3], snow, dark);
    frame.bar([x + 1.5, base - 2, sign * 24], [5, 4, 29], color, dark);
  }

  frame.bar([x + 1, 64, 0], [2, 2.3, 34], snow, dark);
  frame.bar([x + 1, 45, 0], [2, 2.3, 34], snow, dark);
  frame.bar([x, top + 2.6, 0], [3, 1.2, 46], "#fc3643", dark);

  rim(frame, net);

  const board = new Mesh(
    new PlaneGeometry(w, top - base),
    new MeshBasicMaterial({
      color: "#161d48",
      transparent: true,
      opacity: 0.69,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
    }),
  );

  board.position.set(x, middle, 0);
  board.rotation.y = Math.PI / 2;
  const lace = net.mesh();
  lace.position.y = HOOP.height;
  const stand = new Group();
  stand.position.set(left ? 0 : WIDTH, 0, MID_Y);
  stand.rotation.y = left ? 0 : Math.PI;

  const center = new Vector3();
  const hoopX = left ? HOOP.inset : WIDTH - HOOP.inset;

  for (const mesh of [frame.mesh(), board, lace]) {
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      center.set(hoopX, HOOP.height, MID_Y).applyMatrix4(camera.matrixWorldInverse);
      const inside = left ? camera.position.x : WIDTH - camera.position.x;
      const behind = inside < HOOP.boardInset + 5 && camera.position.y < 95;
      mesh.geometry.setDrawRange(0, behind || -center.z < 95 ? 0 : Infinity);
    };

    stand.add(mesh);
  }

  return { lace, stand };
};

const rafters = () => {
  const steel = new Scenery();
  steel.face(
    dark,
    [-180, 140, -170],
    [WIDTH + 180, 140, -170],
    [WIDTH + 180, 140, HEIGHT + 170],
    [-180, 140, HEIGHT + 170],
  );

  for (const z of [-116, HEIGHT + 116]) {
    steel.face("#181835", [-180, 0, z], [WIDTH + 180, 0, z], [WIDTH + 180, 141, z], [-180, 141, z]);
  }

  for (const x of [-155, WIDTH + 155]) {
    steel.face(
      "#181835",
      [x, 0, -170],
      [x, 0, HEIGHT + 170],
      [x, 141, HEIGHT + 170],
      [x, 141, -170],
    );
  }

  for (let x = -60; x <= WIDTH + 60; x += 52) {
    steel.bar([x, 128, MID_Y], [3, 10, HEIGHT + 200], "#222a53", "#454679", "#363067");

    for (const side of [-1, 1]) {
      const z = MID_Y + side * (MID_Y - 45);
      steel.bar([x + 16, 130, z], [26, 4, 12], "#485181", "#536791");
      steel.bar([x + 16, 127, z], [25, 2, 10], snow, "#fffadf");
      const tint = x < NET_X ? "#217bdd" : "#d94528";
      steel.face(tint, [x + 7, 134, z], [x + 23, 134, z], [x + 23, 107, z], [x + 7, 107, z]);
      steel.face(tint, [x + 7, 107, z], [x + 23, 107, z], [x + 15, 103, z]);
      steel.face(
        snow,
        [x + 10, 117, z + 0.2],
        [x + 15, 125, z + 0.2],
        [x + 20, 117, z + 0.2],
        [x + 15, 112, z + 0.2],
      );
    }
  }

  const mesh = steel.mesh();
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    mesh.geometry.setDrawRange(0, camera.position.y < 100 ? Infinity : 0);
  };

  return mesh;
};

export const addBaskets = (group: Group) => {
  const blue = basket(true, "#32a1ff");
  const coral = basket(false, "#ff562a");
  group.add(blue.stand, coral.stand, rafters());

  return (netX: number, age: number) => {
    const bounce = age >= 0 ? Math.exp(-age * 6) * Math.sin(age * 19) * 0.57 : 0;
    blue.lace.scale.y = netX === 0 ? 1 + bounce : 1;
    coral.lace.scale.y = netX === WIDTH ? 1 + bounce : 1;
  };
};
