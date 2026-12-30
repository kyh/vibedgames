import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RingGeometry,
  ShaderMaterial,
  SRGBColorSpace,
} from "three";
import type { Scene } from "three";
import { courts } from "./map.ts";
import { PaperMesh, stock } from "./paper-mesh.ts";
import type { Match, Team } from "./sim.ts";

const { ink, shade, paper, blue, red } = stock;
const MINT = 0x22_cc_94;

const insignia = (tone: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 512;
  const pen = canvas.getContext("2d");

  if (!pen) {
    throw new Error("Canvas drawing is unavailable.");
  }

  const team = `#${tone.toString(16)}`;
  const folds = pen.createLinearGradient(0, 0, 615, 512);
  folds.addColorStop(0, tone === blue ? "#4779ff" : "#ff6943");
  folds.addColorStop(0.49, team);
  folds.addColorStop(0.83, tone === blue ? "#1c36ac" : "#d32d2a");
  folds.addColorStop(1, team);
  pen.fillStyle = folds;
  pen.fillRect(0, 0, 768, 512);
  pen.strokeStyle = "#fffbee2b";
  pen.lineWidth = 2;
  pen.beginPath();

  for (let i = -512; i < 768; i += 32) {
    pen.moveTo(i, 0);
    pen.lineTo(i + 512, 512);
    pen.moveTo(i, 512);
    pen.lineTo(i + 512, 0);
  }

  pen.stroke();
  pen.strokeStyle = "#101945";
  pen.lineWidth = 16;
  pen.strokeRect(0, 0, 768, 512);
  pen.strokeStyle = "#fffdf0";
  pen.lineWidth = 7;
  pen.strokeRect(25, 25, 718, 462);
  pen.fillStyle = "#fffdf0";
  pen.fillRect(60, 25, 13, 462);
  pen.fillRect(695, 25, 13, 462);

  for (let i = 0; i < 5; i += 1) {
    const y = i * 94 + 69;
    pen.fillStyle = "#101945";
    pen.beginPath();
    pen.arc(42, y, 9, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = "#fffdf0";
    pen.fillRect(2, y - 4, 41, 8);
  }

  for (let i = 0; i < 6; i += 1) {
    pen.fillRect(104 + i * 22, 47, 13, 27);
    pen.fillRect(546 + i * 22, 438, 13, 27);
  }

  pen.translate(177, 91);
  pen.scale(5, 5);

  const stamp = (...vertices: [number, number][]) => {
    pen.beginPath();

    for (const [x, y] of vertices) {
      pen.lineTo(x, y);
    }

    pen.fill();
  };

  stamp([4, 25], [78, 4], [53, 61], [37, 44], [19, 50], [26, 33]);
  pen.fillStyle = team;
  stamp([78, 4], [19, 50], [26, 33]);
  stamp([78, 4], [30, 39], [53, 61]);
  pen.fillStyle = "#fffdf0";
  stamp([71, 11], [36, 39], [52, 55]);
  pen.lineWidth = 3;
  pen.stroke(new Path2D("M2 42 16 36 M1 62 25 53 M20 65 35 57"));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;

  return texture;
};

const flagCloth = (tone: number) => {
  const geometry = new PlaneGeometry(1, 1, 16, 6);
  const map = insignia(tone);

  const cloth = new Mesh(
    geometry,
    new MeshLambertMaterial({
      emissive: 0xff_ff_ff,
      emissiveIntensity: 0.21,
      emissiveMap: map,
      flatShading: true,
      map,
      side: DoubleSide,
    }),
  );

  const vertices = geometry.getAttribute("position").count;
  const position = new BufferAttribute(new Float32Array((vertices + 4) * 3), 3);
  position.setUsage(DynamicDrawUsage);
  position.setXYZ(vertices, -0.05, 0, 0);
  position.setXYZ(vertices + 1, 0.05, 0, 0);
  position.setXYZ(vertices + 2, -0.05, 3.4, 0);
  position.setXYZ(vertices + 3, 0.05, 3.4, 0);
  geometry.setAttribute("position", position);
  const cast = new BufferGeometry();
  cast.setAttribute("position", position);
  cast.setIndex([
    ...(geometry.index?.array ?? []),
    vertices,
    vertices + 1,
    vertices + 2,
    vertices + 2,
    vertices + 1,
    vertices + 3,
  ]);
  const uv = geometry.getAttribute("uv");

  const flutter = (t: number, speed = 0) => {
    const gust = 0.88 + 0.19 * Math.sin(1.6 * t) + 0.09 * Math.cos(3.42 * t) + speed * 0.025;

    for (let i = 0; i < vertices; i += 1) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      const phase = 8.2 * u - 5.5 * t + 0.72 * v + Math.sin(1.6 * t) * 0.61;
      const notch = Math.max(0, u - 0.68) * (1 - Math.abs(2 * v - 1));
      position.setXYZ(
        i,
        (2.18 + 0.04 * Math.sin(phase)) * u - 1.22 * notch,
        1.76 + 1.36 * v + (Math.sin(phase) * 0.105 * gust - 0.12) * u,
        (0.22 * Math.sin(phase + 0.8) + 0.056 * Math.sin(1.8 * phase)) * u * gust,
      );
    }

    position.needsUpdate = true;
  };

  flutter(0);

  return { cast, cloth, flutter };
};

