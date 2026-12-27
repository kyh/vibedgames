import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { mount } from "./atelier.ts";

const ink = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });

export const sculpt = () => {
  const parts: T.BufferGeometry[] = [];

  const add = (g: T.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.rotateX(rx);
    geo.rotateY(ry);
    geo.rotateZ(rz);
    geo.translate(x, y, z);

    if (!geo.hasAttribute("color")) {
      const tint = new T.Color(color);
      const normal = geo.getAttribute("normal");
      const data = [];

      for (let i = 0; i < normal.count; i += 1) {
        const t = normal.getY(i) + 0.32 * normal.getX(i) + 0.35 * normal.getZ(i) > -0.1 ? 1 : 0.55;
        data.push(tint.r * t, tint.g * t, tint.b * t);
      }

      geo.setAttribute("color", new T.Float32BufferAttribute(data, 3));
    }

    geo.deleteAttribute("uv");
    parts.push(geo);
  };

  const oval = (
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rot = 0,
  ) => {
    add(new T.SphereGeometry(1, 18, 12).scale(w, h, d), color, x, y, z, 0, 0, rot);
  };

  const curve = (color: number, r: number, ...path: [number, number, number][]) => {
    add(
      new T.TubeGeometry(new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p))), 14, r, 6),
      color,
    );
  };

  return { add, oval, curve, bake: () => mergeGeometries(parts) };
};

type Tools = ReturnType<typeof sculpt>;

export const painted = (parent: T.Object3D, key: string, build: (tools: Tools) => void) =>
  mount(
    parent,
    key,
    () => {
      const tools = sculpt();
      build(tools);

      return tools.bake();
    },
    ink,
  );
