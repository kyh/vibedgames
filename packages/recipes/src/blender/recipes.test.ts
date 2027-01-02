import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import type { Document } from "@gltf-transform/core";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { z } from "zod";

import { findTools, runRecipe } from "../index.ts";
import type { JsonValue, RecipeFiles } from "../recipe.ts";

const { blender } = findTools();

const dir = mkdtempSync(path.join(tmpdir(), "blender-recipes-"));
const at = (name: string) => path.join(dir, name);
const py = (name: string) => JSON.stringify(at(name));

const read = async (file: string) =>
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(file);

const execute = async (name: string, code: string) => {
  const { outputs } = await runRecipe("blender-execute-code", {
    params: { session_id: crypto.randomUUID(), code },
    files: {},
    out: at(name),
  });

  const [scene] = outputs;
  assert.ok(scene);

  return scene.path;
};

const exportScene = async (scene: string, name: string, params: Record<string, JsonValue>) => {
  const { outputs, result } = await runRecipe("blender-export", {
    params: { session_id: crypto.randomUUID(), ...params },
    files: { scene },
    out: at(name),
  });

  const [glb] = outputs;
  assert.ok(glb);

  return { document: await read(glb.path), result };
};

const materialOf = (document: Document) => {
  const [material] = document.getRoot().listMaterials();
  assert.ok(material);

  return material;
};

const lighten = async (triangles: number, model = "detailed") =>
  await runRecipe("decimate", {
    params: { triangles, size: 128 },
    files: { model_url: at(`${model}.glb`) },
    out: at(`low-${model}-${triangles}`),
  });

const expectOwnColours = async (glb: string, width = 20.4) => {
  await execute(
    "relit",
    `
import bpy
bpy.ops.import_scene.gltf(filepath=${JSON.stringify(glb)})
balls = next(o for o in bpy.context.scene.objects if o.type == "MESH")
shader = next(n for n in balls.active_material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
image = shader.inputs["Base Color"].links[0].from_node.image
w, h = image.size
pixels = image.pixels[:]
assert abs(balls.dimensions.x - ${width}) < 0.5, balls.dimensions
wrong = 0
for face in balls.data.polygons:
    u, v = sum((balls.data.uv_layers.active.data[i].uv for i in face.loop_indices), balls.data.uv_layers.active.data[0].uv * 0) / 3
    red, green = pixels[(int(v * h) * w + int(u * w)) * 4:][:2]
    wrong += (red > green) != ((balls.matrix_world @ face.center).x < 0)
assert wrong < len(balls.data.polygons) / 50, wrong
`,
  );
};

const hatted = (top: number, narrow: number, name: string) => `
from parts import *
clear()
box("coat", (-.3, .3), (-.2, .2), (0, 1.3), paint("coat", "#3a5f8a"))
box("head@Head", (-.15, .15), (-.15, .15), (1.28, 1.6), paint("skin", "#c07850"))
hat = box("hat@Head", (-.18, .18), (-.18, .18), (1.58, ${top}), paint("hat", "#30343a"))
for v in hat.data.vertices:
    if v.co.z > 1.7:
        v.co.x *= ${narrow}
bpy.ops.export_scene.gltf(filepath=${py(`${name}.glb`)}, export_format="GLB")
`;

const projectTexture = async (picture: string, back = picture) =>
  await runRecipe("project-texture", {
    params: {},
    files: {
      model_url: at("box.glb"),
      front_url: at(`${picture}.png`),
      back_url: at(`${back}.png`),
    },
    out: at(`project-${picture}`),
  });

const FIXTURES = `
import bpy

def rig(names, bend):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    spots = {
        "hips": ((0, 0, 1), (0, 0, 1.2), None), "spine": ((0, 0, 1.2), (0, 0, 1.5), "hips"),
        "head": ((0, 0, 1.5), (0, 0, 1.8), "spine"),
        "arm": ((0.2, 0, 1.45), (0.5, 0, 1.45), "spine"), "fore": ((0.5, 0, 1.45), (0.8, 0, 1.45), "arm"),
        "leg": ((0.1, 0, 1), (0.1, 0, 0.5), "hips"), "shin": ((0.1, 0, 0.5), (0.1, 0, 0.1), "leg"),
    }
    data = bpy.data.armatures.new("rig")
    arm = bpy.data.objects.new("rig", data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for key, (head, tail, parent) in spots.items():
        bone = data.edit_bones.new(names[key])
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = data.edit_bones[names[parent]]
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.mesh.primitive_cube_add(size=0.4, location=(0, 0, 0.9))
    body = bpy.context.object
    group = body.vertex_groups.new(name=names["hips"])
    group.add(range(8), 1.0, "REPLACE")
    body.parent = arm
    body.modifiers.new("Armature", "ARMATURE").object = arm
    if bend:
        bone = arm.pose.bones[names["arm"]]
        bone.rotation_mode = "XYZ"
        for frame, angle in ((1, 0), (11, 1)):
            bone.rotation_euler = (0, 0, angle)
            bone.keyframe_insert("rotation_euler", frame=frame)

rig({"hips": "mixamorig:Hips", "spine": "mixamorig:Spine", "head": "mixamorig:Head",
     "arm": "mixamorig:LeftArm", "fore": "mixamorig:LeftForeArm",
     "leg": "mixamorig:LeftUpLeg", "shin": "mixamorig:LeftLeg"}, False)
bpy.ops.export_scene.gltf(filepath=${py("hero.glb")})
rig({"hips": "pelvis", "spine": "spine_01", "head": "head", "arm": "upperarm_l",
     "fore": "lowerarm_l", "leg": "thigh_l", "shin": "calf_l"}, True)
bpy.context.scene.frame_end = 11
bpy.ops.export_scene.fbx(filepath=${py("move.fbx")}, bake_anim=True)

def sphere(segments, file, color, metallic, roughness):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=segments // 2)
    material = bpy.data.materials.new("paint")
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    bpy.context.object.data.materials.append(material)
    bpy.ops.export_scene.gltf(filepath=file)

def picture(name, w, h, box, left, right):
    image = bpy.data.images.new(name, w, h)
    x0, x1, y0, y1 = box
    image.pixels.foreach_set([v for y in range(h) for x in range(w) for v in (
        (1, 1, 1, 1) if not (x0 <= x < x1 and y0 <= y < y1) else left if x < w / 2 else right)])
    return image

# A rigged, moving ball in two colours of paint.
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24)
ball = bpy.context.object
for color in ((1, 0, 0, 1), (0, 1, 0, 1)):
    half = bpy.data.materials.new("half")
    half.use_nodes = True
    shader = next(n for n in half.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Metallic"].default_value = 1
    ball.data.materials.append(half)
for face in ball.data.polygons:
    face.material_index = face.center.x > 0
ball.vertex_groups.new(name="Bone").add(range(len(ball.data.vertices)), 1, "REPLACE")
bpy.ops.object.armature_add()
bones = bpy.context.object
ball.parent = bones
ball.modifiers.new("rig", "ARMATURE").object = bones
bones.pose.bones[0].keyframe_insert("location", frame=1)
bones.pose.bones[0].location.x = 1
bones.pose.bones[0].keyframe_insert("location", frame=10)
bpy.ops.export_scene.gltf(filepath=${py("detailed.glb")})

# A block with a clip of 28 frames at 30 a second.
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = 30
bpy.ops.mesh.primitive_cube_add()
for frame in (0, 28):
    bpy.context.object.location.x = frame
    bpy.context.object.keyframe_insert("location", frame=frame)
bpy.ops.export_scene.gltf(filepath=${py("moving.glb")})

# A red ball and a green one nearly touching, ten times their own size.
bpy.ops.wm.read_factory_settings(use_empty=True)
for x, name, colour in ((-0.52, "red", (1, 0, 0, 1)), (0.52, "green", (0, 1, 0, 1))):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.5, location=(x, 0, 0))
    bpy.ops.object.transform_apply(location=True)
    paint = bpy.data.materials.new(name)
    paint.use_nodes = True
    next(n for n in paint.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = colour
    bpy.context.object.data.materials.append(paint)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.join()
bpy.context.object.scale = (10, 10, 10)
bpy.ops.export_scene.gltf(filepath=${py("resized.glb")})

# A red block and a green one a hair apart.
bpy.ops.wm.read_factory_settings(use_empty=True)
for x, colour in ((-0.505, (1, 0, 0, 1)), (0.505, (0, 1, 0, 1))):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 0, 0))
    bpy.ops.object.transform_apply(location=True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.subdivide(number_cuts=9)
    bpy.ops.object.mode_set(mode="OBJECT")
    paint = bpy.data.materials.new("paint")
    paint.use_nodes = True
    next(n for n in paint.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = colour
    bpy.context.object.data.materials.append(paint)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=${py("close.glb")})

# A blue box, wider than deep and turned to face +X, with two-colour pictures of its front.
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_cube_add(size=1, scale=(1, 2, 2))
bpy.ops.object.transform_apply(scale=True)
paint = bpy.data.materials.new("paint")
paint.use_nodes = True
texture = paint.node_tree.nodes.new("ShaderNodeTexImage")
texture.image = picture("blue", 256, 256, (0, 256, 0, 256), (0, 0, 1, 1), (0, 0, 1, 1))
texture.image.pack()
shader = next(n for n in paint.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
paint.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
bpy.context.object.data.materials.append(paint)
bpy.ops.export_scene.gltf(filepath=${py("box.glb")})

# The same box, its texture green from three texels outside each face.
faces = [[loop.uv * 256 for loop in bpy.context.object.data.uv_layers.active.data[i:i + 4]] for i in range(0, 24, 4)]
boxes = [(min(p.x for p in f), max(p.x for p in f), min(p.y for p in f), max(p.y for p in f)) for f in faces]
texture.image.pixels.foreach_set([v for y in range(256) for x in range(256) for v in (
    (0, 0, 1, 1) if any(a - 3 < x + 0.5 < b + 3 and c - 3 < y + 0.5 < d + 3 for a, b, c, d in boxes) else (0, 1, 0, 1))])
texture.image.pack()
bpy.ops.export_scene.gltf(filepath=${py("bordered.glb")})
bpy.data.scenes[0].view_settings.view_transform = "Standard"
for name, box in (("front", (40, 200, 40, 200)), ("tall", (100, 140, 20, 220))):
    image = picture(name, 240, 240, box, (1, 0, 0, 1), (0, 1, 0, 1))
    image.filepath_raw = ${py("")} + "/" + name + ".png"
    image.file_format = "PNG"
    image.save()

sphere(48, ${py("high.glb")}, (1, 0, 0, 1), 1.0, 0.25)
sphere(16, ${py("low.glb")}, (0, 0, 1, 1), 0.0, 1.0)
`;

const FIGURE = `
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)

def limb(a, b, size):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(a + b) / 2)
    o = bpy.context.object
    o.scale = (size, size, (b - a).length + size)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(b - a)

limb((0, 0, 1.0), (0, 0, 1.4), 0.26)
limb((0, 0, 1.5), (0, 0, 1.62), 0.18)
for side in (1, -1):
    limb((side * 0.12, 0, 1.45), (side * 0.55, 0, 1.0), 0.09)
    limb((side * 0.1, 0, 0.9), (side * 0.13, 0, 0.06), 0.13)
    limb((side * 0.13, 0, 0.05), (side * 0.13, -0.16, 0.05), 0.1)
bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active = bpy.context.scene.objects[0]
bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=${py("figure.glb")}, use_selection=True)
`;

