# Prompting Seedance

ByteDance's video family. Seedance 2.5 is the default video model: `vg generate video` runs text-to-video from a prompt and image-to-video when `--image_url` is given. It makes one clip of 4-30 s with synchronized sound (effects, ambience, music, lip-synced speech) from a single prompt. Everything below comes from ByteDance's Seedance 2.5 and 2.0 prompt guides and the endpoint schemas, except where a line says it is untested.

| Endpoint                                       | Starts from                                | Notes                                                                                       |
| ---------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `bytedance/seedance-2.5/us/text-to-video`      | `prompt`                                   | `aspect_ratio` `auto`, 21:9, 16:9, 4:3, 1:1, 3:4, 9:16                                      |
| `bytedance/seedance-2.5/us/image-to-video`     | `image_url` (first frame)                  | optional `end_image_url` (last frame) and `prompt`; the image sets the aspect ratio         |
| `bytedance/seedance-2.5/us/reference-to-video` | `image_urls`, `video_urls`, `audio_urls`   | up to 30 images, 10 videos, 10 audio clips (50 files); `task` reference, editing, extension |
| `bytedance/seedance-2.0/*`                     | the same three modes, plus `fast` variants | 4-15 s, fewer references, no timestamps (see "Seedance 2.0" below)                          |

All 2.5 endpoints take `duration` `auto` or 4-30 s, `resolution` 480p, 720p (the default), 1080p or 4k, and `generate_audio` (on by default; the price is the same with or without sound).

## When to use

- **Trailer and cutscene shots with sound in one pass:** action, ambience and spoken lines generated together, up to 30 s without stitching.
- **Several beats in one clip:** 2.5 follows whole-second timestamps, so a 12 s clip can hold three planned beats.
- **Locking characters and places:** reference-to-video binds each uploaded image, video or audio clip to a role named in the prompt.
- **Animating approved key art:** image-to-video keeps the first frame, and optionally lands on a chosen last frame.

For shot language across families, see `cinematography`. For chaining many clips into a sequence, see `storytelling`.

## Prompt structure

ByteDance's order for a 2.5 prompt: **subject + action/event + scene and environment + visual style + camera movement/shot cuts + sound**. Leave out the parts a clip doesn't need. For anything longer than one beat, write it in four blocks:

```text
[References] @Image1 is [subject]. @Image2 is [location]. (reference-to-video only)
[Summary] One sentence: subject, location, event, style, any special camera move.
[Timeline] 0-3s: [what is seen, the action, the camera move, the sound].
           3-8s: [...]
[Consistency] What stays the same throughout: style, camera height, lighting, wardrobe.
[Constraints] No subtitles. No background music. (only the ones the clip needs)
```

ByteDance's advice is to write visual storytelling, not a list of tags. Describe what the viewer sees ("she smiles and takes a big bite"), not what a character feels ("she feels satisfied"), and ask for qualities in positive terms ("sharp, in-focus detail") instead of listing faults.

### Timestamps (2.5)

- Use whole seconds: ranges (`0-3s … 3-7s … 7-12s` or `[1s-4s]`), a point ("at the 5-second mark, …") or relative time ("3 seconds later, …").
- Keep the timeline continuous: no gap like `0-3s … 5-6s`.
- Match the content to the time. Too little in a range and the model improvises; too much and it adds cuts or drops beats.
- Don't time repeated fast actions ("shakes his head three times per second").
- `Shot 1:`, `Shot 2:` works too, and is the only form 2.0 follows.

## Camera and motion language

- **Write these terms directly:** shot sizes (extreme wide, wide, medium, medium close-up, close-up), moves (push in, pull out, pan, track, follow, orbit, dive, pull back, tilt up, handheld shake), angles (low angle, overhead, first-person), and techniques (one-shot/long take, dolly zoom, aerial, FPV, bullet time, speed ramp).
- **Spell out niche terms:** "Rack focus: the trees in the foreground blur while the knight behind them comes into focus."
- **Transitions need a time and a method:** "At the 5-second mark, a left wipe with a soft dissolve to the throne room."
- **One camera move per shot** (2.0 guide). Asking for push, pan and orbit at once makes the image unstable.
- **Actions:** describe big actions in general terms ("trades blows at close range"). Write detail only for the one or two moments that matter, and don't repeat the same action.
- **Expressions:** write descriptive sentences, not idioms. Tone down extreme emotions: ByteDance found that words like "fanatical" or "extremely shocked" can make eyes glow, and recommends milder words ("amazed") plus "normal eyes, no glowing eyes".

