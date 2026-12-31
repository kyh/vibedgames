import os
import re

import bpy
from mathutils import Matrix, Quaternion

from prelude import (
    IN,
    OUT,
    P,
    armatures,
    bounds,
    export_glb,
    fail,
    import_model,
    reset,
    write_result,
)

SIDES = [
    (re.compile(r"(^|[^a-z])(left|l)([^a-z]|$)"), "l"),
    (re.compile(r"(^|[^a-z])(right|r)([^a-z]|$)"), "r"),
]
PARTS = [
    ("thumb", "thumb"),
    ("index", "index"),
    ("middle", "middle"),
    ("ring", "ring"),
    ("pinky", "pinky"),
    ("little", "pinky"),
    ("upleg", "thigh"),
    ("upperleg", "thigh"),
    ("thigh", "thigh"),
    ("lowerleg", "shin"),
    ("calf", "shin"),
    ("shin", "shin"),
    ("knee", "shin"),
    ("leg", "shin"),
    ("toe", "toe"),
    ("ball", "toe"),
    ("foot", "foot"),
    ("ankle", "foot"),
    ("clavicle", "clavicle"),
    ("collar", "clavicle"),
    ("shoulder", "clavicle"),
    ("forearm", "forearm"),
    ("lowerarm", "forearm"),
    ("elbow", "forearm"),
    ("upperarm", "upperarm"),
    ("arm", "upperarm"),
    ("hand", "hand"),
    ("wrist", "hand"),
    ("head", "head"),
    ("neck", "neck"),
    ("hips", "hips"),
    ("pelvis", "hips"),
    ("hip", "thigh"),
    ("chest", "spine"),
    ("spine", "spine"),
    ("torso", "spine"),
]
LIMBS = [("upperarm", "forearm"), ("forearm", "hand"), ("thigh", "shin"), ("shin", "foot")]
PREFIXES = re.compile(
    r"^(mixamorig\d*[:_]|armature[|_]|def[-_]|bip\d*[ _]|j_bip_[a-z]_|cc_base_|b_)"
)


def plain(name):
    n = name.lower()
    n = n.split("|")[-1]
    n = PREFIXES.sub("", n)
    return n


def canon(name, collar=False):
    n = plain(name)
    side = ""
    spaced = re.sub(r"([a-z])([A-Z])", r"\1 \2", name).lower()
    for pattern, s in SIDES:
        if pattern.search(spaced.replace(".", " ").replace("_", " ")):
            side = s
    if n.startswith("left"):
        side = "l"
    elif n.startswith("right"):
        side = "r"
    squashed = re.sub(r"[^a-z]", "", n.replace("left", "").replace("right", ""))
    for key, part in PARTS:
        if key in squashed:
            if key == "shoulder" and collar:
                part = "upperarm"
            digits = re.findall(r"\d+", n)
            index = (
                digits[-1]
                if digits and part in ("thumb", "index", "middle", "ring", "pinky")
                else ""
            )
            return side + ":" + part + index
    return None


def has_collar(arm):
    return any("collar" in plain(b.name) for b in arm.data.bones)


def chain(arm, part):
    found = []
    collar = has_collar(arm)
    for bone in arm.data.bones:
        if canon(bone.name, collar) == ":" + part:
            found.append(bone)
    found.sort(key=lambda b: len(b.parent_recursive))
    return found


