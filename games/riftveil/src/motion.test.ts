import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as T from "three";
import { altitude, jumpTime } from "./arena.ts";
import { heroes } from "./heroes.ts";
import { readLibrary } from "./motion/library.ts";
import { personas } from "./motion/moves/all.ts";
import { rehearsal, ways } from "./motion/rehearsal.ts";
import type { Rehearsal } from "./motion/rehearsal.ts";
import { measure } from "./motion/rig.ts";
import { loadRoster } from "./roster.ts";
import type { Avatar } from "./roster.ts";

// WARNING: Chromium tests the real textures. Node only exercises skinning and motion.
Object.assign(globalThis, {
  createImageBitmap: () => ({ height: 1, width: 1 }),
  self: globalThis,
});

const read = (file: string) =>
  Uint8Array.from(readFileSync(new URL(`../public/${file}`, import.meta.url)));

const library = read("motion.bin");
const roster = await loadRoster(read("roster.bin").buffer, library.buffer);

const spawn = (hero: number) => {
  const make = roster[hero];
  assert.ok(make);

  return rehearsal(make(new T.Scene(), 0));
};

const isSkin: (node: T.Object3D) => node is T.SkinnedMesh = (node) => node instanceof T.SkinnedMesh;

const boneOf = ({ root }: Avatar, name: string) => {
  const bone = root.getObjectByName(`mixamorig${name}`);
  assert.ok(bone, name);

  return bone;
};

const advance = (on: Rehearsal, seconds: number, rate = 60, each?: () => void) => {
  const frames = Math.round(seconds * rate);

  for (let frame = 0; frame < frames; frame += 1) {
    on.step(seconds / frames);
    each?.();
  }
};

const palms = ({ avatar }: Rehearsal) => {
  avatar.root.updateMatrixWorld(true);

  return (["left", "right"] as const).map((side) =>
    avatar.root.worldToLocal(avatar.hand(side, new T.Vector3())),
  );
};

const apart = (a: T.Vector3[], b: T.Vector3[]) =>
  Math.max(...a.map((point, i) => point.distanceTo(b[i] ?? point)));

const skinOf = (on: Rehearsal) => {
  const fresh = on.avatar;
  fresh.root.updateMatrixWorld(true);

  const probes = measure(fresh.model).probes.map(({ joint, at }) => {
    const bone = boneOf(fresh, joint);

    return { joint, bone, at: bone.worldToLocal(bone.getWorldPosition(new T.Vector3()).add(at)) };
  });

  const point = new T.Vector3();

  return (only?: RegExp) => {
    fresh.root.updateMatrixWorld(true);

    return Math.min(
      ...probes
        .filter(({ joint }) => only?.test(joint) ?? true)
        .map(({ bone, at }) => bone.localToWorld(point.copy(at)).y),
    );
  };
};

const jointsOf = ({ avatar }: Rehearsal) => {
  const values: number[] = [];
  avatar.root.updateMatrixWorld(true);
  avatar.root.traverse(({ matrixWorld }) => {
    values.push(...matrixWorld.elements);
  });

  return values;
};

test("the library of motion is small, and refuses to load in part", async () => {
  assert.ok(library.length < 64 * 1024);
  const clips = await readLibrary(library.buffer);

  for (const { gait } of personas) {
    assert.ok(clips.has(gait.run));
  }

  await assert.rejects(async () => await readLibrary(library.slice(0, -40).buffer));
});

test("all six rigs fit the game budget, share geometry and move on their own", () => {
  assert.equal(roster.length, heroes.length);

  for (const hero of heroes.keys()) {
    const a = spawn(hero);
    const b = spawn(hero);
    const skins: T.SkinnedMesh[] = [];
    a.avatar.root.traverse((node) => {
      if (isSkin(node)) {
        skins.push(node);
      }
    });
    assert.equal(skins.length, 1);
    const [skin] = skins;
    assert.ok(skin?.geometry.index);
    assert.ok(skin.geometry.index.count / 3 < 30_000);
    const twin = b.avatar.root.getObjectByProperty("geometry", skin.geometry);
    assert.ok(twin);
    b.step(1 / 60);
    const before = jointsOf(b);
    a.run(...ways.ahead);
    advance(a, 0.5);
    assert.deepEqual(jointsOf(b), before);
  }
});