## Image-to-video

- The first frame (`image_url`) carries identity, wardrobe, palette and composition. Write the prompt about motion, the camera and sound, and don't describe the still again.
- The output takes the first frame's aspect ratio. A last frame (`end_image_url`) with a different aspect ratio gets stretched, so make both frames the same size.
- With a last frame, the prompt describes how the clip gets from one frame to the other.
- If the art is stylized (pixel art, cel-shaded, painterly), name the style in the prompt. ByteDance reports realistic drift when the prompt doesn't state the style, and suggests converting a realistic reference into the target style before animating it.

## Reference-to-video

- **Tag every asset by upload order:** `@Image1`, `@Video1`, `@Audio1` (the endpoint's own naming; ByteDance's guides also write "Image 1"). Bind each one to a role in the text, never only inside the image: "@Image1 is the knight; @Image2 is the ruined chapel; use the voice from @Audio1 for the knight."
- **Say what each asset is for**, and which part of it, when only part applies: "Use the sword swing from @Video1 and the orbiting camera from @Video2. Take the lighting and palette from @Image3."
- **Don't describe what a reference already shows.** "Follow the action and camera movement in @Video1 exactly" beats writing out every step.
- **Upload in order of first appearance**, so the image numbers line up with the characters as the scene introduces them (ByteDance's fix for swapped identities).
- **Stay under the caps.** ByteDance reports steadier results with 1-8 subjects in images, 1-5 in audio or video, reference clips of 5-10 s, edited videos under 20 s, and storyboards of 15 panels or fewer (line art, no text on the panels). Using the full allowance makes it hard for the model to rank the assets.
- **Use keyframes for an exact sequence:** start with "Use Images 1 to 6 in order as keyframes." A storyboard image is only followed loosely.
- **`task`:** `reference` (the default) builds a new clip from the assets. `editing` changes a reference video and keeps its aspect ratio and length; write the change as A to B with a time range ("from 4-6s, change the guard's torch to a lantern; leave the rest unchanged"). `extension` continues a video forward or backward. For editing and extension, refer to the clip as "@Video1", not "reference @Video1", so it isn't read as a reference task.
- **No duplicates:** to stop one character appearing twice, ByteDance suggests ending the prompt with "Keep only one instance of each character in the frame; no twins or duplicates."

## Audio

Sound is on by default. Pass `--generate_audio false` for a silent clip when the game will add its own sound (the `audio` skill owns game sound). Otherwise, write the sound into the prompt:

- **Brackets mark the kind of sound** (2.5 tutorial): `(music)`, `<sound effect>`, `{dialogue}`. Example: `(slow war drums) <chains rattling> The warden says in English: {Open the gate.}`
- **Name the language before each line** that isn't Chinese. 2.5 speaks 11 languages, including English, Spanish, Japanese, Korean and Portuguese. Keep one language per clip.
- **Name the speaker on every line.** When lines need different deliveries, use `Warden's line (cold): {…}`. Repeating words of a line, or attaching an expression or action to single words, can trigger burned-in subtitles.
- **Keep layers separate:** dialogue, ambience and music each get their own clause, so the sound and picture instructions don't collide.
- **Negative sound control works:** "No BGM; only ambience and action sounds", or "No audio".
- **Reference audio** (`audio_urls`) sets a voice timbre, music or rhythm. Map it to its speaker the same way as images.

## Negatives and closing constraints

ByteDance documents negatives for **subtitles** ("No subtitles"), **sound** (no BGM, no dialogue, no audio) and, in the 2.0 guide, **watermarks and logos**. For everything else, describe what you want. End a prompt with a short constraints line that holds only what the clip needs:

```text
No subtitles. No background music. No watermark or logo. Keep the hero's armour, scar and red cloak unchanged throughout.
```

Subtitles can still appear: ByteDance says they can't be ruled out completely. Check every clip, and use reference videos that have no subtitles, because burned-in text in a reference can override the instruction. On-screen words can come out misspelled. Spell the word letter by letter, or supply the text as a reference image.

## Seedance 2.0: what differs

- **4-15 s**, and no `draft` or `mov` output.
- **No timestamps:** 2.0 follows `Shot 1` / `Shot 2` order only. Don't fix per-shot lengths; let the plot set the pace.
- **Fewer references:** up to 9 images, 3 videos (2-15 s combined) and 3 audio clips (15 s combined), 12 files in all. Multi-view sheets aren't recommended as subject references; 2.5 handles them.
- **Gentler motion:** the 2.0 guide favours slow, continuous movements and warns against sprints, big jumps and violent rolls. It also asks for actions described by body part, with range, speed and force.
- **Image-to-video needs a prompt** on 2.0. It is optional on 2.5.
- **The two versions look different.** Don't mix 2.0 and 2.5 shots in one sequence without a side-by-side.

## Examples

**Trailer shot** (text-to-video, 16:9, 10 s):

```bash
vg generate video --aspect_ratio 16:9 --duration 10 --resolution 1080p --prompt "$(cat <<'EOF'
Stylized fantasy key-art look: an airship armada breaks through storm clouds above a floating-island kingdom at dawn.
0-3s: extreme wide shot, clouds part to reveal the islands linked by chain bridges, warm sun low on the horizon.
3-7s: the camera tracks alongside the lead airship; its canvas sails snap taut and cannon ports slide open.
7-10s: push in on the captain at the bow, cloak whipping, as she raises a brass spyglass toward the castle.
Sound: <wind roaring past rigging> <cannon ports clanking open> (low brass swell building). No dialogue.
Painterly textures, saturated sky, consistent warm key light from the left. No subtitles, no logo.
EOF
)" --download "./out/trailer_{request_id}.{ext}" --json
```

**Cutscene beat** (reference-to-video, dialogue). Upload the hero sheet, the villain sheet and the location art first (`vg generate upload <file> --field url`):

```bash
vg generate run bytedance/seedance-2.5/us/reference-to-video \
  --image_urls "$HERO_URL" --image_urls "$VILLAIN_URL" --image_urls "$CRYPT_URL" \
  --aspect_ratio 16:9 --duration 8 --resolution 1080p --prompt "$(cat <<'EOF'
@Image1 is Mira, the young ranger. @Image2 is the Lich King. @Image3 is the crypt.
Mira confronts the Lich King in the crypt from @Image3, cel-shaded 3D game-cinematic style.
0-3s: medium shot, Mira steps into blue torchlight, bow half drawn. <boots on wet stone>
3-6s: over-the-shoulder from Mira toward the Lich King on his throne. Lich King's line (calm, amused), in English: {You came alone.}
6-8s: close-up on Mira, jaw set, she draws the bowstring fully. Mira's line (quiet), in English: {I didn't need help.}
Keep both characters' outfits and proportions as in their sheets; one instance of each character in frame.
No background music, only crypt ambience and dialogue. No subtitles.
EOF
)" --download "./out/cutscene_{request_id}.{ext}" --json
```

**Character idle loop from a sprite reference** (image-to-video, for a character-select or title screen):

```bash
vg generate video --image_url ./art/knight_select.png --end_image_url ./art/knight_select.png \
  --duration 4 --generate_audio false --prompt "$(cat <<'EOF'
2D pixel-art style kept exactly as in the image, hard pixel edges, same palette.
Locked-off camera. The knight breathes slowly, cloak stirs in a light breeze, torch flame flickers,
then settles back into the starting pose. Background stays still.
EOF
)" --download "./out/knight_idle.{ext}" --json
```

Using the same image as first and last frame to get a loop is a technique to try, not something ByteDance documents: check the seam before you ship it. This is for menu and showcase video only. In-game character animation comes from `animated-spritesheets` pose boards, not from slicing a generated video.

## Common parameters

Run `vg generate schema <endpoint_id> --json` for the full list. On the 2.5 endpoints:

- `prompt`: the brief above (optional on image-to-video and reference-to-video)
- `duration`: `auto` (the model picks from the prompt) or 4-30 s; 4-15 s on 2.0
- `resolution`: `480p`, `720p` (the default), `1080p`, `4k`
- `aspect_ratio`: `auto` or one of the six ratios; image-to-video always follows the image
- `generate_audio`: `true` by default; same price either way
- `draft`: a 480p preview for checking motion before a full render (2.5 only)
- `return_last_frame`: also returns the final frame, to start the next shot's image-to-video
- `output_format`: `mp4` (the default, plays in browsers) or `mov` (ByteDance recommends it for editing and extension chains)
- `seed`: reference-to-video only; results can still vary a little with the same seed

There is no `negative_prompt` field: negatives go in the prompt, as above.