def build_map(src, dst):
    mapping = {}
    src_plain = {plain(b.name): b.name for b in src.data.bones}
    for bone in dst.data.bones:
        match = src_plain.get(plain(bone.name))
        if match:
            mapping[bone.name] = match
    if len(mapping) >= max(8, len(dst.data.bones) // 2):
        return mapping
    mapping = {}
    src_canon = {}
    s_collar, d_collar = has_collar(src), has_collar(dst)
    for bone in src.data.bones:
        key = canon(bone.name, s_collar)
        if key and key not in src_canon and not key.endswith(":spine"):
            src_canon[key] = bone.name
    for bone in dst.data.bones:
        key = canon(bone.name, d_collar)
        if key and key in src_canon and not key.endswith(":spine"):
            mapping[bone.name] = src_canon[key]
    s_spine, d_spine = chain(src, "spine"), chain(dst, "spine")
    if s_spine and d_spine:
        for i, bone in enumerate(d_spine):
            j = round(i * (len(s_spine) - 1) / max(1, len(d_spine) - 1))
            mapping[bone.name] = s_spine[j].name
    return mapping


reset()
dst_objects, dst_actions = import_model(IN["model_url"])
dst = next(iter(armatures(dst_objects)), None)
if dst is None:
    fail("model_url has no armature; rig it first (blender rig)")
for o in dst_objects:
    ad = o.animation_data
    if ad and ad.action:
        active = ad.action
        stashed = any(s.action == active for t in ad.nla_tracks for s in t.strips)
        if P.get("keep_animations", True) and not stashed:
            active.use_fake_user = True
            track = ad.nla_tracks.new()
            track.name = active.name
            track.strips.new(active.name, int(active.frame_range[0]), active)
        ad.action = None
if not P.get("keep_animations", True):
    for a in dst_actions:
        bpy.data.actions.remove(a)
    if dst.animation_data:
        for t in list(dst.animation_data.nla_tracks):
            dst.animation_data.nla_tracks.remove(t)

scene = bpy.context.scene


def world_rot(arm, bone):
    return (arm.matrix_world @ bone.matrix).to_quaternion()


def add_animation(clip_path, label, wanted):
    src_objects, src_actions = import_model(clip_path)
    src = next(iter(armatures(src_objects)), None)
    if src is None:
        fail(f"{label} has no armature")
    action = (src.animation_data.action if src.animation_data else None) or (
        src_actions[0] if src_actions else None
    )
    if action is None:
        fail(f"{label} holds no animation")
    if not src.animation_data:
        src.animation_data_create()
    src.animation_data.action = None
    if dst.animation_data:
        dst.animation_data.action = None
        for t in dst.animation_data.nla_tracks:
            t.mute = True

    mapping = build_map(src, dst)
    if len(mapping) < 6:
        fail(f"only {len(mapping)} bones of the model match the skeleton in {label}")

    start, end = (int(round(v)) for v in action.frame_range)

    for pb in src.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    for pb in dst.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()

    # T-poses and A-poses rest apart: turn each limb to where the other rig points it.
    collar = has_collar(dst)
    parts = {canon(n, collar): n for n in reversed(mapping)}
    aligned = {}
    for side in "lr":
        for part, tip in LIMBS:
            a, b = parts.get(f"{side}:{part}"), parts.get(f"{side}:{tip}")
            if not a or not b:
                continue
            ours = dst.matrix_world.to_3x3() @ (dst.pose.bones[b].head - dst.pose.bones[a].head)
            theirs = src.matrix_world.to_3x3() @ (
                src.pose.bones[mapping[b]].head - src.pose.bones[mapping[a]].head
            )
            if ours.length > 1e-6 and theirs.length > 1e-6:
                aligned[a] = ours.rotation_difference(theirs)
                if tip == "hand":
                    aligned[b] = aligned[a]

    offsets = {}
    for d_name, s_name in mapping.items():
        d_rest = world_rot(dst, dst.pose.bones[d_name])
        s_rest = world_rot(src, src.pose.bones[s_name])
        offsets[d_name] = s_rest.inverted() @ aligned.get(d_name, Quaternion()) @ d_rest

    hips = next((n for n in mapping if canon(n, has_collar(dst)) == ":hips"), None)
    if hips is None:
        roots = [b.name for b in dst.data.bones if b.parent is None and b.name in mapping]
        hips = roots[0] if roots else None
    src_hips = mapping.get(hips) if hips else None
    scale = 1.0
    d_rest_loc = s_rest_loc = None
    if hips and src_hips:
        d_h = (dst.matrix_world @ dst.pose.bones[hips].head).z - bounds(dst_objects)[0].z
        s_h = (src.matrix_world @ src.pose.bones[src_hips].head).z - bounds(src_objects)[0].z
        if s_h > 1e-4 and d_h > 1e-4:
            scale = d_h / s_h
        d_rest_loc = dst.matrix_world @ dst.pose.bones[hips].head
        s_rest_loc = src.matrix_world @ src.pose.bones[src_hips].head

    src.animation_data.action = action

    new_action = bpy.data.actions.new(wanted or action.name.split("|")[-1])
    dst.animation_data_create()
    dst.animation_data.action = new_action
    for pb in dst.pose.bones:
        pb.rotation_mode = "QUATERNION"

    order = sorted(mapping, key=lambda n: len(dst.data.bones[n].parent_recursive))
    depths = {}
    for n in order:
        depths.setdefault(len(dst.data.bones[n].parent_recursive), []).append(n)

    for frame in range(start, end + 1):
        scene.frame_set(frame)
        for level in sorted(depths):
            for d_name in depths[level]:
                pb = dst.pose.bones[d_name]
                s_rot = world_rot(src, src.pose.bones[mapping[d_name]])
                target = s_rot @ offsets[d_name]
                current = dst.matrix_world @ pb.matrix
                loc = current.to_translation()
                if d_name == hips and src_hips:
                    s_loc = src.matrix_world @ src.pose.bones[src_hips].head
                    delta = (s_loc - s_rest_loc) * scale
                    if P.get("in_place"):
                        delta.x = 0.0
                        delta.y = 0.0
                    loc = d_rest_loc + delta
                world = Matrix.LocRotScale(loc, target, current.to_scale())
                pb.matrix = dst.matrix_world.inverted() @ world
            bpy.context.view_layer.update()
        for d_name in order:
            pb = dst.pose.bones[d_name]
            pb.keyframe_insert("rotation_quaternion", frame=frame, group=d_name)
            if d_name == hips:
                pb.keyframe_insert("location", frame=frame, group=d_name)

    for o in src_objects:
        bpy.data.objects.remove(o, do_unlink=True)
    for a in src_actions:
        if a != new_action and a.users == 0:
            bpy.data.actions.remove(a)

    track = dst.animation_data.nla_tracks.new()
    track.name = new_action.name
    track.strips.new(new_action.name, start, new_action)
    dst.animation_data.action = None
    unmapped = [b.name for b in dst.data.bones if b.name not in mapping]
    return {
        "animation": new_action.name,
        "frames": end - start + 1,
        "mapped_bones": len(mapping),
        "unmapped_bones": unmapped[:64],
    }


clips = IN["animation_urls"]
if isinstance(clips, str):
    clips = [clips]
names = P.get("names") or []
added = []
for i, clip in enumerate(clips):
    added.append(add_animation(clip, f"animation_urls[{i}]", names[i] if i < len(names) else None))

if dst.animation_data:
    for t in dst.animation_data.nla_tracks:
        t.mute = False
export_glb(os.path.join(OUT, "model.glb"), dst_objects)
write_result({"animations": added, "fps": scene.render.fps})