for (const [hero, { name, spells }] of heroes.entries()) {
  for (const { kind, windup } of spells.filter((_, slot) => slot !== 1)) {
    const lead = windup || 0.06;

    test(`${name}: ${kind} releases on time at any frame rate, whatever it starts from`, () => {
      const plain = spawn(hero);
      advance(plain, 1);
      const before = palms(plain);
      plain.avatar.cast(kind, windup);
      advance(plain, lead, 240);
      const pose = palms(plain);
      assert.ok(apart(pose, before) > 0.15, "the hands go somewhere");

      for (const rate of [30, 60, 144]) {
        const other = spawn(hero);
        other.run(...ways.ahead);
        advance(other, 0.6, rate);
        other.run(0, 0);
        advance(other, 0.7, rate);
        other.avatar.cast(kind, windup);
        advance(other, lead, rate);
        const gap = apart(palms(other), pose);
        assert.ok(gap < 0.105, `${gap.toFixed(3)} m off at ${rate} Hz`);
      }
    });
  }

  test(`${name}: the dodge shows within a tenth of a second`, () => {
    const on = spawn(hero);
    advance(on, 1);
    const before = palms(on);
    on.cast(spells[1]);
    advance(on, 0.1);
    assert.ok(apart(palms(on), before) > 0.2);
  });

  test(`${name}: holding fire alternates`, () => {
    const on = spawn(hero);
    const [{ kind }] = spells;
    advance(on, 0.5);
    on.avatar.cast(kind, 0);
    advance(on, 0.07);
    const first = palms(on);
    advance(on, 0.5);
    on.avatar.cast(kind, 0);
    advance(on, 0.07);
    assert.ok(apart(palms(on), first) > 0.3);
  });

  test(`${name}: a hit stop and a root hold every joint`, () => {
    const on = spawn(hero);
    on.run(...ways.left);

    const moments = [
      () => {
        on.jump();
      },
      () => {
        on.cast(spells[2]);
      },
      () => {
        on.strike({ pushX: 1, pushZ: -1, force: 1 }, true);
      },
      () => {
        on.kill({ pushX: 0, pushZ: -1, force: 1 });
      },
    ];

    for (const moment of moments) {
      moment();
      advance(on, 0.2);
      const held = jointsOf(on);

      for (let frame = 0; frame < 5; frame += 1) {
        on.avatar.draw(on.body, 0, on.time + frame, altitude(on.body));
      }

      assert.deepEqual(jointsOf(on), held);
      advance(on, 1);
    }

    const frozen = spawn(hero);
    frozen.run(...ways.ahead);
    advance(frozen, 0.6);
    frozen.run(0, 0);
    Object.assign(frozen.body, { dx: 0, dz: 0, root: 0.5 });
    frozen.step(1 / 60);
    const held = jointsOf(frozen);
    advance(frozen, 0.3);
    assert.deepEqual(jointsOf(frozen), held);
    advance(frozen, 0.5);
    assert.notDeepEqual(jointsOf(frozen), held);
  });

  test(`${name}: feet stand on the floor and do not slide`, () => {
    for (const pace of [0.3, 0.36, 0.42, 0.5, 1, 1.5]) {
      for (const [way, [x, z]] of Object.entries(ways)) {
        const on = spawn(hero);
        const skin = skinOf(on);

        const toes = ["Left", "Right"].map((side) => ({
          bone: boneOf(on.avatar, `${side}ToeBase`),
          only: new RegExp(`^${side}(?:Foot|ToeBase)$`, "u"),
          was: new T.Vector3(),
          down: false,
        }));

        const now = new T.Vector3();
        let slid = 0;
        on.run(x * pace, z * pace);
        advance(on, 0.5);

        advance(on, 1.2, 60, () => {
          const low = skin();
          assert.ok(low > -0.035, `${way} at ${pace} goes ${low.toFixed(3)} m deep`);

          for (const toe of toes) {
            const down = skin(toe.only) < 0.006;
            toe.bone.getWorldPosition(now);

            if (down && toe.down) {
              slid += Math.hypot(now.x - toe.was.x, now.z - toe.was.z);
            }

            toe.down = down;
            toe.was.copy(now);
          }
        });
        const share = slid / (1.2 * pace * Math.hypot(x, z));
        assert.ok(share < 0.2, `${way} at ${pace} slides ${share.toFixed(2)} of its way`);
      }
    }
  });

  test(`${name}: nothing pops from any motion to the next`, () => {
    const core = ["Hips", "Spine2", "Head"];
    const limbs = ["LeftHand", "RightHand", "LeftLeg", "RightLeg", "LeftToeBase", "RightToeBase"];
    const push = { pushX: 1, pushZ: -1, force: 0.6 };

    const acts = spells.filter(({ kind }) => kind !== personas[hero]?.arrival);

    const turns: [string, (on: Rehearsal) => void][] = [
      [
        "stops",
        (on) => {
          on.run(0, 0);
        },
      ],
      [
        "turns back",
        (on) => {
          on.run(...ways.back);
        },
      ],
      [
        "goes left",
        (on) => {
          on.run(...ways.left);
        },
      ],
      [
        "jumps",
        (on) => {
          on.jump();
        },
      ],
      [
        "jumps again",
        (on) => {
          on.jump();
        },
      ],
      [
        "lands",
        (on) => {
          on.run(...ways.right);
        },
      ],
      [
        "dodges",
        (on) => {
          on.dodge(-1, 0);
        },
      ],
      [
        "runs on",
        (on) => {
          on.run(...ways.ahead);
        },
      ],
      [
        "is hit",
        (on) => {
          on.strike(push);
        },
      ],
      [
        "is thrown",
        (on) => {
          on.strike(push, true);
        },
      ],
      [
        "gets up",
        (on) => {
          on.run(0, 0);
        },
      ],
      ...[[0, 0], ways.left].flatMap(([x, z]) =>
        acts.map<[string, (on: Rehearsal) => void]>((spell) => [
          x === 0 ? spell.kind : `${spell.kind} on the run`,
          (on) => {
            on.run(x, z);
            on.cast(spell);
          },
        ]),
      ),
      [
        "wins",
        (on) => {
          on.avatar.victory();
        },
      ],
      [
        "dies",
        (on) => {
          on.kill(push);
        },
      ],
    ];

    for (const rate of [60, 144]) {
      const on = spawn(hero);

      const bones = [...core, ...limbs].map((joint) => ({
        joint,
        bone: boneOf(on.avatar, joint),
        was: new T.Vector3(),
        faced: new T.Quaternion(),
        speed: 0,
        most: core.includes(joint) ? 26 : 48,
      }));

      const now = new T.Vector3();
      const where = new T.Vector3();
      const faces = new T.Quaternion();
      on.run(...ways.ahead);
      on.step(1 / rate);

      const check = (what: string, steady: boolean) => {
        on.avatar.root.updateMatrixWorld(true);
        const far = where.distanceTo(on.avatar.root.position) * rate > 60;
        where.copy(on.avatar.root.position);

        for (const part of bones) {
          part.bone.getWorldPosition(now).sub(where);
          part.bone.getWorldQuaternion(faces);
          const speed = now.distanceTo(part.was) * rate;
          const spin = faces.angleTo(part.faced) * rate;
          part.was.copy(now);
          part.faced.copy(faces);

          if (steady && !far) {
            const jolt = Math.abs(speed - part.speed);
            const told = `${what}: ${part.joint} jolts by ${jolt.toFixed(0)} m/s at ${rate} Hz`;
            assert.ok(jolt < part.most, told);
            assert.ok(
              spin < 200,
              `${what}: ${part.joint} turns at ${spin.toFixed(0)} at ${rate} Hz`,
            );
          }

          part.speed = speed;
        }
      };

      check("sets off", false);
      check("sets off", false);

      for (const [what, act] of turns) {
        act(on);
        advance(on, 0.45, rate, () => {
          check(what, true);
        });
      }
    }
  });

  test(`${name}: a heavy blow throws the body, and it is up again in time`, () => {
    for (const [pushX, pushZ] of [
      [0, -1],
      [0, 1],
      [1, 0],
    ] as const) {
      const on = spawn(hero);
      const skin = skinOf(on);
      const head = boneOf(on.avatar, "Head");
      const tall = head.getWorldPosition(new T.Vector3()).y;
      let lowest = Infinity;
      advance(on, 0.3);
      on.strike({ pushX, pushZ, force: 1 }, true);
      advance(on, 0.9, 60, () => {
        assert.ok(skin() > -0.06);
        lowest = Math.min(lowest, head.getWorldPosition(new T.Vector3()).y - altitude(on.body));
      });
      assert.ok(lowest < tall * 0.62, `its head comes down to ${lowest.toFixed(2)}`);
      advance(on, 0.15);
      assert.ok(head.getWorldPosition(new T.Vector3()).y > tall * 0.7);
    }
  });

  test(`${name}: the dead end up lying still on the floor`, () => {
    const ends: T.Vector3[][] = [];

    for (const [pushX, pushZ, force] of [
      [0, -1, 0.1],
      [0, -1, 0.45],
      [0, -1, 1],
      [0, -1, 1],
      [0, 1, 0.2],
      [0, 1, 1],
      [1, 0, 0.45],
    ] as const) {
      const on = spawn(hero);
      const skin = skinOf(on);
      on.run(...ways.ahead);
      advance(on, 0.4);
      on.kill({ pushX, pushZ, force });
      advance(on, 2.6);
      on.avatar.root.updateMatrixWorld(true);

      for (const [joint, most] of [
        ["Head", 0.42],
        ["Spine2", 0.42],
        ["Hips", 0.36],
        ["LeftLeg", 0.5],
        ["RightLeg", 0.5],
      ] as const) {
        const { y } = boneOf(on.avatar, joint).getWorldPosition(new T.Vector3());
        assert.ok(y < most, `${joint} ${y.toFixed(2)} m up after ${force} to ${pushX} ${pushZ}`);
      }

      const low = skin();
      assert.ok(low > -0.05 && low < 0.03, `lowest at ${low.toFixed(3)}`);
      const lies = palms(on);
      advance(on, 1);
      assert.ok(apart(palms(on), lies) < 0.01);
      ends.push(lies);
      on.avatar.revive();
      advance(on, 1 / 60);
      const { y } = boneOf(on.avatar, "Head").getWorldPosition(new T.Vector3());
      assert.ok(y > 1, "it stands for the next round");
    }

    const [light = [], , heavy = []] = ends;
    assert.ok(apart(light, heavy) > 0.1);
  });

  test(`${name}: a bolt shoves the body along on its feet, also out of a hit stop`, () => {
    for (const force of [0.31, 0.46, 0.62]) {
      for (const [pushX, pushZ] of [
        [0, -1],
        [0, 1],
        [1, 0],
      ] as const) {
        for (const stop of [0, 3]) {
          const on = spawn(hero);
          const hips = boneOf(on.avatar, "Hips");
          const high = () => hips.getWorldPosition(new T.Vector3()).y;
          advance(on, 0.5);
          on.strike({ pushX, pushZ, force });
          on.step(1 / 60);
          on.body.x += (on.body.vx * stop) / 60;
          on.body.z += (on.body.vz * stop) / 60;
          let was = high();
          const stands = was;
          advance(on, 0.8, 60, () => {
            const now = high();
            assert.ok(Math.abs(now - was) < 0.075, `${((now - was) * 100).toFixed(0)} cm a frame`);
            assert.ok(now > stands * 0.7, `down to ${now.toFixed(2)} m`);
            was = now;
          });
        }
      }
    }
  });

  test(`${name}: the dying topple at once, and do not skate on upright`, () => {
    for (const force of [0.06, 0.38, 0.38, 0.6, 0.6, 0.6]) {
      for (const [pushX, pushZ] of [
        [0, -1],
        [0, 1],
        [1, 0],
        [-1, 0],
      ] as const) {
        const on = spawn(hero);
        const hips = boneOf(on.avatar, "Hips");
        const head = boneOf(on.avatar, "Head");
        advance(on, 0.5);
        const from = hips.getWorldPosition(new T.Vector3());
        const low = new T.Vector3();
        const up = new T.Vector3();
        let upright = 0;
        let slid = 0;
        on.kill({ pushX, pushZ, force });
        advance(on, 0.55, 60, () => {
          hips.getWorldPosition(low);
          head.getWorldPosition(up).sub(low).normalize();

          if (up.y > 0.87 && low.y > from.y * 0.78) {
            upright += 1;
            slid = Math.hypot(low.x - from.x, low.z - from.z);
          }
        });
        assert.ok(upright <= 10, `${upright} frames upright after ${force} to ${pushX} ${pushZ}`);
        assert.ok(slid < 0.45, `slides ${slid.toFixed(2)} m upright at ${force} to ${pushX}`);
        assert.ok(low.y < 0.5, `hips ${low.y.toFixed(2)} m up after ${force} to ${pushX} ${pushZ}`);
      }
    }
  });

  test(`${name}: frozen in the air, the fighter comes down to stand in the ice`, () => {
    for (const late of [0.1, 0.3, 0.55]) {
      const on = spawn(hero);
      const skin = skinOf(on);
      on.run(...ways.ahead);
      advance(on, 0.6);
      on.jump();
      advance(on, late);
      on.run(0, 0);
      Object.assign(on.body, { dx: 0, dz: 0, root: 1.2 });
      advance(on, 1);

      for (const side of ["Left", "Right"]) {
        const gap = skin(new RegExp(`^${side}(?:Foot|ToeBase)$`, "u"));
        assert.ok(gap < 0.03, `${side} sole ${gap.toFixed(2)} m up`);
      }

      const held = jointsOf(on);
      advance(on, 0.1);
      assert.deepEqual(jointsOf(on), held);
    }
  });

  test(`${name}: coming to a stop, no foot is quicker than in the run`, () => {
    const hips = new T.Vector3();
    const now = new T.Vector3();
    let fastest = 0;

    for (const wait of [0, 4, 8, 12, 16, 20]) {
      const on = spawn(hero);
      const root = boneOf(on.avatar, "Hips");

      const toes = ["Left", "Right"].map((side) => ({
        bone: boneOf(on.avatar, `${side}ToeBase`),
        was: new T.Vector3(),
      }));

      const quickest = (seconds: number) => {
        let most = 0;
        advance(on, seconds, 60, () => {
          root.getWorldPosition(hips);

          for (const { bone, was } of toes) {
            bone.getWorldPosition(now).sub(hips);
            most = Math.max(most, now.distanceTo(was) * 60);
            was.copy(now);
          }
        });

        return most;
      };

      on.run(...ways.ahead);
      quickest(0.7 + wait / 60);
      fastest = Math.max(fastest, quickest(0.5));
      on.run(0, 0);
      const stop = quickest(0.5);
      assert.ok(stop < fastest * 1.25, `${stop.toFixed(0)} against ${fastest.toFixed(0)} m/s`);
    }
  });

  test(`${name}: a jump tucks, and the landing bends the knees`, () => {
    const on = spawn(hero);
    advance(on, 0.5);
    const hips = boneOf(on.avatar, "Hips");
    const above = () => hips.getWorldPosition(new T.Vector3()).y - on.avatar.root.position.y;
    const stands = above();
    let deepest = Infinity;
    on.jump();
    advance(on, jumpTime);
    advance(on, 0.3, 60, () => {
      deepest = Math.min(deepest, above());
    });
    assert.ok(deepest < stands - 0.04, `${(stands - deepest).toFixed(3)} m`);
    advance(on, 0.8);
    assert.ok(Math.abs(above() - stands) < 0.03);
  });
}
