# Kestrel City at dusk

All three modes share the same wet streets, low sun and waterfront skyline.
Warm apartment windows and amber lamps pick out the intersections. Cool light
under shop signs separates the yellow landing strips from the walls. Keep
the road dark enough to show the reflections of both sources.

| Setting                | Value                                                                        |
| ---------------------- | ---------------------------------------------------------------------------- |
| Vertical field of view | 74° at rest, 76.5° sprinting                                                 |
| Motion blur            | Off at all quality levels. Use `?mb=1` to opt in.                            |
| Sun                    | Direction (0.916, 0.225, 0.331), normalized. Intensity 9                     |
| Fog                    | Linear RGB (0.42, 0.47, 0.52), extinction 0.0034 per metre                   |
| Exposure               | Key 0.12, adaptation range 0.6–2, time constant 1.5 s                        |
| Grade                  | ACES with 25% AgX, cool shadows and gold highlights                          |
| Bloom and vignette     | 0.065 and 0.23                                                               |
| Street lighting        | 6 lamp heads and 12 shop sources, 5 nearby point lights, 3 on Low at startup |

## Camera checks

Look east from the solo start. The crane silhouette, road barriers, dark
shop doors and yellow ledges should all read against the sunset. Turn toward
the café. The cold strip light should fall across the sign and the door,
while the warm lamp haze stops at nearer walls. Look across the hotel
crossing. Reflections should break up in the gutter and the steam should
disperse below the first floor. A cone knocked down at the crossing should
stay down after the player passes.

For the three views, aim for under 1% of pixels above 250 and under 3% below
12 in 8-bit display luma. Measure the rendered scene before the HTML overlay
with Rec. 709 channel weights. Check the in-game HUD separately.

| Medium quality view | Mean luma | Below 12 | At least 250 |
| ------------------- | --------: | -------: | -----------: |
| Solo start          |      74.5 |       0% |       0.002% |
| Café                |      75.2 |       0% |       0.005% |
| Hotel crossing      |      91.6 |       0% |       0.046% |
