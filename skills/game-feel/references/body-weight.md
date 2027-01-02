# Body weight

Why a character looks light, floaty or like a puppet, and what to change. It
holds for 3D clips, sprite frames and jointed 2D characters alike. **Weight
comes from the order in which the body moves, not from its speed**: slowing a
weightless swing gives a slow weightless swing.

Numbers marked "measured" come from the clips `blender_rig` puts on a
character, with contact taken as the hand's fastest moment. Golf and walking
numbers come from motion-capture studies (Sources, below). The rest are
starting points.

## The five causes

| What you see                            | What is missing            |
| --------------------------------------- | -------------------------- |
| The move comes from nowhere             | **Anticipation** (wind-up) |
| A puppet swinging a stick               | **Kinetic chain**          |
| The body slides over the floor          | **Weight shift**           |
| Everything stops on one frame, stiff    | **Overlapping action**     |
| Smooth, even, like rubber or underwater | **Spacing**                |

### 1. Anticipation (wind-up)

Move a little the other way first: pull back before a swing, sink before a
jump. The heavier the thing, the bigger and the longer.

| Move, start to contact (measured) | Time   |
| --------------------------------- | ------ |
| `jab`                             | 130 ms |
| `sword_slash`                     | 230 ms |
| `sword_attack`                    | 370 ms |
| `big_swing`                       | 470 ms |
| `sword_heavy`                     | 630 ms |
| `big_slam`                        | 700 ms |

- **Size grows with time.** A light move turns the shoulders; a heavy one turns
  the hips too, bends the knees and takes the weapon past the shoulder.
- **The player's own moves answer on the press** (`SKILL.md` →
  Animation principles). A light attack keeps its contact near 100 ms: play the
  wind-up faster, keep its pose, and put the weight in the follow-through. A
  jump leaves the ground at once, and the sink shows in the landing. The full
  wind-up is for enemies, charged or heavy moves, and cutscenes.

### 2. Kinetic chain

Force travels hips → chest → upper arm → hand → weapon. The hips start to
uncoil while the weapon is still going back.

- **Each link starts later and turns faster than the one before.** Golfers'
  hips, chest, lead arm and club peak in that order, at about 500, 750, 1,100
  and 2,100°/s. `sword_attack` has the same shape (measured): hips 810,
  chest 1,450, arm 2,070, hand 3,050.
- **Start the hips 60–120 ms before the hand**, 200 ms or more on a heavy move,
  the chest about halfway between. Lead the start of the strike, not the
  contact: links that peak far apart take speed from the weapon.
- A kick runs hips → thigh → shin. A throw starts from the back foot. Animals
  drive from the haunches, through the spine, to the head or claw.

### 3. Weight shift

Nobody lifts a foot that carries them. The hips go over the standing foot
first, then the other foot leaves the floor.

- **From standing**, people take about 500 ms to shift before the foot lifts,
  300 ms in a hurry. Give that to enemies, cutscenes and heavy bodies. For the
  player, speed still starts on the press: move the hips over the standing foot
  in the first 80–120 ms, while the body already travels.
- **In every step**, the hips swing toward the foot on the ground: about 4 cm
  from side to side on an adult at a normal walk, more when slow or heavy. A
  walk whose hips run straight looks like it is on rails.
- **In a swing**, weight goes from the back foot to the front one before
  contact, and a heavy swing takes a step.
- Feet that skate are a different fault: `3d-action` →
  `references/characters.md`, or `sprite-animation` for frames.

### 4. Overlapping action

Nothing attached to a body stops with it. The hips stop first, then the chest,
the arms, and last the cloth and hair.

- **Arms settle 50–130 ms after the hips**, cloth, hair and straps 80–120 ms
  after what they hang from, each with one small overshoot.
- **Followers start late too.** A free arm, a cape or a tail drags behind on
  the way in.
- Let the player move again while all this finishes; it must not lock input.

### 5. Spacing

The distance covered per frame. Widest at the fastest moment, which is
contact, and narrow at the start and the end.

- **The hand's fastest frame covers 4–8 times its average** over the whole clip
  in swings, punches and slams (measured). Near 1–2 in an attack is rubber.
- **Speed up into contact** (`u³`), never ease out of the strike before it
  lands. Ease out after it.
- **Smoothing destroys it.** A 200 ms smoothing pass over `sword_attack` left
  29% of the hand's top speed. Don't smooth, resample to a few keys, or put
  one ease-in-out over a whole attack. Clean up jitter in captured motion
  outside the strike only.
- **A long crossfade does the same.** Fade an attack in over at most half of
  its wind-up; the 0.15–0.3 s fades are for gaits.
- Walks, breathing and other loops are meant to be even: about 1.5.

## Write a swing in code

Start from a clip made by an animator or an actor when there is one
(`ai-models` → `references/3d.md` lists ours). When you key the swing yourself
in three.js, give each bone four poses and one lead time. The lead gives the
chain on the way in and the overlap on the way out.

