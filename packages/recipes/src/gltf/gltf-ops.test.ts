import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { Document, WebIO } from "@gltf-transform/core";

import { inspectGlb, mergeClipsGlb, optimizeGlb } from "./gltf-ops.ts";

const OPTIMIZE_DEFAULTS = {
  compress: "none",
  simplify_error: 0.01,
  strip_meshes: false,
  up_axis: "y",
} as const;

const grid = (cells: number, width: number, depth: number, up: "y" | "z" = "y") => {
  const positions: number[] = [];
  const indices: number[] = [];

  for (let row = 0; row <= cells; row += 1) {
    for (let col = 0; col <= cells; col += 1) {
      const x = (col / cells) * width;
      const y = (row / cells) * depth;
      const flat = Math.sin(col) * 0.001;
      positions.push(...(up === "y" ? [x, y, flat] : [x, flat, y]));
    }
  }

  for (let row = 0; row < cells; row += 1) {
    for (let col = 0; col < cells; col += 1) {
      const a = row * (cells + 1) + col;
      const b = a + cells + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  return { indices: new Uint32Array(indices), positions: new Float32Array(positions) };
};

const rig = (doc: Document, joints: readonly string[]) => {
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const nodes = joints.map((name) => doc.createNode(name));

  for (let i = 1; i < nodes.length; i += 1) {
    nodes[i - 1]?.addChild(nodes[i] ?? doc.createNode());
  }

  return { buffer, nodes };
};

const animate = (
  doc: Document,
  name: string,
  nodes: readonly ReturnType<Document["createNode"]>[],
) => {
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const animation = doc.createAnimation(name);

  for (const node of nodes) {
    const sampler = doc
      .createAnimationSampler()
      .setInput(
        doc
          .createAccessor()
          .setType("SCALAR")
          .setArray(new Float32Array([0, 0.5, 1]))
          .setBuffer(buffer),
      )
      .setOutput(
        doc
          .createAccessor()
          .setType("VEC3")
          .setArray(new Float32Array([0, 0, 0, 0, 1, 0, 0, 0, 0]))
          .setBuffer(buffer),
      );

    animation
      .addSampler(sampler)
      .addChannel(
        doc
          .createAnimationChannel()
          .setTargetNode(node)
          .setTargetPath("translation")
          .setSampler(sampler),
      );
  }

  return animation;
};

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

const JOINTS = ["Hips", "Spine", "Head"] as const;

const model = async (
  options: {
    cells?: number;
    joints?: readonly string[];
    clip?: string;
    skinned?: boolean;
    up?: "y" | "z";
  } = {},
) => {
  const doc = new Document();
  const { buffer, nodes } = rig(doc, options.joints ?? JOINTS);
  const { indices, positions } = grid(options.cells ?? 4, 1, 2, options.up);

  const prim = doc
    .createPrimitive()
    .setAttribute(
      "POSITION",
      doc.createAccessor().setType("VEC3").setArray(positions).setBuffer(buffer),
    )
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(indices).setBuffer(buffer));

  const meshNode = doc.createNode("body").setMesh(doc.createMesh("body").addPrimitive(prim));

  if (options.skinned === true) {
    nodes[0]?.setScale([3, 3, 3]);
    const vertices = positions.length / 3;
    const wholly = Float32Array.from({ length: vertices * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0));
    const all = { joints: new Uint8Array(vertices * 4), weights: wholly };
    prim
      .setAttribute(
        "JOINTS_0",
        doc.createAccessor().setType("VEC4").setArray(all.joints).setBuffer(buffer),
      )
      .setAttribute(
        "WEIGHTS_0",
        doc.createAccessor().setType("VEC4").setArray(all.weights).setBuffer(buffer),
      );
    const rest = Float32Array.from(nodes.flatMap(() => IDENTITY));
    const bind = doc.createAccessor().setType("MAT4").setArray(rest).setBuffer(buffer);
    const skin = doc.createSkin("rig").setInverseBindMatrices(bind);

    for (const node of nodes) {
      skin.addJoint(node);
    }

    meshNode.setSkin(skin);
  }

  doc
    .createScene("scene")
    .addChild(meshNode)
    .addChild(nodes[0] ?? doc.createNode());

  if (options.clip !== undefined) {
    animate(doc, options.clip, nodes);
  }

  return await new WebIO().writeBinary(doc);
};

describe("inspectGlb", () => {
  test("reports geometry, bounds, joints-as-nodes and animations", async () => {
    const stats = await inspectGlb(await model({ clip: "wave" }));

    assert.equal(stats.triangles, 32);
    assert.equal(stats.vertices, 25);
    assert.equal(stats.meshes, 1);
    assert.deepEqual(stats.bounds.size.slice(0, 2), [1, 2]);
    assert.deepEqual(stats.animations, [{ channels: 3, duration_seconds: 1, name: "wave" }]);
  });

  test("refuses bytes that are not a GLB", async () => {
    await assert.rejects(inspectGlb(new TextEncoder().encode("nope")), /not a GLB/u);
  });
});

describe("optimizeGlb", () => {
  test("turns a z-up model y-up, scales it to a height and grounds it", async () => {
    const { stats } = await optimizeGlb(await model({ up: "z" }), {
      ...OPTIMIZE_DEFAULTS,
      height_meters: 1,
      origin: "feet",
      up_axis: "z",
    });

    assert.equal(stats.bounds.size[1], 1);
    assert.ok(Math.abs((stats.bounds.size[0] ?? 0) - 0.5) < 1e-6, `${stats.bounds.size[0]}`);
    assert.ok((stats.bounds.size[2] ?? 1) < 0.01, `${stats.bounds.size[2]}`);
    assert.equal(stats.bounds.min[1], 0);
    assert.equal(stats.bounds.min[0], -stats.bounds.max[0]);
  });

  test("scales the longest side to size and centres the box", async () => {
    const { stats } = await optimizeGlb(await model(), {
      ...OPTIMIZE_DEFAULTS,
      origin: "center",
      length_meters: 4,
    });

    assert.equal(Math.max(...stats.bounds.size), 4);
    assert.deepEqual(
      stats.bounds.min.map((v, i) => v + (stats.bounds.max[i] ?? 0)),
      [0, 0, 0],
    );
  });

  test("measures a compressed skinned model as its skeleton draws it", async () => {
    const source = await model({ skinned: true });
    const { bounds } = await inspectGlb(source);
    assert.equal(bounds.size[1], 6);

    const once = await optimizeGlb(source, {
      ...OPTIMIZE_DEFAULTS,
      compress: "meshopt",
      height_meters: 1.8,
    });

    const twice = await optimizeGlb(once.bytes, { ...OPTIMIZE_DEFAULTS, height_meters: 0.9 });

    assert.ok(
      Math.abs((once.stats.bounds.size[1] ?? 0) - 1.8) < 0.001,
      `${once.stats.bounds.size[1]}`,
    );
    assert.ok(
      Math.abs((twice.stats.bounds.size[1] ?? 0) - 0.9) < 0.001,
      `${twice.stats.bounds.size[1]}`,
    );
  });

  test("refuses a height and a length together", async () => {
    await assert.rejects(
      optimizeGlb(await model(), { ...OPTIMIZE_DEFAULTS, height_meters: 1, length_meters: 1 }),
      /height_meters or length_meters/u,
    );
  });

  test("simplifies to a triangle budget", async () => {
    const { stats } = await optimizeGlb(await model({ cells: 40 }), {
      ...OPTIMIZE_DEFAULTS,
      simplify_error: 0.1,
      triangles: 200,
    });

    assert.ok(stats.triangles <= 400, `${stats.triangles} triangles`);
  });

  test("meshopt-compresses into a file it can read back", async () => {
    const { bytes, stats } = await optimizeGlb(await model({ cells: 20, clip: "wave" }), {
      ...OPTIMIZE_DEFAULTS,
      compress: "meshopt",
    });

    assert.ok(stats.extensions.includes("EXT_meshopt_compression"));
    assert.ok(stats.extensions.includes("KHR_mesh_quantization"));

    const again = await inspectGlb(bytes);
    assert.equal(again.triangles, 800);
    assert.equal(again.animations.length, 1);
  });

  test("keeps an empty node, which marks where a game attaches something", async () => {
    const io = new WebIO();
    const doc = await io.readBinary(await model());
    doc.getRoot().listScenes()[0]?.addChild(doc.createNode("socket_seat"));

    const { bytes } = await optimizeGlb(await io.writeBinary(doc), OPTIMIZE_DEFAULTS);

    const kept = await io.readBinary(bytes);

    const names = kept
      .getRoot()
      .listNodes()
      .map((node) => node.getName());

    assert.ok(names.includes("socket_seat"), names.join(", "));
  });

  test("strip_meshes keeps the skeleton and animations only", async () => {
    const { bytes, stats } = await optimizeGlb(await model({ clip: "run" }), {
      ...OPTIMIZE_DEFAULTS,
      strip_meshes: true,
    });

    assert.equal(stats.meshes, 0);
    assert.equal(stats.triangles, 0);
    assert.equal(stats.animations[0]?.name, "run");

    const doc = await new WebIO().readBinary(bytes);

    const names = new Set(
      doc
        .getRoot()
        .listNodes()
        .map((node) => node.getName()),
    );

    const targets = doc
      .getRoot()
      .listAnimations()
      .flatMap((animation) => animation.listChannels())
      .map((channel) => channel.getTargetNode()?.getName() ?? "");

    assert.ok(JOINTS.every((joint) => names.has(joint)));
    assert.deepEqual(new Set(targets), new Set(JOINTS));
    assert.equal(targets.length, JOINTS.length);
  });

  test("strip_meshes after normalizing keeps the character's scale on the clip", async () => {
    const { bytes } = await optimizeGlb(await model({ clip: "run" }), {
      ...OPTIMIZE_DEFAULTS,
      height_meters: 1,
      strip_meshes: true,
    });

    const stripped = await new WebIO().readBinary(bytes);

    const scales = stripped
      .getRoot()
      .listNodes()
      .map((node) => node.getScale()[0]);

    assert.ok(scales.includes(0.5), `node scales ${scales.join(", ")}`);

    await assert.rejects(
      optimizeGlb(bytes, { ...OPTIMIZE_DEFAULTS, origin: "feet" }),
      /no meshes/u,
    );
  });
});

const each = async function* each(clips: Uint8Array[]) {
  for (const clip of clips) {
    yield clip;
  }
};

describe("mergeClipsGlb", () => {
  test("copies each clip's animation onto the model under the given name", async () => {
    const clips = [await model({ clip: "Armature|Idle" }), await model({ clip: "Armature|Run" })];

    const merged = await mergeClipsGlb(await model(), each(clips), {
      keep_animations: true,
      names: ["idle", "run"],
    });

    assert.equal(merged.skipped_channels, 0);
    assert.equal(merged.stats.meshes, 1);
    assert.deepEqual(
      merged.stats.animations.map((a) => a.name),
      ["idle", "run"],
    );
  });

  test("keeps a clip's own name without names, and drops the model's with keep_animations false", async () => {
    const merged = await mergeClipsGlb(
      await model({ clip: "old" }),
      each([await model({ clip: "jump" })]),
      {
        keep_animations: false,
        names: undefined,
      },
    );

    assert.deepEqual(
      merged.stats.animations.map((a) => a.name),
      ["jump"],
    );
  });

  test("renames a clip whose name the model already uses", async () => {
    const merged = await mergeClipsGlb(
      await model({ clip: "run" }),
      each([await model({ clip: "run" })]),
      { keep_animations: true, names: undefined },
    );

    const names = merged.stats.animations.map((a) => a.name);
    assert.equal(names.length, 2);
    assert.equal(new Set(names).size, 2);
    assert.ok(names.includes("run"));
  });

  test("refuses a clip from another skeleton", async () => {
    const other = await model({ clip: "dance", joints: ["pelvis", "chest", "skull"] });

    await assert.rejects(
      mergeClipsGlb(await model(), each([other]), { keep_animations: true, names: undefined }),
      /does not match/u,
    );
  });
});
