# Interface and responsiveness terms

Owners: `game-ui` (HUD, menus, touch), `ship-ready` (loading, accessibility),
`onboarding` (hints), `gamepad` (controller input).

## Responsiveness

- **Instant feedback**: every press answers visibly within one frame and
  audibly within ~50 ms, even when the real result takes longer (a pressed
  state, a click, a spinner on the button). Target: input to first visible
  change ≤ 100 ms total.
- **Perceived latency**: how slow it feels, not how slow it is. Cut it with
  instant feedback, animation that starts on press, and progress that moves.
  A 300 ms wait with motion feels shorter than a 150 ms freeze.
- **Optimistic UI**: show the expected result at once and correct it if the
  server disagrees. In games: your own movement and pickups apply locally
  (`client.claim`, prediction) and roll back on refusal. Never optimistic for
  purchases or anything that can't be undone visibly.
- **Debounce / throttle**: debounce waits until input stops (search box,
  resize: ~150–250 ms); throttle caps the rate (network sends at a fixed
  20–30 Hz with `FixedRate`, never per frame). Gameplay inputs are never
  debounced: that is input lag.
- **Prefetching**: fetch what the player will need next before they ask (the
  next level during the current one, the match map in the lobby). Target:
  pressing Play never waits.
- **Skeleton screens / placeholders**: show the layout's shape while content
  loads, in the game's own look. In play, nothing appears as a stand-in: the
  player's own character, weapon and first level load before the menu hands
  over.
- **Loading masking (corridors, elevators, fades)**: hide streaming behind
  play that needs no new content: a lobby countdown, a corridor, an elevator
  ride, a title fade. Stream and compile during it; start only when ready.
  Owner: `ship-ready` → `references/loading.md`.
- **Graceful degradation**: when a capability is missing (WebGPU, gamepad,
  audio, a slow GPU), fall back to a working lower tier and say so, never a
  blank canvas. Target: every fallback visible in the log, and to the player
  when it changes what they see.
- **Progressive enhancement**: the base game works on the weakest supported
  device; extras (post effects, haptics, higher tiers) switch on where the
  device proves it can afford them.

## Interface

- **Visual hierarchy**: the most important thing is the most visible (size,
  contrast, position, motion). HUD order: survival/status, then objective,
  then feedback, then flavour.
- **Gestalt principles**: things near each other, alike in colour or shape,
  or inside one boundary read as a group. Group related HUD elements in one
  cluster; separate unrelated ones by space, not boxes.
- **Progressive disclosure**: show only what the current moment needs and
  reveal the rest when it becomes relevant (an ability appears on the bar when
  unlocked, advanced settings behind one toggle).
- **Information scent**: each label or icon tells the player what lies behind
  it, so they choose the right door first. Menu labels are verbs or nouns the
  player uses, never internal names.
- **Fitts's law**: time to hit a target grows with distance and shrinks with
  size. Primary actions are big and near the thumb or cursor; destructive
  ones are small and away from it. Touch targets ≥ 44 CSS px.
- **Hick's law**: decision time grows with the number of options. ≤ 3–5
  choices per screen at the moment of decision; primary action first.
- **Recognition over recall**: show options and current bindings instead of
  making the player remember them (keycap glyphs on the ability bar, the
  current objective on screen).
- **Consistency / standards**: one colour, icon or input means one thing
  everywhere, and platform conventions hold (Escape or Start pauses, the
  confirm button is where the device puts it).
- **Mental model**: what the player believes the system does. Design so the
  visible rules match the real rules; when playtesters predict wrongly, fix the
  presentation or the rule.
- **Contextual prompts**: an input hint shown only at the moment and place it
  applies ("E: open" near a door), with the glyph of the device in hand. No
  standing control hints during play.
- **Focus states / controller navigation**: every menu works with keyboard
  and pad alone; focus is always visible, starts on the primary action, and
  moves in the direction pressed. Owner: `ship-ready` → accessibility.
- **Readable text at distance (legibility)**: text and icons read at the
  size and distance the player sees them, over any background. Targets: body
  text ≥ 16 CSS px, contrast ≥ 4.5:1 (an outline or plate where the background
  varies), world-space labels billboarded and scaled to a minimum screen
  size.
- **Safe area / overscan**: keep interactive and critical UI inside the safe
  area: `env(safe-area-inset-*)` on phones (notch, home bar); on TVs keep
  ~5% margins.
- **Wayfinding**: the player always knows where they are and where to go
  next, from the world first (landmarks, light, signage), UI second.
- **Minimap / compass**: a minimap for open spaces where routes matter; a
  compass strip when only direction matters. Both north-up or player-up
  consistently, with the objective marked.
- **Waypoints / markers**: an objective marker in the world, clamped to the
  screen edge with an arrow when off-screen, showing distance. Fade it when the
  target is in clear view.

## Accessibility and localization

- **Accessibility (remapping, subtitles, colour-blind modes, motion
  comfort)**: every action rebindable with swap-on-conflict; subtitles with
  speaker names; colour never the only signal (shape or icon too);
  `prefers-reduced-motion` honoured (no shake, bob, motion blur); no more than
  three large flashes a second. Owner: `ship-ready` →
  `references/accessibility.md`.
- **Localization**: every player-facing string comes from one table keyed by
  id, never inline; layouts survive text 30–40% longer than English; numbers
  and dates via `Intl`. Ship English only unless asked, but keep strings in the
  table from day one.
