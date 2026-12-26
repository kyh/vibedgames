# Fair fights and quiet help

Players remember how a fight felt, not its arithmetic. These rules shape that
feeling. Wind-up lengths: `tune-feel` → Telegraphing. How 3D enemies move,
reach and recover: `make-3d-action` → `references/enemies.md`.

**Where quiet help is off:** ranked play, PvP, score boards that compare
players, and anything bought with real money, whose odds are always shown.

## Who attacks, and when

- **One job per enemy**: pressure, block, snipe or flush out. Combine two or
  three jobs per fight. If two enemies have the same answer, cut one; 4–7
  strong types beat 20 similar ones.
- **Attack tokens** in duels and small groups: an enemy needs a token to
  strike. Start with 1–2 melee and 1–2 ranged, fewer when the player is hurt.
  The rest circle, taunt or reposition; they never stand and wait. Hordes are
  the exception: there the crowd is the threat, so many may hit at once and
  the damage per blow is what you tune.
- **Nothing attacks from off screen.** An enemy outside the view holds fire
  until ~0.5 s after it enters, and incoming threats get an edge marker. Hard
  modes may loosen this when a sound gives the warning.
- **The first shot misses.** Against an unaware player, the first 1–2 shots or
  0.5 s go wide: close, and on the side the player can see.

## Damage and luck

- **The generous last sliver**: the last 15% of the bar holds ~30% of the
  health, or no single hit kills a player above a set level. Players survive
  "by a hair" more often.
- **Shown odds feel true**: people read 90% as "always". Raise the chance after
  each miss, draw from a shuffled bag, or average two rolls against the
  number. Each changes the real chance (averaging two rolls at 90% hits 98% of
  the time, and at 10% only 2%), so pick what the number means: a loose
  promise in a casual game, or, where players plan around it (tactics), the
  true chance of this attack, bonus included. The streak cap is the pity timer
  in `SKILL.md`.
- **Risk pays**: health, ammo or meter comes from close finishes, parries and
  perfect dodges, enough to cover the damage taken getting there. Keep a slow
  safe source too, so weaker players aren't stuck.
- **A burst of excess power** (a power pellet, a rage meter): 8–15 s, loud,
  with its own music, and a clear warning before it ends.

## Adjusting to the player

- **Adaptive pressure**: read recent deaths, health and accuracy; adjust
  drops, enemy accuracy or numbers by at most ±20%, only between encounters.
  A change the player can see gets gamed or feels insulting. Mercy at one hard
  spot: `design-onboarding` → Difficulty curve.
- **Racing rubber band**: rival speed within ±5–8% by distance, and stronger
  items for those behind. Fade it out near the finish, so a lead that was
  earned holds.

## Turn-based and tactics

- **Show the intent and the odds**: what the enemy will do, and the damage,
  range and order of your move, before the player commits. Losing then feels
  like their decision. Keep something hidden, or planning becomes arithmetic.

## Check it

Log every hit the player takes with the attacker's on-screen time, its wind-up
and the number of simultaneous attackers. A hit with less than ~0.5 s on
screen, or no wind-up, is a defect. Test each help rule on and off with a
switch: if no one misses it, delete it.