const flagShadow = (geometry: BufferGeometry) => {
  const shadow = new Mesh(
    geometry,
    new ShaderMaterial({
      depthWrite: false,
      fragmentShader: `
    void main(){
      gl_FragColor=vec4(0.025,0.047,0.21,0.168);
      #include <colorspace_fragment>
    }`,
      side: DoubleSide,
      transparent: true,
      vertexShader: `
    void main(){
      vec3 p=(modelMatrix*vec4(position,1.)).xyz;
      p.xz+=p.y*vec2(0.76,-0.56);
      gl_Position=projectionMatrix*viewMatrix*vec4(p.x,0.012,p.z,1.);
    }`,
    }),
  );

  shadow.frustumCulled = false;
  shadow.material.forceSinglePass = true;

  return shadow;
};

const mast = (tone: number) => {
  const pole = new PaperMesh();
  pole.upright(ink, [0, 0, 0, 72, 72, 14], [0, 3170, 0, 60, 60, 12]);

  for (const y of [325, 425, 1715, 3060, 3160]) {
    pole.upright(tone, [0, y, 0, 95, 95, 16], [0, y + 65, 0, 95, 95, 16]);
  }

  pole.upright(paper, [0, 540, 0, 78, 78, 15], [0, 1675, 0, 78, 78, 15]);
  pole.upright(tone, [0, 3225, 0, 20, 20, 3], [0, 3315, 0, 168, 168, 4]);
  pole.upright(paper, [0, 3315, 0, 168, 168, 4], [0, 3490, 0, 4, 4, 1]);
  const root = pole.build();
  root.scale.setScalar(0.001);

  return root;
};

const flagStand = (tone: number) => {
  const pedestal = new PaperMesh();
  pedestal.upright(ink, [0, 0, 0, 930, 930, 270], [0, 55, 0, 930, 930, 270]);
  pedestal.upright(paper, [0, 55, 0, 930, 930, 270], [0, 150, 0, 720, 720, 208]);
  pedestal.upright(tone, [0, 150, 0, 720, 720, 208], [0, 185, 0, 720, 720, 208]);
  pedestal.upright(shade, [0, 185, 0, 390, 390, 112], [0, 325, 0, 190, 190, 55]);
  const root = pedestal.build();
  root.scale.setScalar(0.001);

  return root;
};

