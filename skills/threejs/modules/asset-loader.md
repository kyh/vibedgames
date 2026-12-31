# `asset-loader.ts`

One loader for every model: compressed meshes and KTX2 textures work, each file is fetched once, what matters comes first, and leaving an area gives its memory back. Tested on a level that streams models in and out: memory returns to where it began.

1. **Compress first.** `vg asset texture-compress --model_url tower.glb --format ktx2 --max_size 1024 --out tower.glb`, then `vg asset optimize --model_url tower.glb --out tower.glb`. KTX2 stays compressed on the graphics card: a 2048 colour texture takes 22 MB there as PNG, JPEG or WebP, and under 6 MB as KTX2. Files may come out larger than WebP, so use it for what fills memory, such as characters and level textures, and look at normal maps and gradients afterwards.
2. **Host the decoder.** Copy `basis_transcoder.js` and `basis_transcoder.wasm` from `node_modules/three/examples/jsm/libs/basis/` into `public/basis/`. A plain `GLTFLoader` stops with "setKTX2Loader must be called before loading KTX2 textures".
3. Make **one** `Assets` for the game. `load(url, rank)`: 0 for what the first frame shows, 1 for the level, 2 for what is far off. Call `drop` once for each `load`.
4. **Bar:** divide `received` by the sizes the build wrote down. Never count files.
5. **Worlds that don't fit:** give `streamer` a list of places. Call its answer about four times a second with the player's position. Set `within` further than the haze lets anyone see, and don't open the gate while it answers more than 0.
6. `streamer` uses `clone()`, which is for scenery. Rigged models need `SkeletonUtils.clone()` ([`gltf-loading-guide.md`](../references/gltf-loading-guide.md)).

```ts
import {
  type Camera,
  type Material,
  Mesh,
  type Object3D,
  type Scene,
  Texture,
  type Vector3,
  type WebGLRenderer,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";

const STALL_MS = 10_000;

/** Fetches a file and counts its bytes. It fails when nothing arrives for ten seconds, not when it is slow. */
const bytesOf = async (url: string, onBytes: (count: number) => void) => {
  const stop = new AbortController();
  const stalled = () => {
    stop.abort(new Error(`Nothing arrived for 10 s: ${url}`));
  };
  let timer = setTimeout(stalled, STALL_MS);

  try {
    const response = await fetch(url, { signal: stop.signal });

    if (!response.ok || response.body === null) {
      throw new Error(`${response.status} for ${url}`);
    }

    const parts: Uint8Array<ArrayBuffer>[] = [];
    const reader = response.body.getReader();

    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      clearTimeout(timer);
      timer = setTimeout(stalled, STALL_MS);
      parts.push(part.value);
      onBytes(part.value.byteLength);
    }

    return await new Blob(parts).arrayBuffer();
  } finally {
    clearTimeout(timer);
  }
};

const dispose = (root: Object3D) => {
  root.traverse((node) => {
    if (node instanceof Mesh) {
      node.geometry.dispose();

      for (const material of [node.material].flat() as Material[]) {
        for (const value of Object.values(material)) {
          if (value instanceof Texture) {
            value.dispose();
          }
        }

        material.dispose();
      }
    }
  });
};

interface Entry {
  readonly model: Promise<GLTF>;
  users: number;
}

/**
 * One loader for every model in the game: meshopt and KTX2 are wired, a file is fetched once
 * whoever asks, a few come at a time in the order of what matters, and `drop` gives the memory back.
 */
export class Assets {
  readonly #entries = new Map<string, Entry>();
  readonly #loader = new GLTFLoader();
  readonly #textures: KTX2Loader;
  readonly #waiting: { go: () => void; rank: number }[] = [];
  #running = 0;
  readonly atOnce: number;
  readonly renderer: WebGLRenderer;
  /** Bytes that arrived so far. Divide by the sizes from the build for an honest loading bar. */
  received = 0;

  /** `basis` is the folder with three's transcoder files, served by the game itself. */
  constructor(
    renderer: WebGLRenderer,
    { atOnce = 6, basis = "./basis/" }: { atOnce?: number; basis?: string } = {},
  ) {
    this.renderer = renderer;
    this.atOnce = atOnce;
    this.#textures = new KTX2Loader().setTranscoderPath(basis).detectSupport(renderer);
    this.#loader.setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(this.#textures);
  }

  async #turn(rank: number) {
    if (this.#running >= this.atOnce) {
      await new Promise<void>((go) => {
        this.#waiting.push({ go, rank });
        this.#waiting.sort((a, b) => a.rank - b.rank);
      });
    }

    this.#running += 1;
  }

  async #fetch(url: string, rank: number) {
    await this.#turn(rank);

    try {
      for (let attempt = 0; ; attempt += 1) {
        let counted = 0;

        try {
          const data = await bytesOf(url, (count) => {
            counted += count;
            this.received += count;
          });

          return await this.#loader.parseAsync(data, url.slice(0, url.lastIndexOf("/") + 1));
        } catch (error) {
          this.received -= counted;

          if (attempt === 2) {
            throw error;
          }

          await new Promise((next) => {
            setTimeout(next, 500 * 2 ** attempt);
          });
        }
      }
    } finally {
      this.#running -= 1;
      this.#waiting.shift()?.go();
    }
  }

  /** Lower `rank` comes first: 0 for what the first frame shows, 1 for the level, 2 for what is far off. */
  async load(url: string, rank = 1) {
    const entry = this.#entries.get(url) ?? { model: this.#fetch(url, rank), users: 0 };

    entry.users += 1;
    this.#entries.set(url, entry);

    try {
      return await entry.model;
    } catch (error) {
      this.#entries.delete(url);
      throw error;
    }
  }

  /** Call once for each `load`. The last one frees the geometry and textures on the graphics card. */
  async drop(url: string) {
    const entry = this.#entries.get(url);

    if (entry === undefined) {
      return;
    }

    entry.users -= 1;

    if (entry.users <= 0) {
      this.#entries.delete(url);
      dispose((await entry.model).scene);
    }
  }
}

export interface Place {
  readonly url: string;
  readonly at: Vector3;
  /** Loads when the player is this close, and leaves 25% further out. */
  readonly within: number;
}

/**
 * Keeps the world near the player and lets go of the rest. Call the answer a few times a second.
 * Shaders are compiled before a model is shown, so it doesn't cost a frame.
 */
export const streamer = (
  assets: Assets,
  { camera, scene }: { camera: Camera; scene: Scene },
  places: readonly Place[],
) => {
  const live = new Map<Place, Object3D | null>();
  const failed = new Set<Place>();

  const arrive = async (place: Place) => {
    live.set(place, null);

    try {
      const model = (await assets.load(place.url, 2)).scene.clone();

      model.position.copy(place.at);
      await assets.renderer.compileAsync(model, camera, scene);

      if (live.has(place)) {
        live.set(place, model);
        scene.add(model);
      }
    } catch (error) {
      live.delete(place);
      failed.add(place);
      console.error(error);
    }
  };

  return (player: Vector3) => {
    let pending = 0;

    for (const place of places) {
      const distance = place.at.distanceTo(player);
      const model = live.get(place);

      if (model === undefined && distance < place.within && !failed.has(place)) {
        void arrive(place);
        pending += 1;
      } else if (model === null) {
        pending += 1;
      } else if (model !== undefined && distance > place.within * 1.25) {
        model.removeFromParent();
        live.delete(place);
        void assets.drop(place.url);
      }
    }

    /** How many are still on their way: 0 before the player may enter. */
    return pending;
  };
};
```