```ts
import { AnimationClip, AnimationMixer, Quaternion, QuaternionKeyframeTrack, Vector3 } from "three";
import type { Object3D } from "three";

type Poses = readonly [Quaternion, Quaternion, Quaternion, Quaternion]; // ready, coil, contact, follow

interface SwingBone {
  name: string;
  /** Seconds it runs ahead of the weapon hand. Below 0 for a free arm, a cape or a tail. */
  lead: number;
  poses: Poses;
}

const SLOW_STOP = (u: number) => 1 - (1 - u) ** 3;

const EASE = [
  SLOW_STOP, // into the coil
  (u: number) => u ** 3, // still speeding up at contact
  SLOW_STOP, // runs past the target and sinks into the follow-through
  (u: number) => u * u * (3 - 2 * u), // back to ready
];

/** `times`: seconds of the coil, the contact, the end of the follow-through and the end. */
export const swingClip = (
  name: string,
  bones: readonly SwingBone[],
  times: readonly [number, number, number, number],
) => {
  const fps = 60;
  const end = times[3];
  const frames = Array.from({ length: Math.round(end * fps) + 1 }, (_, i) => i / fps);

  const tracks = bones.map(({ lead, name: bone, poses }) => {
    const keys = [0, times[0] - lead, times[1], times[2] - lead, end];
    const looped = [...poses, poses[0]];

    const turns = frames.flatMap((time) => {
      const part = Math.min(
        3,
        Math.max(
          0,
          keys.findLastIndex((key) => key <= time + 1e-6),
        ),
      );
      const [from = 0, to = end] = keys.slice(part, part + 2);
      const share = EASE[part]?.(Math.min(1, (time - from) / (to - from))) ?? 0;
      const turn = new Quaternion();

      turn.copy(looped[part] ?? turn).slerp(looped[part + 1] ?? turn, share);

      return turn.toArray();
    });

    return new QuaternionKeyframeTrack(`${bone}.quaternion`, frames, turns);
  });

  return new AnimationClip(name, end, tracks);
};
```

```ts
const clip = swingClip(
  "axe",
  [
    { name: "Hips", lead: 0.1, poses: hips },
    { name: "Spine02", lead: 0.06, poses: chest },
    { name: "RightArm", lead: 0.02, poses: arm },
    { name: "RightHand", lead: 0, poses: hand },
    { name: "LeftArm", lead: -0.05, poses: freeArm },
  ],
  [0.3, 0.42, 0.6, 1.1],
);
```

Keep every lead smaller than the coil's time. Deal the damage at the contact
time. The same four poses and one lead per joint work for a jointed 2D
character: sample them on scene time instead of building a clip.

## Measure it

Looking is the real test: play it from the player's camera at a quarter of the
speed, then at full speed. This finds the cause when it looks wrong. `bones`
runs from the hips to the weapon hand. Load the clip on the rig it was made for.

```ts
/** Each bone's top speed on the way into contact, and how uneven the hand's path is. */
export const swingReport = (root: Object3D, clip: AnimationClip, bones: readonly string[]) => {
  const fps = 120;
  const mixer = new AnimationMixer(root);
  const at = new Vector3();
  const turn = new Quaternion();

  const nodes = bones.map((name) => {
    const node = root.getObjectByName(name);

    if (node === undefined) {
      throw new Error(`no bone called ${name}`);
    }

    return {
      lastAt: new Vector3(),
      lastTurn: new Quaternion(),
      moves: [] as number[],
      name,
      node,
      turns: [] as number[],
    };
  });

  mixer.clipAction(clip).play();

  for (let frame = 0; frame < clip.duration * fps; frame += 1) {
    mixer.setTime(frame / fps);
    root.updateMatrixWorld(true);

    for (const { lastAt, lastTurn, moves, node, turns } of nodes) {
      node.getWorldPosition(at);
      node.getWorldQuaternion(turn);

      if (frame > 0) {
        moves.push(at.distanceTo(lastAt) * fps);
        turns.push(turn.angleTo(lastTurn) * (180 / Math.PI) * fps);
      }

      lastAt.copy(at);
      lastTurn.copy(turn);
    }
  }

  const hand = nodes.at(-1)?.moves ?? [];
  const contact = hand.indexOf(Math.max(...hand));
  const from = Math.max(0, contact - 0.5 * fps);

  return {
    contactSeconds: contact / fps,
    spacing: Math.max(...hand) / (hand.reduce((sum, move) => sum + move, 0) / hand.length),
    bones: nodes.map(({ name, turns }) => {
      const before = turns.slice(from, contact + 1);
      const top = Math.max(...before);
      const still = before.slice(0, before.indexOf(top)).findLastIndex((v) => v < top * 0.15);

      return {
        name,
        degreesPerSecond: Math.round(top),
        startMs: Math.round(((contact - from - still - 1) * 1000) / fps),
        peakMsBeforeContact: Math.round(((contact - from - before.indexOf(top)) * 1000) / fps),
      };
    }),
  };
};
```

(Imports as above.) Read it like this:

- `degreesPerSecond` rises from the hips to the arm or hand. When it doesn't,
  the arm works alone.
- `startMs` of the hips is larger than the hand's in a swing keyed in code. In
  captured clips the wind-up runs into the strike, so go by the speeds.
- `spacing` is about 4 or more for a strike.

A stab turns little and travels far: judge it on `spacing` alone.
The viewer in `animation-lab` draws each joint's own turning speed as a row on its
timeline, which shows the order at a glance.

## Sources

- Order and speed of each link:
  [golf swings, PLOS One 2025](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0331051).
- Shifting weight before a step:
  [review, 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8543010).
- Side-to-side movement in a walk:
  [pelvis, 1998](https://www.sciencedirect.com/science/article/abs/pii/S0268003398001016)
  and [by walking speed, 2004](https://pubmed.ncbi.nlm.nih.gov/15685471).

## Done means

- Each of the five shows in a quarter-speed recording of the attack, the jump
  and the first step of a walk.
- The light, normal and heavy moves have different wind-ups, in time and size.
- The player's own moves still answer on the press.
