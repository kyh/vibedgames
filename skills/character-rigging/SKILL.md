---
name: character-rigging
description: Rig illustrated 2D characters with nested Phaser containers, joint pivots and separate collision shapes. Use for articulated pets, faces, limbs and accessories.
---

# Articulated characters

Draw the extremes first. Split only where parts must move independently.
For a blinking pet, keep cheeks on the head and put pupils and eyelids inside
each eye. For an arm, extend the artwork under the shoulder so rotation
cannot open a gap.

- Anchor the actor root at ground contact. Put the contact shadow behind it.
  Keep physics and input on a stable proxy. Squash a visual child.
- Place each joint at its pivot in parent coordinates. Position art relative
  to the joint. In Phaser, positive Y points down and rotation uses radians.
  Child insertion order sets the overlap within a container.

```ts
const actor = this.add.container(x, groundY);
const torso = this.add.container(0, -42);
const shoulder = this.add.container(22, -8);
actor.add(torso);
torso.add([this.add.image(0, 0, "body"), shoulder]);
shoulder.add(this.add.image(0, 0, "arm").setOrigin(0.5, 0.15));
shoulder.rotation = -0.4;
```

Store handles for the moving joints and their rest transforms. Convert
pointer coordinates into the head's local space before clamping pupil travel.
Mirror the art separately from labels. Keep joint count small for crowds.

Pose at both rotation limits, mirrored and during a blink. Check contacts,
hidden seams, silhouette and click bounds. Hand the rig to
`procedural-animation` and destroy the root when its actor leaves.

## Verify contact across transitions

Name the two anchors involved in the action, such as the inside of a mouth
and a tongue tip. Derive their positions from the current pose, including
parent rotation, lift and crouch. Draw the prop from the same tip that the
character uses. Check the frame before contact, at contact and throughout
release for both hit and miss. Keep the mouth open until the tongue has
fully returned. A failure expression that closes it early breaks the illusion
even when both end poses look correct.
