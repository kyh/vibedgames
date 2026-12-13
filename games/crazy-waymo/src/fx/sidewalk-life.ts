import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import type { CityModel } from "../world/city.ts";
import type { SolidIndex } from "../world/solid-index.ts";
import { walkFor } from "../world/roads.ts";
import { Rng } from "../shared/rng.ts";
import { liveQuality } from "../render/quality.ts";

const jackets = [0xe8_74_55, 0x4e_b4_b5, 0xff_ba_43, 0x69_7e_c3, 0xb8_6a_95];

const makeWalker = () => {
  const parts: THREE.BufferGeometry[] = [];

  const add = (
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    color: number,
    swing = 0,
  ) => {
    const part = geo.toNonIndexed();
    part.translate(x, y, z);
    const { count } = part.getAttribute("position");
    const tint = new THREE.Color(color);
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i += 1) {
      tint.toArray(colors, i * 3);
    }

    part.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    part.setAttribute("swing", new THREE.BufferAttribute(new Float32Array(count).fill(swing), 1));
    parts.push(part);
  };

  const dark = 0x21_29_42;
  add(new THREE.CylinderGeometry(0.194, 0.155, 0.43, 7), 0, 0.78, 0, 0xff_ff_ff);
  add(new THREE.SphereGeometry(0.164, 8, 5), 0, 1.132, 0.012, 0xcc_91_68);
  add(new THREE.SphereGeometry(0.176, 8, 4, 0, Math.PI * 2, 0, 1.51), 0, 1.153, 0, dark);
  add(new THREE.BoxGeometry(0.26, 0.038, 0.14), 0, 1.174, 0.127, dark);
  add(new THREE.BoxGeometry(0.26, 0.31, 0.135), 0, 0.8, -0.155, dark);

  for (const sign of [-1, 1]) {
    add(new THREE.BoxGeometry(0.114, 0.525, 0.139), sign * 0.086, 0.339, 0, dark, sign);
    add(new THREE.BoxGeometry(0.134, 0.102, 0.207), sign * 0.086, 0.057, 0.029, 0xda_e3_e5, sign);
    add(new THREE.BoxGeometry(0.103, 0.39, 0.113), sign * 0.225, 0.775, 0, 0xff_ff_ff, -sign * 2);
    add(new THREE.BoxGeometry(0.093, 0.094, 0.104), sign * 0.225, 0.545, 0, 0xcc_91_68, -sign * 2);
  }

  return mergeGeometries(parts);
};

export class SidewalkLife {
  readonly mesh: THREE.InstancedMesh;
  private readonly clock = { value: 0 };
  private cx = Infinity;
  private cz = Infinity;
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly rng = new Rng(0);
  private readonly routes: THREE.InstancedBufferAttribute;
  constructor(mobile: boolean) {
    const limit = mobile ? 24 : 48;
    const geo = makeWalker();
    this.routes = new THREE.InstancedBufferAttribute(new Float32Array(limit * 2), 2);
    geo.setAttribute("route", this.routes);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.93, vertexColors: true });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWalkTime = this.clock;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute float swing;\nattribute vec2 route;\nuniform float uWalkTime;",
        )
        .replace(
          "#include <begin_vertex>",
          `
#include <begin_vertex>
float beat = uWalkTime * 0.57 + route.x;
float stride = sin(beat) * 1.7;
float facing = cos(beat);
float walk = sin(stride * 9.0);
float arm = step(1.5,abs(swing));
float reach = (mix(0.59,0.95,arm)-position.y)*0.32;
transformed.z += sign(swing)*walk*reach;
transformed.y += max(0.0,sign(swing)*cos(stride*9.0))*0.065*(1.0-arm);
float turn = smoothstep(-0.18,0.18,facing)*3.141593;
transformed.xz = mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*transformed.xz;
float fade = 1.0-smoothstep(46.0,66.0,distance(cameraPosition,instanceMatrix[3].xyz));
transformed *= fade;
transformed.y += stride * route.y;
transformed.z -= stride;
`,
        )
        .replace(
          "#include <color_vertex>",
          `#include <color_vertex>
if (color.b < 0.99) vColor.rgb = color.rgb;`,
        );
    };

    this.mesh = new THREE.InstancedMesh(geo, mat, limit);
    this.mesh.name = "sidewalk-pedestrians";
    this.mesh.visible = false;
    this.mesh.count = 0;
    this.mesh.receiveShadow = true;
  }

  update(city: CityModel, solids: SolidIndex, position: THREE.Vector3, dt: number) {
    this.clock.value += dt;
    const cx = Math.floor(position.x / 20);
    const cz = Math.floor(position.z / 20);

    if (cx === this.cx && cz === this.cz) {
      return;
    }

    this.cx = cx;
    this.cz = cz;
    const { mesh } = this;
    mesh.count = 0;

    const radius = liveQuality().detailScale < 0.6 ? 3 : 4;

    for (let dx = -radius; dx <= radius; dx += 1) {
      for (let dz = -radius; dz <= radius; dz += 1) {
        if (mesh.count >= this.routes.count) {
          break;
        }

        this.place(city, solids, cx + dx, cz + dz);
      }
    }

    mesh.visible = mesh.count > 0;

    if (!mesh.visible) {
      return;
    }

    mesh.instanceMatrix.needsUpdate = true;

    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }

    this.routes.needsUpdate = true;
    mesh.computeBoundingSphere();

    if (mesh.boundingSphere) {
      mesh.boundingSphere.radius += 2;
    }
  }

  private place(city: CityModel, solids: SolidIndex, gx: number, gz: number) {
    const { rng, mesh } = this;
    rng.reseed(165_137 * gx + gz);
    const hit = city.network.nearest((gx + 0.5) * 20, (gz + 0.5) * 20, 11);

    if (!hit || hit.s < 4 || hit.s > hit.edge.len - 4) {
      return;
    }

    const { tx, tz, edge } = hit;
    const off = (edge.half + walkFor(edge.half) - 0.36) * (rng.chance(0.5) ? 1 : -1);
    const x = hit.x - tz * off;
    const z = hit.z + tx * off;
    const y = city.heightAt(x, z) + 0.08;
    let slope = 0;

    for (const d of [-1.8, -0.9, 0, 0.9, 1.8]) {
      const wx = x + d * tx;
      const wz = z + d * tz;
      const near = city.network.nearest(wx, wz, 14);
      const h = city.heightAt(wx, wz) + 0.08;

      if (
        !near ||
        near.edge !== edge ||
        near.dist < edge.half + 0.74 ||
        city.waterHeightAt(wx, wz) !== null ||
        solids.hitAt(wx, wz, h + 0.6)
      ) {
        return;
      }

      if (d === -1.8) {
        slope = (h - y) / 1.8;
      }

      if (Math.abs(h - y + d * slope) > 0.09 || Math.abs(slope) > 0.2) {
        return;
      }
    }

    this.matrix.makeRotationY(Math.atan2(tx, tz)).setPosition(x, y, z);
    mesh.setMatrixAt(mesh.count, this.matrix);
    mesh.setColorAt(mesh.count, this.color.setHex(rng.pick(jackets)));
    this.routes.setXY(mesh.count, rng.range(0, Math.PI * 2), slope);
    mesh.count += 1;
  }
}