describe("Blender recipes", { skip: blender === undefined }, () => {
  before(async () => {
    await execute("fixtures", FIXTURES);
  });

  after(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test("a clip from another skeleton lands on the character's own bones", async () => {
    const { outputs, result } = await runRecipe("add-animations", {
      params: { names: ["wave"] },
      files: { model_url: at("hero.glb"), animation_urls: [at("move.fbx")] },
      out: at("add"),
    });

    assert.partialDeepStrictEqual(result, { animations: [{ animation: "wave", mapped_bones: 7 }] });
    const [glb] = outputs;
    assert.ok(glb);
    const document = await read(glb.path);

    const clip = document
      .getRoot()
      .listAnimations()
      .find((animation) => animation.getName() === "wave");

    const arm = clip
      ?.listChannels()
      .find(
        (c) =>
          c.getTargetNode()?.getName() === "mixamorig:LeftArm" && c.getTargetPath() === "rotation",
      );

    const turns = arm?.getSampler()?.getOutput();
    assert.ok(turns);
    const first = turns.getElement(0, []);
    const last = turns.getElement(turns.getCount() - 1, []);
    const dot = Math.abs(first.reduce((sum, v, i) => sum + v * (last[i] ?? 0), 0));
    const radians = 2 * Math.acos(Math.min(1, dot));
    assert.ok(Math.abs(radians - 1) < 0.05, `turned ${radians} radians, not 1`);
  });

  test("a person gets a skeleton and named clips, and clips made on a T-pose fit it", async () => {
    await execute("figure", FIGURE);

    const { outputs, result } = await runRecipe("rig", {
      params: { clips: ["idle", "walk"], height_meters: 1.8 },
      files: { model_url: at("figure.glb") },
      out: at("rig"),
    });

    const names = outputs.map((output) => path.basename(output.path));
    assert.deepEqual(names.toSorted(), ["model.glb", "preview.png"]);

    assert.partialDeepStrictEqual(result, {
      animations: [
        { animation: "idle", loop: true },
        { animation: "walk", loop: true },
      ],
    });

    const document = await read(at("rig/model.glb"));
    const [skin] = document.getRoot().listSkins();
    assert.equal(skin?.listJoints().length, 24);

    assert.deepEqual(
      document
        .getRoot()
        .listAnimations()
        .map((clip) => clip.getName())
        .toSorted(),
      ["idle", "walk"],
    );

    await assert.rejects(
      runRecipe("rig", {
        params: {},
        files: { model_url: at("rig/model.glb") },
        out: at("rig-again"),
      }),
      /already has a skeleton/u,
    );

    await runRecipe("add-animations", {
      params: { names: ["wave"] },
      files: { model_url: at("rig/model.glb"), animation_urls: [at("move.fbx")] },
      out: at("rig-wave"),
    });

    await execute(
      "rig-check",
      `
import bpy
bpy.ops.import_scene.gltf(filepath=${py("rig-wave/model.glb")}, disable_bone_shape=True)
rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
bones = rig.pose.bones
assert 0.05 < bones["LeftUpLeg"].head.x < 0.2, bones["LeftUpLeg"].head
assert 1.2 < bones["LeftArm"].head.z < 1.6, bones["LeftArm"].head
for track in rig.animation_data.nla_tracks:
    track.mute = True
wave = bpy.data.actions["wave"]
rig.animation_data.action = wave
rig.animation_data.action_slot = wave.slots[0]
bpy.context.scene.frame_set(int(wave.frame_range[0]))
arm = bones["LeftForeArm"].head - bones["LeftArm"].head
assert abs(arm.normalized().z) < 0.1, arm
`,
    );
  });

  test("hands close into a fist, stay closed on request, and have a grip for a weapon", async () => {
    await execute(
      "hands",
      `${FIGURE}
for side in (1, -1):
    wrist, way = Vector((side * 0.55, 0, 1.0)), Vector((side * 0.69, 0, -0.72)).normalized()
    for reach, thick in ((0.05, 0.05), (0.17, 0.025)):
        for y in (-0.03, 0, 0.03):
            across = Vector((0, y, 0))
            limb(wrist + across, wrist + way * reach + across, thick)
    limb(wrist, wrist + way * 0.09 + Vector((0, -0.09, 0)), 0.025)
bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active = bpy.context.scene.objects[0]
bpy.ops.object.join()
remesh = bpy.context.object.modifiers.new("remesh", "REMESH")
remesh.mode, remesh.voxel_size = "VOXEL", 0.012
bpy.ops.export_scene.gltf(filepath=${py("hands.glb")}, export_apply=True)
`,
    );

    const { result } = await runRecipe("rig", {
      params: { clips: ["idle", "punch", "gun_aim"], hold: ["right"], preview: false },
      files: { model_url: at("hands.glb") },
      out: at("hands-rig"),
    });

    assert.doesNotMatch(JSON.stringify(result), /hand/u);

    await execute(
      "hands-check",
      `
import bpy, math
bpy.ops.import_scene.gltf(filepath=${py("hands-rig/model.glb")}, disable_bone_shape=True, bone_heuristic="BLENDER")
rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
bones = rig.pose.bones
for track in rig.animation_data.nla_tracks:
    track.mute = True

def curl(clip, side):
    action = bpy.data.actions[clip]
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]
    bpy.context.scene.frame_set(int(sum(action.frame_range) / 2))
    parts = [bones[side + n].rotation_quaternion for n in ("Fingers1", "Fingers2", "Fingers3")]
    assert bones[side + "Grip"].parent.name == side + "Hand"
    return math.degrees(sum(q.angle for q in parts))

for clip, side, least, most in (
    ("idle", "Left", -1, 1),
    ("punch", "Left", 200, 240),
    ("idle", "Right", 160, 240),
):
    assert least < curl(clip, side) < most, (clip, side, curl(clip, side))
assert bones["LeftThumb1"].head.y < bones["LeftHand"].head.y
curl("gun_aim", "Right")
apart = (bones["LeftGrip"].head - bones["RightGrip"].head).length
assert apart < 0.08, apart
`,
    );
  });

  test("arms that are one piece with the side of the body come free of it", async () => {
    await execute(
      "stuck",
      `${FIGURE}
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(0, 0, 1.13))
bpy.context.object.scale = (0.29, 0.24, 0.36)
limb((0, 0, 1.5), (0, 0, 1.66), 0.18)
for side in (1, -1):
    limb((side * 0.12, 0, 1.4), (side * 0.3, 0, 1.38), 0.12)
    limb((side * 0.3, 0, 1.38), (side * 0.34, 0, 1.12), 0.12)
    limb((side * 0.34, 0, 1.12), (side * 0.34, 0, 0.78), 0.1)
    limb((side * 0.11, 0, 0.9), (side * 0.13, 0, 0.06), 0.13)
    limb((side * 0.13, 0, 0.05), (side * 0.13, -0.16, 0.05), 0.1)
bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active = bpy.context.scene.objects[0]
bpy.ops.object.join()
remesh = bpy.context.object.modifiers.new("remesh", "REMESH")
remesh.mode, remesh.voxel_size = "VOXEL", 0.02
bpy.ops.export_scene.gltf(filepath=${py("stuck.glb")}, export_apply=True)
`,
    );

    const joints = {
      LeftArm: [0.16, 0, 0.79],
      LeftForeArm: [0.194, 0, 0.65],
      LeftHand: [0.194, 0, 0.5],
      LeftHandEnd: [0.194, 0, 0.43],
      RightArm: [-0.16, 0, 0.79],
      RightForeArm: [-0.194, 0, 0.65],
      RightHand: [-0.194, 0, 0.5],
      RightHandEnd: [-0.194, 0, 0.43],
    };

    const { result } = await runRecipe("rig", {
      params: { clips: ["jump"], preview: false, joints },
      files: { model_url: at("stuck.glb") },
      out: at("stuck-rig"),
    });

    assert.match(JSON.stringify(result), /cut free/u);

    await execute(
      "stuck-check",
      `
import bpy
bpy.ops.import_scene.gltf(filepath=${py("stuck-rig/model.glb")}, disable_bone_shape=True)
skin = max((o for o in bpy.context.scene.objects if o.type == "MESH"), key=lambda o: len(o.data.vertices))
arm = {g.index for g in skin.vertex_groups if "Arm" in g.name or "Hand" in g.name}
held = [
    sum(g.weight for g in v.groups if g.group in arm)
    for v in skin.data.vertices
    if 0.1 < abs(v.co.x) < 0.25 and 1.0 < v.co.z < 1.2
]
assert sum(held) / len(held) < 0.02, sum(held) / len(held)
`,
    );
  });

  test("a glove's spread fingers bend one by one, and a big boot doesn't hold up a knee", async () => {
    await execute(
      "glove",
      `${FIGURE}
for side in (1, -1):
    wrist, way = Vector((side * 0.55, 0, 1.0)), Vector((side * 0.69, 0, -0.72)).normalized()
    limb(wrist, wrist + way * 0.08, 0.1)
    for y in (-0.15, 0, 0.15):
        limb(wrist + way * 0.08, wrist + way * 0.24 + Vector((0, y, 0)), 0.08)
    limb(wrist, wrist + way * 0.02 + Vector((0, -0.18, 0)), 0.06)
    limb((side * 0.13, -0.08, 0.07), (side * 0.13, -0.14, 0.07), 0.16)
bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active = bpy.context.scene.objects[0]
bpy.ops.object.join()
remesh = bpy.context.object.modifiers.new("remesh", "REMESH")
remesh.mode, remesh.voxel_size = "VOXEL", 0.02
bpy.ops.export_scene.gltf(filepath=${py("glove.glb")}, export_apply=True)
`,
    );

    const { result } = await runRecipe("rig", {
      params: { clips: ["death"], preview: false },
      files: { model_url: at("glove.glb") },
      out: at("glove-rig"),
    });

    assert.doesNotMatch(JSON.stringify(result), /hand is/u);

    await execute(
      "glove-check",
      `
import bpy
import numpy as np
bpy.ops.import_scene.gltf(filepath=${py("glove-rig/model.glb")}, disable_bone_shape=True)
rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
for side in ("Left", "Right"):
    for finger in ("Fingers1", "FingersB1", "FingersC1"):
        assert side + finger in rig.pose.bones, [b.name for b in rig.pose.bones]
for track in rig.animation_data.nla_tracks:
    track.mute = True
death = bpy.data.actions["death"]
rig.animation_data.action = death
rig.animation_data.action_slot = death.slots[0]
heights = []
for frame in range(int(death.frame_range[1])):
    bpy.context.scene.frame_set(frame)
    bones = rig.pose.bones
    if bones["Hips"].head.z > 0.3:
        heights.append(min(bones[s + "Leg"].head.z for s in ("Left", "Right")))
assert min(heights) < 0.11, min(heights)
`,
    );
  });

  test("a cape hangs from the hips down, and wide boots stay apart", async () => {
    await execute(
      "cape",
      `${FIGURE}
for side in (1, -1):
    limb((side * 0.2, 0, 0.15), (side * 0.2, -0.05, 0.15), 0.3)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.21, 0.9))
cape = bpy.context.object
cape.scale = (0.5, 0.02, 1.08)
cape.rotation_euler.x = 0.18
bpy.ops.object.modifier_add(type="SUBSURF")
cape.modifiers[0].subdivision_type, cape.modifiers[0].levels = "SIMPLE", 4
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=${py("cape.glb")}, export_apply=True)
`,
    );
    await runRecipe("rig", {
      params: { clips: ["idle"], height_meters: 1.7, preview: false },
      files: { model_url: at("cape.glb") },
      out: at("cape-rig"),
    });
    await execute(
      "cape-check",
      `
import bpy
bpy.ops.import_scene.gltf(filepath=${py("cape-rig/model.glb")}, disable_bone_shape=True)
seen = 0
for o in bpy.context.scene.objects:
    if o.type != "MESH":
        continue
    names = {g.index: g.name for g in o.vertex_groups}
    for v in o.data.vertices:
        if v.co.y > 0.2 and v.co.z < 0.6:
            seen += 1
            pulled = {names[g.group]: g.weight for g in v.groups if g.weight > 0.05}
            assert all("Leg" in n or n == "Hips" for n in pulled), pulled
assert seen > 20, seen
rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
for track in rig.animation_data.nla_tracks:
    track.mute = True
idle = bpy.data.actions["idle"]
rig.animation_data.action = idle
rig.animation_data.action_slot = idle.slots[0]
bpy.context.scene.frame_set(20)
apart = (rig.pose.bones["LeftFoot"].head - rig.pose.bones["RightFoot"].head).length
assert apart > 0.27, apart
`,
    );
  });

  test("a robe that trails behind and hangs from the arms hides neither the front nor the shoulders", async () => {
    await execute(
      "robe",
      `${FIGURE}
def panel(low, high):
    low, high = Vector(low), Vector(high)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(low + high) / 2)
    bpy.context.object.scale = high - low

panel((-0.28, -0.08, 0), (0.28, 0.32, 0.5))
for side in (1, -1):
    for i in range(9):
        x = 0.14 + 0.04 * i
        panel((side * x, 0, 0.55), (side * (x + 0.045), 0.1, 1.42 - 1.05 * (x - 0.12)))
bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active = bpy.context.scene.objects[0]
bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=${py("robe.glb")}, use_selection=True)
`,
    );

    const { result } = await runRecipe("rig", {
      params: { clips: ["idle"], preview: false },
      files: { model_url: at("robe.glb") },
      out: at("robe-rig"),
    });

    const { joints, turned } = z
      .object({
        joints: z.record(z.string(), z.tuple([z.number(), z.number(), z.number()])),
        turned: z.number(),
      })
      .parse(result);

    assert.equal(turned, 0);
    assert.ok((joints.LeftArm?.[2] ?? 0) > 0.72, JSON.stringify(joints.LeftArm));
    assert.ok((joints.LeftArm?.[0] ?? 1) < 0.15, JSON.stringify(joints.LeftArm));
  });

  test("a tank on the back and the valve under it move as one piece", async () => {
    await execute(
      "tank",
      `${FIGURE}
limb((0, 0.24, 1.16), (0, 0.24, 1.42), 0.16)
limb((0, 0.2, 1.0), (0, 0.2, 1.1), 0.05)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=${py("tank.glb")})
`,
    );
    await runRecipe("rig", {
      params: { clips: ["idle"], height_meters: 1.8 },
      files: { model_url: at("tank.glb") },
      out: at("tank-rig"),
    });
    await execute(
      "tank-check",
      `
import bpy
bpy.ops.import_scene.gltf(filepath=${py("tank-rig/model.glb")}, disable_bone_shape=True)
held = {"tank": set(), "valve": set()}
for o in bpy.context.scene.objects:
    if o.type != "MESH":
        continue
    for v in o.data.vertices:
        at = o.matrix_world @ v.co
        if at.y > 0.15 and abs(at.x) < 0.1:
            weights = sorted((o.vertex_groups[g.group].name, round(g.weight, 1)) for g in v.groups if g.weight > 0.05)
            held["tank" if at.y > 0.25 else "valve"].add(tuple(weights))
assert len(held["tank"]) == 1 and held["tank"] == held["valve"], held
`,
    );
  });

  test("an FBX converts with its animation", async () => {
    const { result } = await runRecipe("fbx-to-glb", {
      params: {},
      files: { model_url: at("move.fbx") },
      out: at("convert"),
    });

    assert.partialDeepStrictEqual(result, { armatures: 1, meshes: 1 });
  });

  test("a clip keeps its length, whatever frame rate it was made at", async () => {
    const { outputs } = await runRecipe("fbx-to-glb", {
      params: {},
      files: { model_url: at("moving.glb") },
      out: at("moving"),
    });

    const [glb] = outputs;
    assert.ok(glb);
    const document = await read(glb.path);

    const ends = document
      .getRoot()
      .listAnimations()
      .flatMap((clip) => clip.listSamplers())
      .map((sampler) => sampler.getInput()?.getMax([])[0] ?? 0);

    assert.ok(Math.abs(Math.max(...ends) - 28 / 30) < 1e-3, `ends at ${ends.join(", ")}`);
  });

  test("a rigged model is framed by its own size, not by the shape its bones are drawn with", async () => {
    const { result } = await runRecipe("render", {
      params: { samples: 1, size: 64 },
      files: { model_url: at("hero.glb") },
      out: at("framed"),
    });

    const { max, min } = z
      .object({ bounds: z.object({ max: z.array(z.number()), min: z.array(z.number()) }) })
      .parse(result).bounds;

    assert.deepEqual(
      max.map((high, axis) => Number((high - (min[axis] ?? 0)).toFixed(3))),
      [0.4, 0.4, 0.4],
    );
  });

  test("a turntable and a scene animation render as MP4", async () => {
    const turntable = await runRecipe("render", {
      params: { frames: 3, samples: 1, size: 64 },
      files: { model_url: at("low.glb") },
      out: at("turntable"),
    });

    assert.deepEqual(
      turntable.outputs.map((o) => o.name),
      ["turntable.mp4"],
    );

    const scene = await execute(
      "camera",
      "bpy.ops.mesh.primitive_cube_add()\nbpy.ops.object.camera_add(location=(0,-8,0), rotation=(1.57,0,0))\nbpy.context.scene.camera = bpy.context.object",
    );

    const animation = await runRecipe("blender-render", {
      params: { session_id: crypto.randomUUID(), frames: 3, samples: 1, size: 64 },
      files: { scene },
      out: at("animation"),
    });

    assert.deepEqual(
      animation.outputs.map((o) => o.name),
      ["animation.mp4"],
    );
  });

  test("procedural materials are reported, and bake into the GLB on request", async () => {
    const scene = await execute(
      "procedural",
      `
import bpy
bpy.ops.mesh.primitive_cube_add()
box = bpy.context.object
box.name = "Rock"
box.modifiers.new("Copies", "ARRAY").count = 2
m = bpy.data.materials.new("stone")
m.use_nodes = True
t = m.node_tree
shader = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
shader.inputs["Metallic"].default_value = 1
noise = t.nodes.new("ShaderNodeTexNoise")
bump = t.nodes.new("ShaderNodeBump")
t.links.new(noise.outputs["Color"], shader.inputs["Base Color"])
t.links.new(noise.outputs[0], shader.inputs["Roughness"])
t.links.new(noise.outputs[0], bump.inputs["Height"])
t.links.new(bump.outputs["Normal"], shader.inputs["Normal"])
mix = t.nodes.new("ShaderNodeMixShader")
t.links.new(shader.outputs[0], mix.inputs[2])
mix.inputs["Fac"].default_value = 1
t.links.new(mix.outputs[0], t.get_output_node("ALL").inputs["Surface"])
box.data.materials.append(m)
bpy.ops.mesh.primitive_cube_add(location=(0, 3, 0))
glow = bpy.data.materials.new("glow")
glow.use_nodes = True
t = glow.node_tree
lamp = t.nodes.new("ShaderNodeEmission")
t.links.new(lamp.outputs[0], t.get_output_node("ALL").inputs["Surface"])
bpy.context.object.data.materials.append(glow)
bpy.ops.mesh.primitive_cube_add(location=(0, 6, 0))
leaf = bpy.data.materials.new("leaf")
leaf.use_nodes = True
t = leaf.node_tree
picture = t.nodes.new("ShaderNodeTexImage")
picture.image = bpy.data.images.new("leaf", 8, 8, alpha=True)
cut = t.nodes.new("ShaderNodeMath")
cut.operation = "GREATER_THAN"
t.links.new(picture.outputs["Alpha"], cut.inputs[0])
t.links.new(cut.outputs[0], next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED").inputs["Alpha"])
bpy.context.object.data.materials.append(leaf)
`,
    );

    const lost = await exportScene(scene, "lost", {});

    assert.deepEqual(lost.result, {
      format: "glb",
      lost_materials: { stone: ["base_color", "roughness", "normal"] },
    });
    assert.equal(lost.document.getRoot().listTextures().length, 1);

    const cutout = lost.document
      .getRoot()
      .listMaterials()
      .find((material) => material.getName() === "leaf");

    assert.equal(cutout?.getAlphaMode(), "MASK");

    const kept = await exportScene(scene, "kept", { bake_size: 128 });
    assert.deepEqual(kept.result, { format: "glb", baked: ["Rock"] });

    const rock = kept.document
      .getRoot()
      .listMaterials()
      .find((material) => material.getNormalTexture());

    assert.deepEqual(rock?.getBaseColorTexture()?.getSize(), [128, 128]);
    assert.ok(rock.getMetallicRoughnessTexture());
    assert.ok(rock.getNormalTexture());
    const flatImageBytes = 1000;
    const noise = rock.getBaseColorTexture()?.getImage()?.byteLength ?? 0;
    assert.ok(noise > 5 * flatImageBytes, `${noise} bytes`);
  });

  test("a detailed model's maps bake onto a light one", async () => {
    const { outputs } = await runRecipe("bake", {
      params: { maps: ["normal", "ao", "base_color", "roughness", "metallic"], size: 128 },
      files: { high_url: at("high.glb"), low_url: at("low.glb") },
      out: at("bake"),
    });

    const [glb] = outputs;
    assert.ok(glb);
    const material = materialOf(await read(glb.path));
    assert.ok(material.getNormalTexture());
    assert.ok(material.getOcclusionTexture());
    assert.ok(material.getBaseColorTexture());
    assert.ok(material.getMetallicRoughnessTexture());
  });

  test("a light copy keeps the look and refuses a model that is light already", async () => {
    const { outputs, result } = await lighten(300);

    assert.partialDeepStrictEqual(result, { maps: ["normal", "base_color"] });
    const [glb] = outputs;
    assert.ok(glb);
    const document = await read(glb.path);
    const material = materialOf(document);
    assert.ok(material.getNormalTexture());
    assert.ok(material.getBaseColorTexture());
    assert.equal(material.getMetallicFactor(), 1);
    assert.equal(document.getRoot().listSkins().length, 1);
    assert.equal(document.getRoot().listAnimations().length, 1);
    const [primitive] = document.getRoot().listMeshes()[0]?.listPrimitives() ?? [];
    const triangles = (primitive?.getIndices()?.getCount() ?? 0) / 3;
    assert.ok(triangles > 200 && triangles <= 300, `${triangles} triangles`);
    assert.ok(primitive?.getAttribute("JOINTS_0"));

    await assert.rejects(lighten(100_000), /already has/u);
  });

  test("parts almost touching don't take each other's colour on a light copy", async () => {
    const { outputs } = await lighten(400, "close");
    const [light] = outputs;
    assert.ok(light);
    await expectOwnColours(light.path, 2.01);
  });

  test("a matte light copy drops the shine and keeps the paint", async () => {
    const { outputs, result } = await runRecipe("decimate", {
      params: { matte: true, size: 128, triangles: 300 },
      files: { model_url: at("detailed.glb") },
      out: at("low-matte"),
    });

    assert.partialDeepStrictEqual(result, { maps: ["normal", "base_color"] });
    const [glb] = outputs;
    assert.ok(glb);
    const material = materialOf(await read(glb.path));
    assert.ok(material.getBaseColorTexture());
    assert.equal(material.getMetallicFactor(), 0);
    assert.ok(Math.abs(material.getRoughnessFactor() - 0.8) < 0.01);
  });

  test("a resized model keeps each part's own colour, on a light copy and in a bake", async () => {
    const { outputs } = await lighten(400, "resized");
    const [light] = outputs;
    assert.ok(light);
    await expectOwnColours(light.path);

    const baked = await runRecipe("bake", {
      params: { extrusion: 0.3, maps: ["base_color"], size: 128 },
      files: { high_url: at("resized.glb"), low_url: light.path },
      out: at("bake-resized"),
    });

    const [glb] = baked.outputs;
    assert.ok(glb);
    await expectOwnColours(glb.path);
  });

  test("a picture is painted onto the side of the model it shows, the right way round", async () => {
    const { outputs, result } = await projectTexture("front", "tall");

    assert.partialDeepStrictEqual(result, { faces_degrees: 90, skipped: ["back"] });
    const [glb] = outputs;
    assert.ok(glb);

    await execute(
      "repainted",
      `
import bpy
bpy.ops.import_scene.gltf(filepath=${JSON.stringify(glb.path)})
box = next(o for o in bpy.context.scene.objects if o.type == "MESH")
image = next(n.image for n in box.active_material.node_tree.nodes if n.type == "TEX_IMAGE")
w, h = image.size
front = next(p for p in box.data.polygons if (box.matrix_world.to_3x3() @ p.normal).x > 0.9)
corners = [(box.matrix_world @ box.data.vertices[box.data.loops[i].vertex_index].co,
            box.data.uv_layers.active.data[i].uv) for i in front.loop_indices]
middle = sum((uv for _, uv in corners[1:]), corners[0][1].copy()) / len(corners)
for place, uv in corners:
    u, v = middle.lerp(uv, 0.5)
    red, green = image.pixels[(int(v * h) * w + int(u * w)) * 4:][:2]
    # Facing the camera from +X, the picture's left half is the box's -Y side.
    assert (red > 0.8 and green < 0.2) == (place.y < 0), (tuple(place), red, green)
`,
    );

    await assert.rejects(projectTexture("tall"), /outline matches only/u);
  });

  test("painting by part keeps checks and stains, and passes over a part seen only at a slant", async () => {
    await execute(
      "checked",
      `
import bpy
from parts import *
clear()
COAT, LEGS, APRON = paint("coat", "#eeeae0"), paint("legs", "#99928a"), paint("apron", "#26221e")
SKIN, LEDGE = paint("skin", "#d99a30"), paint("ledge", "#3060c0")
box("coat", (-.3, .3), (-.2, .2), (1.0, 1.7), COAT)
loft("legs", [level(z, -.25, .25, -.2, .2) for z in (0, .9)], LEGS, ends=(0, 0))
box("apron", (-.32, .32), (-.22, .22), (.5, 1.0), APRON)
for s in (1, -1):
    box("arm", tuple(sorted((s * .31, s * .42))), (-.08, .08), (.8, 1.6), SKIN)
ledge = bpy.data.meshes.new("ledge")
ledge.from_pydata([(-.3, -.2, 1.701), (.3, -.2, 1.701), (.3, .2, 1.725), (-.3, .2, 1.725)], [], [(0, 1, 2, 3)])
ledge.materials.append(LEDGE)
bpy.context.scene.collection.objects.link(bpy.data.objects.new("ledge", ledge))
bpy.ops.export_scene.gltf(filepath=${py("checked-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 512, triangles: 1000 },
      files: { model_url: at("checked-parts.glb") },
      out: at("checked-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const pictures: RecipeFiles = Object.fromEntries(
      await Promise.all(
        ["front", "left", "back"].map(async (view) => {
          const shot = await runRecipe("render", {
            params: { engine: "paint", size: 768, transparent: false, view },
            files: { model_url: model.path },
            out: at(`checked-${view}`),
          });

          const [picture] = shot.outputs;
          assert.ok(picture);

          return [`${view}_url`, picture.path] as const;
        }),
      ),
    );

    await execute(
      "drawn",
      `
import bpy
import numpy as np
for path in ${JSON.stringify(Object.values(pictures))}:
    image = bpy.data.images.load(path)
    w, h = image.size
    px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
    y, x = np.mgrid[:h, :w]
    legs = np.abs(px[..., :3] - np.array([0x99, 0x92, 0x8a]) / 255).max(-1) < 0.05
    rows, cols = np.nonzero(legs)
    assert legs.sum() > 5000
    px[legs, :3] = np.where(((x // 9 + y // 9) % 2)[legs][:, None], 0.13, 0.85)
    px[legs & (y > np.percentile(rows, 99) - 16), :3] = np.array([0x26, 0x22, 0x1e]) / 255  # the apron's hem, drawn lower
    coat = np.abs(px[..., :3] - np.array([0xee, 0xea, 0xe0]) / 255).max(-1) < 0.05
    rows, cols = np.nonzero(coat)
    stain = coat & (np.hypot(x - cols.mean(), y - rows.mean()) < 22)
    px[stain, :3] = np.array([0xd9, 0x9a, 0x30]) / 255
    image.pixels.foreach_set(px.ravel())
    image.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { ...pictures, model_url: model.path },
      out: at("checked-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);

    const shots = await Promise.all(
      ["front", "left", "back"].map(async (view) => {
        const shot = await runRecipe("render", {
          params: { engine: "paint", size: 768, transparent: false, view },
          files: { model_url: glb.path },
          out: at(`checked-after-${view}`),
        });

        const [picture] = shot.outputs;
        assert.ok(picture);

        return picture.path;
      }),
    );

    await execute(
      "compared",
      `
import bpy
import numpy as np
def read(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    return np.array(image.pixels[:], np.float32).reshape(h, w, 4)[..., :3]
for before, after in zip(${JSON.stringify(Object.values(pictures))}, ${JSON.stringify(shots)}):
    old, new = read(before), read(after)
    h, w = old.shape[:2]
    low = slice(int(h * .1), int(h * .28)), slice(int(w * .4), int(w * .6))
    dark = [(picture[low].mean(-1) < 0.4).mean() for picture in (old, new)]
    assert dark[1] > 0.6 * dark[0], ("the checks are gone", before, dark)
    black = [np.percentile(picture[low].mean(-1), 10) for picture in (old, new)]
    assert black[1] < 0.75 * black[0], ("a renderer would add its shine twice", before, black)
    high = slice(int(h * .6), int(h * .9)), slice(int(w * .42), int(w * .58))
    stain = [(picture[high][..., 2] < 0.45).sum() for picture in (old, new)]
    assert stain[0] > 800 and stain[1] > 0.75 * stain[0], ("the stain shrank", before, stain)
`,
    );

    await execute(
      "under-the-apron",
      `
import bpy
import numpy as np
def faces(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    o = next(o for o in bpy.data.objects if o.type == "MESH")
    shader = next(n for n in o.active_material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    image = shader.inputs["Base Color"].links[0].from_node.image
    w, h = image.size
    px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)[..., :3]
    uv = np.array([tuple(d.uv) for d in o.data.uv_layers.active.data])
    at = np.array([tuple(o.matrix_world @ v.co) for v in o.data.vertices])
    return px, [(uv[list(f.loop_indices)], at[list(f.vertices)]) for f in o.data.polygons]
def look(px, uv):
    h, w = px.shape[:2]
    return px[(uv[..., 1] * h).astype(int).clip(0, h - 1), (uv[..., 0] * w).astype(int).clip(0, w - 1)]
flat, spots = faces(${JSON.stringify(model.path)})
new, _ = faces(${JSON.stringify(glb.path)})
rng = np.random.default_rng(1)
heights, light, turns = [], [], []
for uv, at in spots:
    if np.abs(look(flat, uv.mean(0)) - np.array([0x99, 0x92, 0x8a]) / 255).max() > 0.05:
        continue
    area = np.linalg.norm(np.cross(at[1] - at[0], at[2] - at[0])) / 2
    share = rng.dirichlet((1, 1, 1), int(area * 2e4) + 1)
    heights.append((share @ at)[:, 2])
    turns.append(np.degrees(np.arctan2((share @ at)[:, 0] / .25, -(share @ at)[:, 1] / .2)))
    light.append(look(new, share @ uv).mean(-1))
heights, light, turns = (np.concatenate(found) for found in (heights, light, turns))
for low in (.42, .55, .7):
    here = light[(heights > low) & (heights < low + .12)]
    dark = (here < 0.35).mean()
    assert len(here) > 500 and 0.2 < dark < 0.75, ("no checks under the apron", low, len(here), dark)
for turn in (30, 50, 70):  # between the front picture and the left one
    here = light[(heights > .08) & (heights < .4) & (abs(turns - turn) < 10)]
    dark, pale = (here < 0.35).mean(), (here > 0.55).mean()
    assert dark > 0.25 and pale > 0.25, ("the checks fade at a slant", turn, dark, pale)
`,
    );

    await assert.rejects(
      runRecipe("project-texture", {
        params: { by_part: true },
        files: { ...pictures, model_url: glb.path },
        out: at("checked-again"),
      }),
      /already painted/u,
    );
  });

  test("eyes and hair drawn on a face stay, dark as the hair beside them, and stay in place", async () => {
    await execute(
      "faced",
      `
from parts import *
clear()
SKIN, HAIR, COAT = paint("skin", "#c89070"), paint("hair", "#1c1512"), paint("coat", "#4060a0")
box("head@Head", (-.15, .15), (-.15, .15), (1.4, 1.8), SKIN)
box("hair@Head", (-.18, .18), (-.1, .19), (1.45, 1.86), HAIR)
box("lock@Head", (-.15, -.11), (-.17, -.1), (1.5, 1.82), HAIR)
box("coat", (-.3, .3), (-.2, .2), (0, 1.4), COAT)
bpy.ops.export_scene.gltf(filepath=${py("faced-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 512, triangles: 500 },
      files: { model_url: at("faced-parts.glb") },
      out: at("faced-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const seen = async (url: string, name: string) => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 768, transparent: false, view: "front" },
        files: { model_url: url },
        out: at(name),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const front = await seen(model.path, "faced-front");

    await execute(
      "eyed",
      `
import bpy
import numpy as np
image = bpy.data.images.load(${JSON.stringify(front)})
w, h = image.size
px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
skin = np.abs(px[..., :3] - np.array([0xc8, 0x90, 0x70]) / 255).max(-1) < 0.05
rows, cols = np.nonzero(skin)
low, tall = rows.min(), np.ptp(rows)
left, wide = cols.min(), np.ptp(cols)
for start, end, foot in ((0, .38, .62), (.6, .85, .62), (0, .7, .2)):  # two eyes, and hair across a cheek
    mark = slice(low + int(tall * foot), low + int(tall * (foot + .08))), slice(left + int(wide * start), left + int(wide * end))
    px[mark][..., :3] = np.array([0x1c, 0x15, 0x12]) / 255
image.pixels.foreach_set(px.ravel())
image.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { front_url: front, model_url: model.path },
      out: at("faced-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);
    const shown = await seen(glb.path, "faced-after");

    await execute(
      "eyes-compared",
      `
import bpy
import numpy as np
def dark(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)[..., :3].mean(-1)
    rows, cols = np.nonzero(px < 0.9)
    low, high = int(h * .5), int(h * .93)
    middle = (cols.min() + cols.max()) // 2
    return px[low:high, middle - int(h * .045) : middle + int(h * .07)] < 0.25
old, new = dark(${JSON.stringify(front)}), dark(${JSON.stringify(shown)})
kept = (old & new).sum() / old.sum()
assert old.sum() > 300 and kept > 0.75, ("the eyes or the hair are gone or moved", old.sum(), kept)
`,
    );
  });

  test("a side picture marks the ears of a face, and not its cheeks", async () => {
    await execute(
      "cheeks",
      `
from parts import *
clear()
box("head@Head", (-.15, .15), (-.15, .15), (1.4, 1.8), paint("skin", "#c89070"))
box("coat", (-.3, .3), (-.2, .2), (0, 1.4), paint("coat", "#4060a0"))
bpy.ops.export_scene.gltf(filepath=${py("cheeks-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 512, triangles: 300 },
      files: { model_url: at("cheeks-parts.glb") },
      out: at("cheeks-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const seen = async (url: string, view: string, name: string) => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 768, transparent: false, view },
        files: { model_url: url },
        out: at(name),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const [front, left] = await Promise.all([
      seen(model.path, "front", "cheeks-front"),
      seen(model.path, "left", "cheeks-left"),
    ]);

    const head = `
import bpy
import numpy as np
def head_of(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
    rows, cols = np.nonzero(px[..., 0] > px[..., 2] + .1)
    low, tall, near, deep = rows.min(), np.ptp(rows), cols.min(), np.ptp(cols)
    spots = [(slice(low + int(tall * .4), low + int(tall * .6)),
              slice(near + int(deep * a), near + int(deep * (a + .12)))) for a in (.2, .7)]
    return image, px, spots
`;

    await execute(
      "cheeks-marked",
      `${head}
image, px, spots = head_of(${JSON.stringify(left)})
for spot in spots:
    px[spot][..., :3] *= .86
image.pixels.foreach_set(px.ravel())
image.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { front_url: front, left_url: left, model_url: model.path },
      out: at("cheeks-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);

    await execute(
      "cheeks-compared",
      `${head}
_, px, spots = head_of(${JSON.stringify(await seen(glb.path, "left", "cheeks-after"))})
light = px[..., :3].mean(-1)
skin = np.median(light[spots[0][0].start - 20 : spots[0][0].start - 10, spots[0][1].start : spots[1][1].stop])
cheek, ear = (float(skin - np.median(light[spot])) for spot in spots)
assert ear > .05 and cheek < .5 * ear, ("marks on the cheek and the ear", cheek, ear)
`,
    );
  });

  test("folds drawn beside the modelled ones move into the modelled ones", async () => {
    await execute(
      "folded",
      `
from parts import *
clear()
loft("skirt", [level(.9, -.3, .3, -.3, .3), level(0, -.5, .5, -.5, .5)], paint("cloth", "#e0d8c8"),
     around=240, wave=pleats(12, .2))
box("coat", (-.28, .28), (-.28, .28), (.9, 1.7), paint("coat", "#4060a0"))
bpy.ops.export_scene.gltf(filepath=${py("folded-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 1024, triangles: 9000 },
      files: { model_url: at("folded-parts.glb") },
      out: at("folded-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const seen = async (url: string, name: string) => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 768, transparent: false, view: "front" },
        files: { model_url: url },
        out: at(name),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const front = await seen(model.path, "folded-front");

    const bare = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { front_url: front, model_url: model.path },
      out: at("folded-bare"),
    });

    const plain = bare.outputs.find((item) => item.name === "model.glb");
    assert.ok(plain);
    const own = await seen(plain.path, "folded-own");

    const look = `
import bpy
import numpy as np
def pale(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
    return image, px, px[..., 0] > px[..., 2]
def rows(mask):
    at = np.nonzero(mask.any(1))[0]
    return slice(at[0] + int(np.ptp(at) * .4), at[0] + int(np.ptp(at) * .6))
def across(px, mask):
    here = rows(mask)
    middle = (np.nonzero(mask.any(0))[0][[0, -1]].mean() + np.arange(-60, 61)).astype(int)
    return px[here][:, middle, :3].mean((0, 2)), middle
`;

    await execute(
      "folds-drawn",
      `${look}
_, px, mask = pale(${JSON.stringify(own)})
line, middle = across(px, mask)
ridge = int(line.argmax())
assert line.max() - line.min() > .04, ("the modelled creases are not darker", line.min(), line.max())
image, px, mask = pale(${JSON.stringify(front)})
here = np.zeros(mask.shape, bool)
here[:, middle[ridge] - 3 : middle[ridge] + 4] = True
px[here & mask, :3] *= .85
image.pixels.foreach_set(px.ravel())
image.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { front_url: front, model_url: model.path },
      out: at("folded-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);

    await execute(
      "folds-compared",
      `${look}
old, new = (across(*pale(path)[1:])[0] for path in (${JSON.stringify(own)}, ${JSON.stringify(await seen(glb.path, "folded-after"))}))
ridge = slice(old.argmax() - 1, old.argmax() + 2)
left = float((old - new)[ridge].mean() / (.15 * old[ridge].mean()))
assert left < .7, ("the drawn fold still shows beside the modelled ones", left)
`,
    );
  });

  test("a part that a picture was drawn without keeps its own colour", async () => {
    await execute(
      "tailed",
      `
from parts import *
clear()
SKIN, HAIR, COAT = paint("skin", "#c89070"), paint("hair", "#1c1512"), paint("coat", "#4060a0")
box("head", (-.15, .15), (-.15, .15), (1.4, 1.75), SKIN)
box("cap", (-.2, .2), (-.17, .19), (1.66, 1.86), HAIR)
box("back", (-.25, .25), (-.15, .15), (.9, 1.4), SKIN)
box("tail", (-.06, .06), (.15, .21), (1.0, 1.7), HAIR)
box("coat", (-.3, .3), (-.2, .2), (0, .9), COAT)
bpy.ops.export_scene.gltf(filepath=${py("tailed-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 512, triangles: 500 },
      files: { model_url: at("tailed-parts.glb") },
      out: at("tailed-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const seen = async (url: string, view: string, name: string) => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 768, transparent: false, view },
        files: { model_url: url },
        out: at(name),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const [front, back] = await Promise.all([
      seen(model.path, "front", "tailed-front"),
      seen(model.path, "back", "tailed-back"),
    ]);

    await execute(
      "tail-gone",
      `
import bpy
import numpy as np
image = bpy.data.images.load(${JSON.stringify(back)})
w, h = image.size
px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
hair = np.abs(px[..., :3] - np.array([0x1c, 0x15, 0x12]) / 255).max(-1) < 0.05
rows = np.nonzero(hair.any(1))[0]
hair[rows.min() + int(np.ptp(rows) * .76):] = False
assert hair.sum() > 3000, hair.sum()
px[hair, :3] = np.array([0xc8, 0x90, 0x70]) / 255
image.pixels.foreach_set(px.ravel())
image.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { back_url: back, front_url: front, model_url: model.path },
      out: at("tailed-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);

    await execute(
      "tail-kept",
      `
import bpy
import numpy as np
image = bpy.data.images.load(${JSON.stringify(await seen(glb.path, "back", "tailed-after"))})
w, h = image.size
px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)[..., :3].mean(-1)
rows, cols = np.nonzero(px < 0.9)
low, tall, middle = rows.min(), np.ptp(rows), (cols.min() + cols.max()) // 2
tail = px[low + int(tall * .57) : low + int(tall * .85), middle - 10 : middle + 10]
assert (tail < 0.25).mean() > 0.9, ("the tail took the skin's colour", float(tail.mean()))
`,
    );
  });

  test("a light copy keeps the legs under a skirt, and drops a body inside a coat", async () => {
    await execute(
      "skirted",
      `
from parts import *
clear()
LEGS, SKIRT, COAT = paint("legs", "#40a060"), paint("skirt", "#4060a0"), paint("coat", "#c04040")
BODY = paint("body", "#e0c030")
box("legs@Hips,Spine", (-.1, .1), (-.1, .1), (0, .9), LEGS)
box("skirt@Hips,LeftUpLeg,RightUpLeg", (-.4, .4), (-.4, .4), (.3, 1.0), SKIRT)
box("body@Spine", (-.1, .1), (-.1, .1), (1.2, 1.6), BODY)
box("coat@Spine,Spine01", (-.4, .4), (-.4, .4), (1.0, 1.9), COAT)
bpy.ops.export_scene.gltf(filepath=${py("skirted-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { drop_hidden: true, size: 256, triangles: 500 },
      files: { model_url: at("skirted-parts.glb") },
      out: at("skirted-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    await execute(
      "legs-kept",
      `
import bpy
import numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=${JSON.stringify(model.path)})
o = next(o for o in bpy.data.objects if o.type == "MESH")
near = [o.matrix_world @ f.center for f in o.data.polygons]
near = np.array([tuple(at) for at in near if max(abs(at.x), abs(at.y)) < .15 and at.z < 1.8])
assert near[:, 2].max() < 1.1, ("the body inside the coat is still there", near[:, 2].max())
assert near[:, 2].max() > .85, ("the legs end under the skirt", near[:, 2].max())
`,
    );
  });

  test("a seam between two parts of one colour stays as straight as it was drawn", async () => {
    await execute(
      "seamed",
      `
from parts import *
clear()
COAT, FLAP, SKIN = paint("coat", "#dccfc4"), paint("flap", "#f3ebe2"), paint("skin", "#c07850")
box("coat", (-.3, .3), (-.2, .2), (0, 1.4), COAT)
box("flap", (-.08, .22), (-.21, -.19), (.05, 1.35), FLAP)
box("head@Head", (-.15, .15), (-.15, .15), (1.4, 1.8), SKIN)
bpy.ops.export_scene.gltf(filepath=${py("seamed-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 512, triangles: 500 },
      files: { model_url: at("seamed-parts.glb") },
      out: at("seamed-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const seen = async (url: string, name: string) => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 768, transparent: false, view: "front" },
        files: { model_url: url },
        out: at(name),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const front = await seen(model.path, "seamed-front");

    await execute(
      "stained",
      `
import bpy
import numpy as np
image = bpy.data.images.load(${JSON.stringify(front)})
w, h = image.size
px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
flat = px[..., :3].copy()
near = lambda colour: np.abs(flat - np.array(colour) / 255).max(-1) < 0.04
coat, flap = near((0xdc, 0xcf, 0xc4)), near((0xf3, 0xeb, 0xe2))
chance = np.random.RandomState(4)
stains = np.kron(chance.rand(h // 24 + 1, w // 24 + 1) ** 3, np.ones((24, 24)))[:h, :w, None]
px[coat | flap, :3] = (np.array([0.92, 0.88, 0.82]) - np.array([0.1, 0.3, 0.55]) * stains)[coat | flap]
seam = np.nonzero(flap)[1].min() - 9  # drawn a little beside the model's own edge
rows = np.nonzero(flap)[0]
px[rows.min() : rows.max(), seam : seam + 3, :3] = 0.25
image.pixels.foreach_set(px.ravel())
image.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { front_url: front, model_url: model.path },
      out: at("seamed-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);
    const shown = await seen(glb.path, "seamed-after");

    await execute(
      "seams-compared",
      `
import bpy
import numpy as np
def wander(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)[..., :3].mean(-1)
    band = px[int(h * .2) : int(h * .65), int(w * .4) : int(w * .5)]
    return band.argmin(1).std(), band.min(1).max()
old, new = wander(${JSON.stringify(front)}), wander(${JSON.stringify(shown)})
assert old[0] < 0.1 and new[0] < 0.5 and new[1] < 0.6, ("the seam bends or fades", old, new)
`,
    );
  });

  test("a stud drawn a little to the side stays as dark as the cloth of its colour", async () => {
    await execute(
      "studs",
      `
from parts import *
clear()
BLACK, WHITE, SKIN = paint("black", "#18161a"), paint("white", "#f3f1ee"), paint("skin", "#c07850")
box("coat", (-.3, .3), (-.2, .2), (0, 1.4), BLACK)
box("shield@Head", (-.15, .15), (-.15, .15), (1.4, 1.8), SKIN)
for side in (-.07, .07):
    box("buckle@Head", (side - .035, side + .035), (-.17, -.1), (1.57, 1.63), WHITE)
    box("stud@Head", (side - .012, side + .012), (-.18, -.165), (1.588, 1.612), BLACK)
bpy.ops.export_scene.gltf(filepath=${py("stud-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 1024, triangles: 500 },
      files: { model_url: at("stud-parts.glb") },
      out: at("stud-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const seen = async (url: string, name: string) => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 1024, transparent: false, view: "front" },
        files: { model_url: url },
        out: at(name),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const front = await seen(model.path, "stud-front");

    const marks = `
import bpy
import numpy as np
def picture(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    return image, np.array(image.pixels[:], np.float32).reshape(h, w, 4)
image, px = picture(${JSON.stringify(front)})
dark = px[..., :3].max(-1) < 0.2
dark[: int(np.nonzero(dark)[0].min() + np.ptp(np.nonzero(dark)[0]) * 0.93)] = False  # not the coat
assert dark.sum() > 60, dark.sum()
`;

    await execute(
      "studs-drawn",
      `${marks}
ys, xs = np.nonzero(dark)
middle = (xs.min() + xs.max()) / 2
np.save(${py("studs.npy")}, dark)
for stud in (xs < middle, xs > middle):  # a brown stone where the model has its stud
    top, left = ys[stud].min() - 4, xs[stud].min() - 4
    px[top : ys[stud].max() + 5, left : xs[stud].max() + 5, :3] = (0.42, 0.24, 0.12)
image.pixels.foreach_set(px.ravel())
image.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { front_url: front, model_url: model.path },
      out: at("stud-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);
    const shown = await seen(glb.path, "stud-after");

    await execute(
      "studs-compared",
      `
import bpy
import numpy as np
image = bpy.data.images.load(${JSON.stringify(shown)})
w, h = image.size
px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)[..., :3]
dark = np.median(px[np.load(${py("studs.npy")})], axis=0)
assert dark.max() < 0.2, ("the studs took the colour of the stone", dark)
`,
    );
  });

  test("eyes modelled beside the drawn ones don't show, and the picture's eyes do", async () => {
    await execute(
      "eyes",
      `
from parts import *
clear()
SKIN, WHITE, HAIR = paint("skin", "#c07850"), paint("white", "#f3f1ee"), paint("hair", "#4a2c18")
box("coat", (-.3, .3), (-.2, .2), (0, 1.4), paint("coat", "#3a5f8a"))
box("head@Head", (-.15, .15), (-.15, .15), (1.4, 1.8), SKIN)
for side in (-.07, .07):
    box("brow@Head", (side - .05, side + .05), (-.17, -.1), (1.68, 1.7), HAIR)
    box("eye@Head", (side - .026, side + .026), (-.17, -.1), (1.58, 1.62), WHITE)
    box("iris@Head", (side - .012, side + .012), (-.18, -.165), (1.588, 1.612), HAIR)
bpy.ops.export_scene.gltf(filepath=${py("eye-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 1024, triangles: 500 },
      files: { model_url: at("eye-parts.glb") },
      out: at("eye-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const seen = async (url: string, name: string) => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 1024, transparent: false, view: "front" },
        files: { model_url: url },
        out: at(name),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const front = await seen(model.path, "eye-front");

    const shared = `
import bpy
import numpy as np
def picture(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    return image, np.array(image.pixels[:], np.float32).reshape(h, w, 4)
`;

    await execute(
      "eyes-drawn",
      `${shared}
image, px = picture(${JSON.stringify(front)})
white = px[..., :3].min(-1) > 0.85
subject = np.abs(px[..., :3] - px[2, 2, :3]).max(-1) > 0.1
ys, xs = np.nonzero(white & subject)
middle = (xs.min() + xs.max()) / 2
eyes = [(ys[e].min(), ys[e].max() + 1, xs[e].min(), xs[e].max() + 1) for e in (xs < middle, xs > middle)]
skin = px[eyes[0][0] - 12, eyes[0][2]].copy()
for low, high, left, right in eyes:
    px[low - 2 : high + 2, left - 2 : right + 2] = skin
for low, high, left, right in eyes:  # lower and further right than the model has them
    px[low - 8 : high - 8, left + 7 : right + 7] = (0.95, 0.94, 0.93, 1)
    px[low - 4 : high - 12, left + 14 : right] = (0.1, 0.3, 0.6, 1)
low, high, left, right = eyes[0][0], eyes[0][1], eyes[0][2], eyes[1][3]
np.save(${py("eyes.npy")}, [low - 16, high + 8, left - 8, right + 16])
image.pixels.foreach_set(px.ravel())
image.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { front_url: front, model_url: model.path },
      out: at("eye-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);
    const shown = await seen(glb.path, "eye-after");

    await execute(
      "eyes-compared",
      `${shared}
low, high, left, right = np.load(${py("eyes.npy")})
drawn, shown = (picture(path)[1][..., :3] for path in (${JSON.stringify(front)}, ${JSON.stringify(shown)}))
drawn = drawn[low:high, left:right]
off = min(  # the camera is close enough to put what stands out a few pixels off
    (np.abs(drawn - shown[low + by : high + by, left:right]).max(-1) > 0.2).mean() for by in range(-4, 5)
)
assert off < 0.06, ("the face has other eyes than the picture", off)
`,
    );
  });

  test("a crown closes without a knob, and its pleats sink into it", async () => {
    await execute(
      "crown",
      `
import math
import bpy
import numpy as np
from parts import *
clear()
white = paint("white", "#ffffff")
cuts = [((0, 0, z), (r, 0, 0), (0, r, 0)) for z, r in ((0, .1), (.1, .12), (.14, .1), (.15, .06))]
def places(o):
    at = np.array([o.matrix_world @ v.co for v in o.data.vertices])
    return at, np.hypot(at[:, 0], at[:, 1])
at, out = places(loft("plain", cuts, white, ends=(0, .5)))
top = at[:, 2] > 0.1495
assert at[:, 2].max() < 0.165, ("the crown ends in a knob", at[:, 2].max())
rim = top & (out > 0.05)
assert at[rim, 2].max() < 0.1535, ("the crown turns up where it was closing", at[rim, 2].max())

at, out = places(loft("pleated", cuts, white, ends=(0, .5), wave=lambda angle, k: 1 - .06 * (math.cos(math.radians(angle * 8)) < 0)))
ring = (out > 0.05) & (out < 0.1) & (at[:, 2] > 0.14) & (at[:, 2] < 0.152)
angle = np.arctan2(at[:, 1], at[:, 0])
ridge, crease = (at[ring & side, 2].mean() for side in (np.cos(8 * angle) > 0.5, np.cos(8 * angle) < -0.5))
assert ridge - crease > 0.002, ("the pleats don't sink on the crown", ridge, crease)
`,
    );
  });

  test("creases lie where the pictures have them, and deep folds don't cross", async () => {
    await execute(
      "creased",
      `
import math
import bmesh
import numpy as np
from parts import *
clear()
white = paint("white", "#ffffff")
drawn = {"front": (-.6, -.1, .4), "left": (-.1,), "back": (.3,), "right": (.2,)}
wave = pleats(12, .25, at=drawn)
creases = [90 - math.degrees(math.asin(x)) for x in drawn["front"]]
creases += [-math.degrees(math.asin(-.1)), 270 - math.degrees(math.asin(.3)), 180 - math.degrees(math.asin(.2))]
for angle in creases:
    here, beside = wave(angle, 1), min(wave(angle - 9, 1), wave(angle + 9, 1))
    assert here < 0.85 < 0.9 < beside, ("no crease where one is drawn", angle, here, beside)
turn = np.array([wave(angle / 4, 1) for angle in range(1440)])
count = ((turn < np.roll(turn, 1)) & (turn <= np.roll(turn, -1)) & (turn < 0.9)).sum()
assert 10 <= count <= 14, ("the other folds are not shared out", count)

cuts = [((0, 0, z), (r, 0, 0), (0, r, 0)) for z, r in ((0, .1), (.04, .12), (.07, .145), (.1, .13), (.12, .09), (.125, .05))]
o = loft("crown", cuts, white, ends=(0, .5), around=240, step=.006, wave=wave)
rows = np.array([v.co for v in o.data.vertices]).reshape(-1, 240, 3)
ahead = np.diff(rows[:-7], axis=0)
back = (ahead[1:] * ahead[:-1]).sum(-1) < 0
assert back.mean() < 0.001, ("rows cross in a crease", back.mean())
`,
    );
  });

  test("a flare opens to its rim and stays flat on top, at the height asked for", async () => {
    await execute(
      "flared",
      `
import numpy as np
from parts import *
clear()
white = paint("white", "#ffffff")
neck, rim = level(1.5, -.1, .1, -.1, .1), slant((-.16, 1.66), (.16, 1.66), (-.15, 1.68), (.17, 1.64))
o = flare("hat", neck, rim, 1.75, white, around=240, wave=pleats(12, .12))
at = np.array([v.co for v in o.data.vertices])
assert abs(at[:, 2].max() - 1.75) < .002, ("its height", at[:, 2].max())
assert abs(np.ptp(at[:, 0]) - .32) < .02, ("its width", np.ptp(at[:, 0]))
half = at[np.abs(at[:, 2] - 1.58) < .01]
assert .24 < np.ptp(half[:, 0]) < .31, ("it doesn't open on the way up", np.ptp(half[:, 0]))
middle = at[(np.hypot(at[:, 0], at[:, 1]) < .09) & (at[:, 2] > 1.6)]
assert middle[:, 2].min() > 1.71, ("its top isn't flat", middle[:, 2].min())
# Given its widest height and not its shoulder, the sides still go up straight.
neck, rim = level(1.5, -.1, .1, -.1, .1), level(1.6, -.16, .16, -.16, .16)
o = flare("low", neck, rim, 1.75, white, around=240)
at = np.array([v.co for v in o.data.vertices])
wide = lambda z: np.ptp(at[np.abs(at[:, 2] - z) < .008][:, 0])
assert abs(at[:, 2].max() - 1.75) < .003, ("its height", at[:, 2].max())
assert wide(1.69) > .29, ("it closes like a mushroom", wide(1.69))
assert wide(1.6) < .3, ("it swells like a balloon", wide(1.6))
# Folds leave the band's edge whole and end past the shoulder, so the top is smooth in the middle.
neck, rim = level(1.5, -.1, .1, -.1, .1), level(1.68, -.16, .16, -.16, .16)
o = flare("gathered", neck, rim, 1.75, white, around=240, wave=pleats(12, .2))
at = np.array([v.co for v in o.data.vertices])
rings = at.reshape(-1, 240, 3)
far = np.hypot(rings[..., 0], rings[..., 1])
uneven = lambda z: (np.ptp(far, axis=1) / far.mean(1))[np.abs(rings[..., 2].mean(1) - z).argmin()]
assert uneven(1.5) < .01, ("the band's edge is torn", uneven(1.5))
assert uneven(1.64) > .1, ("it has no folds", uneven(1.64))
top = at[(np.hypot(at[:, 0], at[:, 1]) > .03) & (np.hypot(at[:, 0], at[:, 1]) < .06) & (at[:, 2] > 1.7)]
assert np.ptp(top[:, 2]) < .006, ("folds meet in the middle", np.ptp(top[:, 2]))
# A mirrored limb swaps left and right.
assert np.allclose(slant((.1, 1), (-.1, 1.2), (-.1, 1), (.1, 1)), slant((-.1, 1.2), (.1, 1), (-.1, 1), (.1, 1)))
assert np.allclose(level(1, .2, .1, -.1, .1), level(1, .1, .2, -.1, .1))
`,
    );
  });

  test("a button has a raised rim, and locks cover the back of a head", async () => {
    await execute(
      "buttoned",
      `
import numpy as np
from parts import *
clear()
black, brown = paint("black", "#111111"), paint("brown", "#553322")
chest = loft("chest", [level(z, -.2, .2, -.15, .15) for z in (.9, 1.1, 1.3)], black)
o = button("button", (.05, 1.1), .014, chest, black)
at = np.array([v.co for v in o.data.vertices])
assert abs(np.ptp(at[:, 2]) - .028) < .002, ("its size", np.ptp(at[:, 2]))
middle, out = at[-1], np.array((.05 / .2**2, -np.sqrt(1 - .25**2) / .15, 0))
out /= np.linalg.norm(out)
assert ((at - middle) @ out).max() > .002, "no rim stands out around its middle"
try:
    button("lost", (.5, 1.1), .014, chest, black)
except ValueError:
    pass
else:
    raise AssertionError("a button beside the coat")
root, edge = level(1.6, -.08, .08, -.1, .1), level(1.45, -.1, .1, -.12, .12)
hair = locks("lock", root, edge, 14, brown)
at = np.concatenate([[v.co for v in o.data.vertices] for o in hair])
assert len(hair) == 15 and at[:, 1].min() > -.06, ("hair on the face", at[:, 1].min())
assert 1.42 < at[:, 2].min() < 1.47, ("where it ends", at[:, 2].min())
angle = np.degrees(np.arctan2(at[:, 1], at[:, 0]))
for z in (1.5, 1.55):
    row = np.sort(angle[(np.abs(at[:, 2] - z) < .01) & (angle > 15) & (angle < 165)])
    assert np.diff(row).max() < 6, ("the head shows between the locks", z, np.diff(row).max())
# Smooth down to its tips, and its front edges lie on the head.
sheet = np.array([v.co for v in hair[0].data.vertices])
band = sheet[np.abs(sheet[:, 2] - 1.53) < .008]
turn, far = np.degrees(np.arctan2(band[:, 1], band[:, 0])), np.hypot(band[:, 0], band[:, 1])
outer = lambda low, high: far[(turn > low) & (turn < high)].max()
assert outer(5, 14) < outer(30, 50) - .015, ("its edge stands off the head", outer(5, 14), outer(30, 50))
assert len(locks("plain", root, edge, 14, brown, curl=0)) == 1
`,
    );
  });

  test("a collar's ends stand in front of the throat, and a rolled sleeve has bands", async () => {
    await execute(
      "collared",
      `
import contextlib
import io
import numpy as np
from parts import *
clear()
white = paint("white", "#ffffff")
neck = loft("neck", [level(z, -.06, .06, -.06, .06) for z in (1.1, 1.2, 1.3)], white)
low, high = slant((-.1, 1.19), (.1, 1.19), (-.09, 1.16), (.09, 1.22)), slant((-.09, 1.245), (.09, 1.245), (-.08, 1.21), (.08, 1.28))
said = io.StringIO()
with contextlib.redirect_stdout(said):
    o = collar("collar", low, high, ((-.03, .03), (-.04, .04)), white, over=neck)
at = np.array([v.co for v in o.data.vertices])
assert not said.getvalue(), said.getvalue()
front = at[at[:, 1] < -.05]
assert abs(np.abs(front[:, 0]).min() - .03) < .004, ("how wide it opens", np.abs(front[:, 0]).min())
assert abs(at[:, 2].max() - 1.28) < .004 and at[:, 1].max() > .085, "it doesn't go round the back"
thick = loft("thick", [level(z, -.06, .06, -.11, .06) for z in (1.1, 1.2, 1.3)], white)
with contextlib.redirect_stdout(said):
    collar("buried", low, high, ((-.03, .03), (-.04, .04)), white, over=thick)
assert "sticks out 1 cm" in said.getvalue(), ("a buried end", said.getvalue())
cuts = [level(z, -.1, .1, -.1, .1) for z in (0, .15, .3)]
o = loft("sleeve", cuts, white, ends=(0, 0), around=72, step=.004, wave=rolls((.3, .6), .1))
at = np.array([v.co for v in o.data.vertices])
wide = lambda z: np.hypot(at[:, 0], at[:, 1])[np.abs(at[:, 2] - z) < .004].mean()
for crease in (.09, .18):
    assert wide(crease) < .093, ("no crease", crease, wide(crease))
for band in (.02, .135, .26):
    assert wide(band) > .098, ("no band", band, wide(band))
`,
    );
  });

  test("a hat keeps its shape in a fit, and a short one doesn't pull the face down", async () => {
    await Promise.all([
      execute("hat-drawn", hatted(1.9, 0.8, "hat-drawn")),
      execute("hat-short", hatted(1.86, 1, "hat-short")),
    ]);

    const seen = async (url: string, name: string) => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 1024, transparent: false, view: "front" },
        files: { model_url: url },
        out: at(name),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const [front, light] = await Promise.all([
      seen(at("hat-drawn.glb"), "hat-front"),
      runRecipe("decimate", {
        params: { size: 1024, triangles: 500 },
        files: { model_url: at("hat-short.glb") },
        out: at("hat-light"),
      }),
    ]);

    const shared = `
import bpy
import numpy as np
def picture(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
    column = px[:, w // 2 - 20 : w // 2 + 20, :3].mean(1)
    skin = np.nonzero((column[:, 0] - column[:, 2] > 0.15))[0]
    return image, px, skin.min(), skin.max() + 1
`;

    await execute(
      "mouth-drawn",
      `${shared}
image, px, low, high = picture(${JSON.stringify(front)})
at, w = low + round(.4 * (high - low)), px.shape[1]
px[at - 3 : at + 3, w // 2 - 30 : w // 2 + 30] = (.1, .05, .2, 1)
image.pixels.foreach_set(px.ravel())
image.save()
`,
    );

    const [model] = light.outputs;
    assert.ok(model);

    const [bent, painted] = await Promise.all([
      runRecipe("measure", {
        params: { height_meters: 1.9, fit: true },
        files: { front_url: front, model_url: at("hat-short.glb") },
        out: at("hat-bent"),
      }),
      runRecipe("project-texture", {
        params: { by_part: true },
        files: { front_url: front, model_url: model.path },
        out: at("hat-painted"),
      }),
    ]);

    const [fitted, glb] = [bent, painted].map(({ outputs }) =>
      outputs.find((item) => item.name === "model.glb"),
    );

    assert.ok(fitted && glb);
    const shown = await seen(glb.path, "hat-after");

    await execute(
      "hat-compared",
      `${shared}
_, px, low, high = picture(${JSON.stringify(shown)})
w = px.shape[1]
face = px[low + 4 : high - 4, w // 2 - 20 : w // 2 + 20, :3].mean((1, 2))
mouth = (np.argmin(face) + 4) / (high - low)
assert abs(mouth - .4) < .03, ("the face slipped", mouth)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=${JSON.stringify(fitted.path)})
[hat] = [o for o in bpy.context.scene.objects if o.name.startswith("hat@")]
at = np.array([hat.matrix_world @ v.co for v in hat.data.vertices])
middle = (at[:, 2].min() + at[:, 2].max()) / 2
top, foot = (np.ptp(at[side, 0]) for side in (at[:, 2] > middle, at[:, 2] < middle))
assert abs(top / foot - 1) < .01, ("the hat was bent to the outline", top, foot)
`,
    );
  });

  test("an ear is one closed skin of the size asked for", async () => {
    await execute(
      "ears",
      `
import bmesh
import numpy as np
from parts import *
clear()
skin = paint("skin", "#d9a07a")
for side, point in ((1, 0), (-1, .35)):
    o = ear("ear", (side * .1, 0, 1.5), .08, skin, point=point)
    at = np.array([v.co for v in o.data.vertices])
    low, high = at.min(0), at.max(0)
    assert abs(high[2] - low[2] - .08 * (1 + point)) < 0.008, ("its height", low, high)
    assert abs(at[:, 1].min()) < 0.012 < at[:, 1].max(), ("its front edge isn't at the head", low, high)
    assert (at[:, 0] * side).max() > .11, ("it doesn't stand off the head", low, high)
    form = bmesh.new()
    form.from_mesh(o.data)
    assert all(edge.is_manifold for edge in form.edges) and form.calc_volume() > 0, "it isn't closed"
    form.free()
`,
    );
  });

  test("a large front picture gives a thin brow its single hairs", async () => {
    await execute(
      "haired",
      `
from parts import *
clear()
COAT, HAIR, SKIN = paint("coat", "#4060a0"), paint("hair", "#402818"), paint("skin", "#c07850")
box("coat", (-.3, .3), (-.2, .2), (0, 1.4), COAT)
box("head@Head", (-.15, .15), (-.15, .15), (1.4, 1.8), SKIN)
box("hair@Head", (-.17, .17), (-.1, .17), (1.72, 1.85), HAIR)
box("brow@Head", (-.1, .1), (-.17, -.1), (1.65, 1.664), HAIR)
bpy.ops.export_scene.gltf(filepath=${py("haired-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 2048, triangles: 500 },
      files: { model_url: at("haired-parts.glb") },
      out: at("haired-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const seen = async (url: string, name: string) => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 2048, transparent: false, view: "front" },
        files: { model_url: url },
        out: at(name),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const front = await seen(model.path, "haired-front");

    const hairs = `
import bpy
import numpy as np
def picture(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    return image, np.array(image.pixels[:], np.float32).reshape(h, w, 4)
image, px = picture(${JSON.stringify(front)})
`;

    await execute(
      "hairs-drawn",
      `${hairs}
hair = np.abs(px[..., :3] - np.array([0x40, 0x28, 0x18]) / 255).max(-1) < 0.03
hair[int(np.nonzero(hair)[0].min()) + 30 :] = False  # the brow alone
assert 1500 < hair.sum() < 6000, hair.sum()
np.save(${py("hairs.npy")}, hair)
drawn = hair.copy()
for _ in range(6):  # a little thicker than it was built, so it runs over the skin
    drawn[:-1] |= drawn[1:]
    drawn[1:] |= drawn[:-1]
px[drawn, :3] = np.array([0x40, 0x28, 0x18]) / 255
pale = drawn & (np.indices(hair.shape)[1] % 4 < 2)
px[pale, :3] = (0.4, 0.26, 0.17)
image.pixels.foreach_set(px.ravel())
image.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { front_url: front, model_url: model.path },
      out: at("haired-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);
    const shown = await seen(glb.path, "haired-after");

    await execute(
      "hairs-compared",
      `${hairs}
hair = np.load(${py("hairs.npy")})
rows, cols = np.nonzero(hair)
middle = slice(rows.min() + 4, rows.max() - 3), slice(cols.min() + 8, cols.max() - 7)
after = picture(${JSON.stringify(shown)})[1]
drawn, kept = (np.diff(p[middle][..., 0], axis=1).std() for p in (px, after))
assert kept > 0.35 * drawn, ("the single hairs are blurred away", drawn, kept)
`,
    );
  });

  test("the end of a curl leaves no mark on a cheek, nor a nostril on a moustache", async () => {
    await execute(
      "curled",
      `
from parts import *
clear()
COAT, HAIR, SKIN = paint("coat", "#4060a0"), paint("hair", "#4a2f22"), paint("skin", "#dc9a76")
box("coat", (-.3, .3), (-.2, .2), (0, 1.4), COAT)
box("head@Head", (-.15, .15), (-.15, .15), (1.4, 1.8), SKIN)
box("moustache@Head", (-.07, .07), (-.17, -.1), (1.52, 1.56), HAIR)
bpy.ops.export_scene.gltf(filepath=${py("curled-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 1024, triangles: 500 },
      files: { model_url: at("curled-parts.glb") },
      out: at("curled-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const seen = async (url: string, name: string) => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 2048, transparent: false, view: "front" },
        files: { model_url: url },
        out: at(name),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const front = await seen(model.path, "curled-front");

    const faces = `
import bpy
import numpy as np
def picture(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    return image, np.array(image.pixels[:], np.float32).reshape(h, w, 4)
image, px = picture(${JSON.stringify(front)})
`;

    await execute(
      "curled-drawn",
      `${faces}
hair, skin = (np.array(c) / 255 for c in ((0x4A, 0x2F, 0x22), (0xDC, 0x9A, 0x76)))
ys, xs = np.nonzero(np.abs(px[..., :3] - hair).max(-1) < 0.03)
low, high, left, right = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
np.save(${py("curled.npy")}, [low, high, left, right])
px[high : high + 8, left + 2 : left + 22, :3] = hair  # a curl that the model has lower
fine = 0.65 * hair + 0.35 * skin
px[high + 3 : high + 5, left + 22 : left + 36, :3] = fine  # its end
px[low - 70 : low - 50, left:right, :3] = fine  # so dark a beard is the skin's own
middle = (left + right) // 2
px[high - 14 : high, middle - 20 : middle + 20, :3] = (0.5, 0.2, 0.13)  # the lip under a nose
px[high - 6 : high, middle - 16 : middle + 16, :3] = (0.12, 0.02, 0.01)  # and a nostril
image.pixels.foreach_set(px.ravel())
image.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { front_url: front, model_url: model.path },
      out: at("curled-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);
    const shown = await seen(glb.path, "curled-after");

    await execute(
      "curled-compared",
      `${faces}
low, high, left, right = np.load(${py("curled.npy")})
after = picture(${JSON.stringify(shown)})[1][..., :3]
light = after[high + 1 : high + 24, left:right].sum(-1)
dark = int((light < 0.8 * np.median(light)).sum())
assert dark < 8, ("the curl's end is on the cheek", dark)
hair = after[low + 4 : high - 4, left + 4 : right - 4]
odd = np.abs(hair - np.median(hair, axis=(0, 1))).max(-1) > 0.1
assert odd.mean() < 0.02, ("the nostril is on the moustache", float(odd.mean()))
`,
    );
  });

  test("skin drawn between dark locks stays off them, and a button keeps its shine", async () => {
    await execute(
      "locked",
      `
from parts import *
clear()
COAT, HAIR, SKIN = paint("coat", "#4060a0"), paint("hair", "#4a2f22"), paint("skin", "#dc9a76")
BLACK = paint("black", "#1c1a1c")
box("coat", (-.3, .3), (-.2, .2), (0, 1.4), COAT)
box("button@Spine", (-.02, .02), (-.215, -.19), (1.08, 1.12), BLACK)
box("head@Head", (-.15, .15), (-.15, .15), (1.4, 1.8), SKIN)
box("hair@Head", (.14, .17), (-.03, .03), (1.55, 1.75), HAIR)
bpy.ops.export_scene.gltf(filepath=${py("locked-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 1024, triangles: 500 },
      files: { model_url: at("locked-parts.glb") },
      out: at("locked-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const seen = async (url: string, name: string, view: "front" | "left") => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 1024, transparent: false, view },
        files: { model_url: url },
        out: at(name),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const [front, left] = await Promise.all([
      seen(model.path, "locked-front", "front"),
      seen(model.path, "locked-left", "left"),
    ]);

    const views = `
import bpy
import numpy as np
def picture(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    return image, np.array(image.pixels[:], np.float32).reshape(h, w, 4)
def box(px, colour):
    ys, xs = np.nonzero(np.abs(px[..., :3] - np.array(colour) / 255).max(-1) < 0.03)
    return ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
hair, black = (0x4A, 0x2F, 0x22), (0x1C, 0x1A, 0x1C)
side, side_px = picture(${JSON.stringify(left)})
face, face_px = picture(${JSON.stringify(front)})
`;

    await execute(
      "locked-drawn",
      `${views}
low, high, left, right = spot = box(side_px, hair)
np.save(${py("locked-hair.npy")}, spot)
skin = np.array((0xDC, 0x9A, 0x76)) / 255
for x in range(left + 4, right - 6, 9):  # past every lock
    side_px[low + 6 : high - 15, x : x + 4, :3] = skin
side.pixels.foreach_set(side_px.ravel())
side.save()
low, high, left, right = spot = box(face_px, black)
np.save(${py("locked-button.npy")}, spot)
face_px[(low + high) // 2 : high - 4, left + 4 : right - 4, :3] = 0.42  # its shine
face.pixels.foreach_set(face_px.ravel())
face.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { front_url: front, left_url: left, model_url: model.path },
      out: at("locked-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);

    const [frontAfter, leftAfter] = await Promise.all([
      seen(glb.path, "locked-front-after", "front"),
      seen(glb.path, "locked-left-after", "left"),
    ]);

    await execute(
      "locked-compared",
      `${views}
low, high, left, right = np.load(${py("locked-hair.npy")})
after = picture(${JSON.stringify(leftAfter)})[1][low + 3 : high - 3, left + 2 : right - 2, :3]
bare = float((after.sum(-1) > 1.2).mean())
low, high, left, right = np.load(${py("locked-button.npy")})
after = picture(${JSON.stringify(frontAfter)})[1][low + 4 : high - 4, left + 6 : right - 6, :3]
half = len(after) // 2
shine = float(np.median(after[half + 2 :]) - np.median(after[: half - 2]))
assert bare < 0.01, ("skin is left on the hair", bare)
assert shine > 0.17, ("the button is a flat disc", shine)
`,
    );
  });

  test("a stain only a side picture has stays off what the front sees well, not off the side", async () => {
    await execute(
      "stained",
      `
from parts import *
clear()
CLOTH, SKIN = paint("cloth", "#5a5f78"), paint("skin", "#dc9a76")
bpy.ops.mesh.primitive_cylinder_add(vertices=400, radius=.4, depth=1.2, location=(0, 0, .6))
skirt = bpy.context.object
skirt.name = "skirt"
skirt.data.materials.append(CLOTH)
bpy.ops.object.shade_smooth_by_angle()
box("head@Head", (-.15, .15), (-.15, .15), (1.2, 1.6), SKIN)
bpy.ops.export_scene.gltf(filepath=${py("stained-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 1024, triangles: 500 },
      files: { model_url: at("stained-parts.glb") },
      out: at("stained-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const seen = async (url: string, name: string, view: "front" | "left") => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 512, transparent: false, view },
        files: { model_url: url },
        out: at(name),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const [front, left] = await Promise.all([
      seen(model.path, "stained-front", "front"),
      seen(model.path, "stained-left", "left"),
    ]);

    const views = `
import bpy
import numpy as np
image = bpy.data.images.load(PATH)
w, h = image.size
px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
ys, xs = np.nonzero(np.abs(px[..., :3] - px[:1, :1, :3]).max(-1) > 0.05)
up, middle, half = int(ys.min() + 0.4 * np.ptp(ys)), (xs.min() + xs.max()) / 2, np.ptp(xs) / 2
def at(aside):  # the front is on the left of a picture of the left side
    x = int(middle + aside * half)
    return px[up - 12 : up + 12, x - 8 : x + 8, :3]
`;

    await execute(
      "stained-drawn",
      `PATH = ${JSON.stringify(left)}
${views}
at(-0.6)[:] = at(0.3)[:] = (0.95, 0.9, 0.8)
image.pixels.foreach_set(px.ravel())
image.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { front_url: front, left_url: left, model_url: model.path },
      out: at("stained-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);

    const repainted = await seen(glb.path, "stained-left-after", "left");

    await execute(
      "stained-compared",
      `PATH = ${JSON.stringify(repainted)}
${views}
doubled, own, plain = (float(at(x).mean()) for x in (-0.6, 0.3, 0))
assert doubled < plain + 0.05, ("the front shows a stain it was drawn without", doubled, plain)
assert own > plain + 0.2, ("the side lost its stain", own, plain)
`,
    );
  });

  test("cloth behind an arm gets the weave around it, and none of the arm's edge", async () => {
    await execute(
      "sheltered",
      `
from parts import *
clear()
CLOTH, SKIN = paint("cloth", "#5a5f78"), paint("skin", "#dc9a76")
bpy.ops.mesh.primitive_cylinder_add(vertices=400, radius=.4, depth=1.2, location=(0, 0, .6))
skirt = bpy.context.object
skirt.name = "skirt"
skirt.data.materials.append(CLOTH)
bpy.ops.object.shade_smooth_by_angle()
box("arm@LeftArm", (.5, .56), (-.1, .1), (.4, 1.3), SKIN)
box("head@Head", (-.15, .15), (-.15, .15), (1.2, 1.6), SKIN)
bpy.ops.export_scene.gltf(filepath=${py("sheltered-parts.glb")}, export_format="GLB")
`,
    );

    const light = await runRecipe("decimate", {
      params: { size: 1024, triangles: 500 },
      files: { model_url: at("sheltered-parts.glb") },
      out: at("sheltered-light"),
    });

    const [model] = light.outputs;
    assert.ok(model);

    const seen = async (view: "front" | "left") => {
      const shot = await runRecipe("render", {
        params: { engine: "paint", size: 1024, transparent: false, view },
        files: { model_url: model.path },
        out: at(`sheltered-${view}`),
      });

      const [picture] = shot.outputs;
      assert.ok(picture);

      return picture.path;
    };

    const [front, left] = await Promise.all([seen("front"), seen("left")]);

    await execute(
      "sheltered-drawn",
      `
import bpy
import numpy as np
for path in (${JSON.stringify(front)}, ${JSON.stringify(left)}):
    image = bpy.data.images.load(path)
    w, h = image.size
    px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
    skin = px[..., 0] - px[..., 2] > 0.2
    cloth = (px[..., 2] - px[..., 0] > 0.05) & (np.abs(px[..., :3] - px[:1, :1, :3]).max(-1) > 0.05)
    coarse = np.random.default_rng(1).uniform(-0.12, 0.12, (h // 4 + 1, w // 4 + 1))
    px[..., :3] += (np.repeat(np.repeat(coarse, 4, 0), 4, 1)[:h, :w] * cloth)[..., None]
    for _ in range(5):
        for side in (-1, 1):
            grow = np.roll(skin, side, 1) & cloth
            px[grow] = np.roll(px, side, 1)[grow]
            skin |= grow
    image.pixels.foreach_set(np.clip(px, 0, 1).ravel())
    image.save()
`,
    );

    const painted = await runRecipe("project-texture", {
      params: { by_part: true },
      files: { front_url: front, left_url: left, model_url: model.path },
      out: at("sheltered-painted"),
    });

    const glb = painted.outputs.find((item) => item.name === "model.glb");
    assert.ok(glb);

    await execute(
      "sheltered-compared",
      `
import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import barycentric_transform
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=${JSON.stringify(glb.path)})
mesh = max((o for o in bpy.data.objects if o.type == "MESH"), key=lambda o: len(o.data.polygons))
image = next(n.image for n in mesh.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE")
w, h = image.size
px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)[..., :3]
uv = mesh.data.uv_layers.active.data
into = mesh.matrix_world.inverted()

def patch(ys):
    """The paint on the left side of the skirt, as if nothing were in front of it."""
    out = np.zeros((60, len(ys), 3))
    for i, z in enumerate(np.linspace(0.55, 0.95, 60)):
        for j, y in enumerate(ys):
            hit, at, _, face = mesh.closest_point_on_mesh(into @ Vector(((0.16 - y * y) ** 0.5, y, z)))
            loops = mesh.data.polygons[face].loop_indices[:3]
            corners = [mesh.data.vertices[mesh.data.loops[k].vertex_index].co for k in loops]
            flat = [Vector((*uv[k].uv, 0)) for k in loops]
            u, v, _ = barycentric_transform(at, *corners, *flat)
            out[i, j] = px[min(int(v * h), h - 1), min(int(u * w), w - 1)]
    return out

def weave(colours):
    light = colours.mean(-1)
    return float(np.median(np.abs(light[1:] - light[:-1])))

hidden, shown = patch(np.linspace(-0.13, 0.13, 60)), patch(np.linspace(0.17, 0.27, 30))
assert weave(hidden) > 0.25 * weave(shown) > 0, ("smooth behind the arm", weave(hidden), weave(shown))
tint = float((hidden[..., 0] - hidden[..., 2]).max())
assert tint < 0.05, ("the arm's colour is on the cloth", tint)
`,
    );
  });

  test("a fault edited out of the model's own picture is painted over, and nothing else", async () => {
    const { outputs } = await runRecipe("render", {
      params: { engine: "paint", size: 256, transparent: false, view: "front" },
      files: { model_url: at("bordered.glb") },
      out: at("paint"),
    });

    const [picture] = outputs;
    assert.ok(picture);

    await execute(
      "edited",
      `
import bpy
import numpy as np
image = bpy.data.images.load(${JSON.stringify(picture.path)})
w, h = image.size
px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
blue = (px[..., 2] > 0.9) & (px[..., 0] < 0.1)
assert 0.3 < blue.mean() < 0.5, blue.mean()
px[blue] = (0.04, 0.04, 0.96, 1)
px[h // 2 - 20:h // 2 + 20, w // 2 - 20:w // 2 + 20] = (1, 0, 0, 1)
image.pixels.foreach_set(px.ravel())
image.filepath_raw = ${py("edited.png")}
image.file_format = "PNG"
image.save()
`,
    );

    const fixed = await runRecipe("project-texture", {
      params: { only_changes: true },
      files: { front_url: at("edited.png"), model_url: at("bordered.glb") },
      out: at("fixed"),
    });

    const [glb] = fixed.outputs;
    assert.ok(glb);

    await execute(
      "fixed",
      `
import bpy
import numpy as np
def texture(path):
    bpy.ops.import_scene.gltf(filepath=path)
    nodes = bpy.context.object.active_material.node_tree.nodes
    image = next(n.image for n in nodes if n.type == "TEX_IMAGE")
    return np.array(image.pixels[:], np.float32).reshape(-1, 4)

before, after = texture(${py("bordered.glb")}), texture(${JSON.stringify(glb.path)})
red, border = after[:, 0] > 0.7, before[:, 1] > 0.5
changed = np.abs(after - before).max(1) > 0.01
assert red.sum() > 50, red.sum()
assert changed.sum() < 3 * red.sum(), changed.sum()
assert border.sum() > 1000 and not changed[border].any(), changed[border].sum()
`,
    );
  });
});
