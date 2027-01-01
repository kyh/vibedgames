# Reference study

The [Spellscape gallery](https://meshy.land/games/spellscape-pp4uxn2byqco) shows a lean silver-haired combatant with a short ivory jacket, fitted dark trousers, metallic trim and trailing split panels. In the city view warm particles stand out against dark structures. In the ice shot wisps surround a white beam core. In the rocky desert frame the hero is offset against a monumental skyline. In the ruins shot bright particles make the impact direction readable against dark distant geometry.

The [gameplay preview](https://spellscape-pp4uxn2byqco.meshy.art/landing-assets/3d-games/spellscape-pp4uxn2byqco/listing/01a2abc2-f29f-716e-aea2-0bd96ed437ec/preview.mp4) uses sweeping energy bands, a bright core, and debris that persists after a strike. Riftveil uses original shaders for moving bands and fragments. Spell impacts briefly darken the sky over the citadel. Cael has silver hair and an ivory jacket, Varr has an orange scarf and a large bronze-trimmed pauldron, and Iria has an ice-blue braid and white sleeves. Check that the three silhouettes remain distinct facing away from the camera and that the glowing effects leave the reticle and danger zones readable.

The six [custom Meshy fighters](MOTION.md) use textured skinned meshes. Colored spell glows follow each hand. The shoulder camera follows manual aim. A crosshair and ground markings show spell direction and reach. The original Sky Citadel returns with an inlaid stone platform, floating rocks, spires and a lava field. A shrinking ring marks an imminent lightning strike.

The new visual reference alternates a warm green valley with a blue evening battle. Painted portraits, hand lettering and uneven paper edges carry into the fighter and spell selection screens. The lower-left health bar, upper compass, transient prompts and lower-right hit grade keep the middle clear. At phone widths, the spell buttons move within reach of the right thumb. The reference video and its audio are not bundled.

Combat research included the [Warlock FAQ](https://www.warlockbrawl.com/faq/), [original map description](https://wc3maps.com/map/35270), [Thrust handbook](https://www.warlockbrawl.com/handbook/thrust.html), and [strategy discussion](https://forum.warlockbrawl.com/d/344-best-way-to-improve). The design keeps recoverable lava, increasing knockback and round progression. The free-for-all uses manual aiming, a primary attack, a dodge, three chosen spells and between-round upgrades.

## Character and spell effects

[Honey Greenhouse](https://github.com/azakhary/honey-greenhouse) and the supplied combat footage informed the timing, cel shading and layered impacts. The fighters use warm highlights, cool shadow bands and a narrow dark edge. Watch the throwing hand as the fighter turns. The stroke should follow the palm and taper away as the projectile takes over.

Each primary spell has its own silhouette. Flare spins around a round core, Salvo splits into three short wakes, Shard has flat facets, Sunburst glints, Gale sweeps a broad crescent and Eclipse twists around a long point. At impact, Nova curls outward in a low wave, Blast fans upward, Meteor kicks out tumbling rocks and Storm forks before it strikes a second time. Vortex coils inward. The near side of a wave fades so the target stays visible. The floor splash stops at the edge of the arena.

## Elemental hits

The [GameDev-AI gallery](https://github.com/csdjk/GameDev-AI) informed this pass. Ember Brand inspired the spreading heat and glowing seams. Frost Shatter informed the crystalline surface and release of ice fragments. Storm Aegis inspired the branching arcs, and Vortex Portal informed the moving layers around Vortex. Riftveil uses its own shaders, geometry and timing.

The markings on a fighter follow the original mesh coordinates, so they stay attached to the skin as the joints turn. Small flames, ice crystals and lightning branches follow twelve points on the skeleton. Burn pulls the shoulders back, chill hunches the chest and shock jolts the arms. The nearest projectile casts colored light on nearby surfaces. Read the countdowns beside health and check the symbols over opponents. A Ward cast should remove all three conditions immediately.

The outer circle marks the danger zone of a delayed spell. The inner ring contracts to its center at impact. Storm draws sparks upward, Meteor drops a rotating mass of hot rock and Vortex pulls light into a sphere above the target.

## Sky Citadel lighting

The opening view places a warm break in the clouds over a cool, dark arena. The gold floor inlay should read differently from the worn blue stone when the camera moves. Look for contact shadows beneath fighters and pillars, warm light at the amber crystal bases and a moving boundary of molten rock and sparks. The distant lava fades so fighters remain visible against the far edge. The pillars use separate stone, brass and crystal responses. Each face projects its texture along its dominant axis.

At full quality the main camera draws the original fighter meshes. The shadow and mirror cameras share a lighter index buffer for each fighter type. The same vertices, bones and pose drive all passes. The floating stones, spires, ornaments and halos use four batches. Check their alignment while moving and after a resize.

On desktops that support multisampled floating-point render targets, highlights feed a quarter-resolution bright pass and an eighth-resolution blur. The final pass applies bloom, highlight compression, a slight vignette and dithering before the HUD. Touch devices and unsupported contexts render directly. Reduced motion stops the cloud drift, shard movement and lava animation, removes airborne cinders and reduces the flash and bloom. The arena still contracts and combat indicators stay active.

## Combat visibility

An active enemy strike uses inward chevrons and a warm boundary. A personal strike uses diamonds and a cyan boundary. The contracting inner circle tracks the remaining cast time. Preview circles are faint until focused. Keep the local fighter’s outlined foot ring legible through the surface of Nova. The ring must still pass behind geometry.

The HUD warns about the earliest enemy ground strike covering the player. It checks the current horizontal position and projects jump height, dash protection and wards to the detonation tick. It does not predict future steering. During a warning, a gold highlight identifies an available movement skill. The warning clears outside the area and during spectating.

Under sustained load, the mirror fades to a sky tint first. Further reductions lower scene resolution and reuse the lighter shadow mesh for opponents beyond 13 world units. Full detail returns within 11 units. The followed fighter always keeps the full mesh. Severe stalls bypass the intermediate steps. After several seconds of consistently short frame times, quality recovers one step at a time. The simulation tick, controls and HUD dimensions are independent of these steps.
