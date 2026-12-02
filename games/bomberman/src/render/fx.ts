import * as THREE from "three";

import { hash2 } from "../shared/random.ts";
import { BURST_COLOURS } from "./palette.ts";
import { FLAT, INKED, toon } from "./stage.ts";
import { burstTexture, wordTexture } from "./textures.ts";

const WORD_FILL_OF = new Map([
  ["KRUNCH!", 1],
  ["ZOK!", 1],
  ["BLAMMO!", 2],
  ["THOOM!", 2],
]);

const WORDS = ["BOOM!", "WHAM!", "POW!", "KRUNCH!", "BLAMMO!", "ZOK!", "THOOM!", "KAPOW!"] as const;

const PUFF_COLOURS = ["#cfc6b8", "#8f8f99", "#f3e3c0", "#fff6d8", "#b4aec2", "#ffd84a"] as const;
const DEBRIS_COLOURS = ["#8a8396", "#b4aec2", "#6b6478", "#fbf8f2"] as const;

interface Puff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  born: number;
  life: number;
  colour: THREE.Color;
}

interface Chunk {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  size: number;
  born: number;
  life: number;
  colour: THREE.Color;
}

interface Card {
  sprite: THREE.Sprite;
  born: number;
  life: number;
  size: number;
  kind: "burst" | "word";
  rise: number;
}

const MAX_PUFFS = 900;
const MAX_CHUNKS = 400;

export class Fx {
  readonly group = new THREE.Group();
  private readonly puffMesh: THREE.InstancedMesh;
  private readonly chunkMesh: THREE.InstancedMesh;
  private readonly puffs: Puff[] = [];
  private readonly chunks: Chunk[] = [];
  private readonly cards: Card[] = [];
  private readonly bursts: THREE.SpriteMaterial[];
  private readonly words = new Map<string, THREE.Texture>();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private wordCount = 0;
  private readonly recent: { x: number; z: number; at: number; n: number }[] = [];