const flagModel = (scene: Scene, team: Team) => {
  const tone = team === 0 ? blue : red;
  const root = new Group();
  const banner = new Group();
  const stand = flagStand(tone);
  const { cast, cloth, flutter } = flagCloth(tone);
  const shadow = flagShadow(cast);
  banner.add(mast(tone), cloth, shadow);
  root.add(banner, stand);
  scene.add(root);

  return (match: Match, reducedMotion: boolean) => {
    const flag = match.flags[team];
    root.visible = flag.carrier !== match.player.id;

    if (!root.visible) {
      return;
    }

    const carrier = flag.carrier === null ? undefined : match.actors[flag.carrier];
    const t = reducedMotion ? 0 : match.elapsed;
    root.position.set(flag.x, flag.y, flag.z);
    root.rotation.y = carrier?.yaw ?? (team === 0 ? Math.PI : 0);
    stand.visible = !carrier;
    shadow.visible = flag.home;
    const speed = carrier && !reducedMotion ? Math.min(10, Math.hypot(carrier.vx, carrier.vz)) : 0;

    if (carrier) {
      banner.position.set(0.21, 1.02, 0.31);
      banner.scale.setScalar(0.54);
      banner.rotation.set(
        0.12 + speed * 0.016,
        -0.42 + 0.09 * Math.sin(t * 2.7),
        -0.07 + speed * 0.005 * Math.sin(t * 13),
      );
    } else {
      banner.position.set(0, 0, 0);
      banner.scale.setScalar(flag.home ? 1 : 0.83);
      banner.rotation.set(0, 0.23 * Math.sin(t * 1.25), 0);
    }

    flutter(t + team, speed);
  };
};

const firstAid = () => {
  const kit = new PaperMesh();
  kit.block(MINT, 0, 0, 0, 208, 680, 182, 31);

  for (const side of [-1, 1]) {
    kit.block(MINT, side * 222, 0, 0, 236, 208, 182, 28);
    kit.block(paper, 0, 0, side * 92, 104, 565, 4, 4, false);
    kit.block(paper, side * 169, 0, 0, 226, 104, 188, 4, false);
    kit.upright(MINT, [side * 404, 0, 0, 7, 7, 1], [side * 404, 56, 0, 68, 68, 8]);
    kit.upright(paper, [side * 404, 56, 0, 68, 68, 8], [side * 404, 118, 0, 7, 7, 1]);
  }

  const root = kit.build();
  root.scale.setScalar(0.001);

  return root;
};

export const createObjectives = (scene: Scene) => {
  const blueFlag = flagModel(scene, 0);
  const redFlag = flagModel(scene, 1);
  const plus = firstAid();
  const mint = new MeshBasicMaterial({ color: MINT });

  const length = Math.max(...courts.map((court) => court.packs.length));

  const pickups = Array.from({ length }, () => {
    const cross = plus.clone();
    const ring = new Mesh(new RingGeometry(0.42, 0.51, 36), mint);
    ring.rotation.x = -Math.PI / 2;
    scene.add(cross, ring);

    return { cross, ring };
  });

  return (match: Match, reducedMotion = false) => {
    blueFlag(match, reducedMotion);
    redFlag(match, reducedMotion);

    for (const [i, { cross, ring }] of pickups.entries()) {
      const pack = match.packs[i];

      ring.visible = Boolean(pack);

      if (!pack) {
        cross.visible = false;

        continue;
      }

      const { x, z, cooldown } = pack;
      ring.position.set(x, 0.009, z);
      cross.position.set(x, 0.8, z);
      cross.visible = cooldown === 0;
      ring.geometry.setDrawRange(0, 6 * Math.floor(36 * Math.max(0, 1 - cooldown / 10)));

      if (cross.visible) {
        const t = reducedMotion ? 0 : match.elapsed * 3 + i;
        cross.position.y = 0.88 + Math.sin(t) * 0.115;
        cross.rotation.y =
          Math.atan2(match.player.x - cross.position.x, match.player.z - cross.position.z) +
          Math.cos(t * 0.66) * 0.41;
        cross.rotation.z = 0.065 * Math.sin(t * 1.4);
      }
    }
  };
};