  constructor() {
    const puffGeo = new THREE.IcosahedronGeometry(0.5, 1);
    this.puffMesh = new THREE.InstancedMesh(puffGeo, toon({ color: "#ffffff" }), MAX_PUFFS);
    this.puffMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(MAX_PUFFS * 3),
      3,
    );
    this.puffMesh.count = 0;
    this.puffMesh.frustumCulled = false;
    this.puffMesh.layers.set(INKED);
    const chunkGeo = new THREE.DodecahedronGeometry(0.5, 0);
    this.chunkMesh = new THREE.InstancedMesh(chunkGeo, toon({ color: "#ffffff" }), MAX_CHUNKS);
    this.chunkMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(MAX_CHUNKS * 3),
      3,
    );
    this.chunkMesh.count = 0;
    this.chunkMesh.frustumCulled = false;
    this.chunkMesh.castShadow = true;
    this.group.add(this.puffMesh, this.chunkMesh);
    this.bursts = BURST_COLOURS.map(
      (colour) =>
        new THREE.SpriteMaterial({
          depthTest: false,
          depthWrite: false,
          map: burstTexture(colour),
          transparent: true,
        }),
    );
  }

  private word(text: string, fill: number) {
    const key = `${text}:${fill}`;
    let t = this.words.get(key);

    if (!t) {
      t = wordTexture(text, fill);
      this.words.set(key, t);
    }

    return t;
  }

  /** A blast: puffs along every cell, a starburst at the heart, maybe a word. */
  blast(
    cells: { x: number; y: number }[],
    cx: number,
    cy: number,
    now: number,
    big: number,
    wordy: boolean,
  ) {
    const seed = Math.floor(now * 1000);

    for (const [i, c] of cells.entries()) {
      const d = Math.abs(c.x - cx) + Math.abs(c.y - cy);
      const n = d === 0 ? 7 : 2;

      for (let k = 0; k < n; k += 1) {
        const r = (j: number) => hash2(seed + i * 13 + k, j, 77);

        const colour = new THREE.Color(
          PUFF_COLOURS[Math.floor(r(1) * PUFF_COLOURS.length)] ?? "#ffffff",
        );

        this.addPuff({
          born: now + d * 0.025 + r(9) * 0.05,
          colour,
          life: 0.55 + r(2) * 0.45,
          size: (d === 0 ? 0.34 : 0.24) + r(3) * 0.16,
          vx: (r(4) - 0.5) * 1.4 + (c.x - cx) * 0.25,
          vy: 0.9 + r(5) * 1.4,
          vz: (r(6) - 0.5) * 1.4 + (c.y - cy) * 0.25,
          x: c.x + (r(7) - 0.5) * 0.5,
          y: 0.2 + r(8) * 0.25,
          z: c.y + (r(10) - 0.5) * 0.5,
        });
      }
    }

    const roll = hash2(seed, 3);

    const mat =
      roll < 0.78
        ? this.bursts[0]
        : this.bursts[1 + Math.floor(((roll - 0.78) / 0.22) * (this.bursts.length - 1))];

    if (mat) {
      const sprite = new THREE.Sprite(mat.clone());
      sprite.position.set(cx, 0.7, cy);
      sprite.layers.set(FLAT);
      sprite.renderOrder = 5;
      sprite.material.rotation = hash2(seed, 4) * Math.PI;
      this.group.add(sprite);
      this.cards.push({
        born: now,
        kind: "burst",
        life: 0.42,
        rise: 0,
        size: 2.1 + Math.min(big, 4) * 0.2,
        sprite,
      });
    }

    if (wordy) {
      this.say(cx, cy, now, big);
    }
  }

  /** A sound word pops above a spot; several close together stack up like the panels. */
  say(atX: number, atZ: number, now: number, big: number) {
    const near = this.recent.find(
      (r) => now - r.at < 1.1 && Math.hypot(r.x - atX, r.z - atZ) < 3.5,
    );

    let lift = 0;
    let x = atX;
    let z = atZ;

    if (near) {
      near.n += 1;
      near.at = now;
      lift = Math.min(near.n, 3) * 1.05;
      x = near.x + (near.n % 2 === 0 ? -0.9 : 0.9);
      ({ z } = near);
    } else {
      this.recent.push({ at: now, n: 0, x, z });

      if (this.recent.length > 12) {
        this.recent.shift();
      }
    }

    this.wordCount += 1;

    const roll = hash2(this.wordCount, 7);

    const text =
      big >= 3 && roll < 0.35 ? "KAPOW!" : (WORDS[Math.floor(roll * WORDS.length)] ?? "BOOM!");

    const fill = WORD_FILL_OF.get(text) ?? 0;

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        depthTest: false,
        depthWrite: false,
        map: this.word(text, fill),
        transparent: true,
      }),
    );

    sprite.position.set(x, 1.6 + lift, z - 0.4);
    sprite.layers.set(FLAT);
    sprite.renderOrder = 10 + (this.wordCount % 50);
    sprite.material.rotation = (hash2(this.wordCount, 9) - 0.5) * 0.32;
    this.group.add(sprite);
    this.cards.push({
      born: now,
      kind: "word",
      life: 1.15,
      rise: 0.35,
      size: 2.3 + Math.min(big, 4) * 0.25,
      sprite,
    });
  }

  /** Crate bits flying out. */
  debris(x: number, z: number, now: number, white: boolean) {
    const seed = Math.floor(now * 977 + x * 31 + z * 17);

    for (let k = 0; k < 7; k += 1) {
      const r = (j: number) => hash2(seed + k, j, 5);
      const a = r(1) * Math.PI * 2;
      const sp = 1.5 + r(2) * 2.5;
      this.chunks.push({
        born: now,
        colour: new THREE.Color(
          white && k % 2 === 0 ? "#fbf8f2" : (DEBRIS_COLOURS[Math.floor(r(3) * 3)] ?? "#8a8396"),
        ),
        life: 0.9 + r(4) * 0.5,
        size: 0.09 + r(5) * 0.08,
        spin: (r(6) - 0.5) * 14,
        vx: Math.cos(a) * sp,
        vy: 3 + r(7) * 3,
        vz: Math.sin(a) * sp,
        x,
        y: 0.4,
        z,
      });
    }

    while (this.chunks.length > MAX_CHUNKS) {
      this.chunks.shift();
    }
  }

  /** A body goes out: a big puff in its colour and a burst. */
  pop(x: number, z: number, now: number, colour: string) {
    for (let k = 0; k < 14; k += 1) {
      const r = (j: number) => hash2(Math.floor(now * 100) + k, j, 99);
      const a = r(1) * Math.PI * 2;
      this.addPuff({
        born: now + r(2) * 0.08,
        colour: new THREE.Color(
          k % 3 === 0 ? colour : (PUFF_COLOURS[k % PUFF_COLOURS.length] ?? "#ffffff"),
        ),
        life: 0.6 + r(3) * 0.5,
        size: 0.35 + r(4) * 0.3,
        vx: Math.cos(a) * 1.6,
        vy: 1.5 + r(5) * 2,
        vz: Math.sin(a) * 1.6,
        x,
        y: 0.5,
        z,
      });
    }
  }

  /** A pick-up taken: a few small coloured puffs. */
  sparkle(x: number, z: number, now: number, colour: string) {
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2;
      this.addPuff({
        born: now,
        colour: new THREE.Color(colour),
        life: 0.4,
        size: 0.16,
        vx: Math.cos(a) * 2.2,
        vy: 1.4,
        vz: Math.sin(a) * 2.2,
        x,
        y: 0.35,
        z,
      });
    }
  }

  /** A falling zone block's landing: a ring of dust. */
  dust(x: number, z: number, now: number) {
    for (let k = 0; k < 3; k += 1) {
      const a = hash2(x * 7 + k, z * 3, 2) * Math.PI * 2;
      this.addPuff({
        born: now,
        colour: new THREE.Color("#fde3ea"),
        life: 0.5,
        size: 0.28,
        vx: Math.cos(a) * 1.4,
        vy: 0.6,
        vz: Math.sin(a) * 1.4,
        x: x + Math.cos(a) * 0.5,
        y: 0.15,
        z: z + Math.sin(a) * 0.5,
      });
    }
  }

  private addPuff(p: Puff) {
    if (this.puffs.length >= MAX_PUFFS) {
      this.puffs.shift();
    }

    this.puffs.push(p);
  }

  update(now: number, dt: number) {
    let n = 0;

    for (let i = this.puffs.length - 1; i >= 0; i -= 1) {
      const p = this.puffs[i];

      if (!p) {
        continue;
      }

      const age = now - p.born;

      if (age > p.life) {
        this.puffs.splice(i, 1);
        continue;
      }

      if (age < 0) {
        continue;
      }

      const k = age / p.life;
      const drag = Math.exp(-dt * 3.2);
      p.vx *= drag;
      p.vz *= drag;
      p.vy *= Math.exp(-dt * 2);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const grow = k < 0.18 ? 0.4 + (k / 0.18) * 0.75 : 1.15 - ((k - 0.18) / 0.82) ** 1.6 * 1.15;
      const size = Math.max(0.001, p.size * grow);
      this.m.compose(
        this.v.set(p.x, p.y, p.z),
        this.q.identity(),
        this.s.set(size, size * 0.92, size),
      );
      this.puffMesh.setMatrixAt(n, this.m);
      this.puffMesh.setColorAt(n, p.colour);
      n += 1;
    }

    this.puffMesh.count = n;
    this.puffMesh.instanceMatrix.needsUpdate = true;

    if (this.puffMesh.instanceColor) {
      this.puffMesh.instanceColor.needsUpdate = true;
    }

    n = 0;

    for (let i = this.chunks.length - 1; i >= 0; i -= 1) {
      const c = this.chunks[i];

      if (!c) {
        continue;
      }

      const age = now - c.born;

      if (age > c.life) {
        this.chunks.splice(i, 1);
        continue;
      }

      c.vy -= 18 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;

      if (c.y < c.size * 0.5) {
        c.y = c.size * 0.5;
        c.vy = Math.abs(c.vy) * 0.35;
        c.vx *= 0.6;
        c.vz *= 0.6;
      }

      const fade = Math.min(1, (c.life - age) / 0.25);
      const size = c.size * fade;
      this.q.setFromAxisAngle(this.v.set(0.3, 1, 0.2).normalize(), c.spin * age);
      this.m.compose(this.v.set(c.x, c.y, c.z), this.q, this.s.set(size, size, size));
      this.chunkMesh.setMatrixAt(n, this.m);
      this.chunkMesh.setColorAt(n, c.colour);
      n += 1;
    }

    this.chunkMesh.count = n;
    this.chunkMesh.instanceMatrix.needsUpdate = true;

    if (this.chunkMesh.instanceColor) {
      this.chunkMesh.instanceColor.needsUpdate = true;
    }

    for (let i = this.cards.length - 1; i >= 0; i -= 1) {
      const card = this.cards[i];

      if (!card) {
        continue;
      }

      const age = now - card.born;

      if (age > card.life) {
        this.group.remove(card.sprite);
        card.sprite.material.dispose();
        this.cards.splice(i, 1);
        continue;
      }

      const k = age / card.life;
      let scale: number;
      let opacity = 1;

      if (card.kind === "burst") {
        scale = card.size * (0.55 + Math.min(1, k * 4) * 0.55 + k * 0.2);
        opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      } else {
        const pop = Math.min(1, age / 0.14);
        const over = 1 + Math.sin(Math.min(1, age / 0.24) * Math.PI) * 0.22;
        const out = k > 0.82 ? 1 - (k - 0.82) / 0.18 : 1;
        scale = card.size * pop * over * out;
        card.sprite.position.y += card.rise * dt;
      }

      card.sprite.scale.set(scale, scale * (card.kind === "word" ? 0.375 : 1), 1);
      card.sprite.material.opacity = opacity;
    }
  }
}
