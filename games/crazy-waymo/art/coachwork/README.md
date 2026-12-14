# Crazy Waymo garage review

All six playable cars share the same procedural models across the garage, local play and multiplayer. Lyft keeps its pink mustache. The cars have no wordmarks or badges. Each car has four independently rotating wheels, its own brake state and a distinct rear light design visible from the chase camera. The tire radius is 0.166 model units, down from 0.224. The bodies are 22.5% shorter from bumper to bumper. The wheel arches and visual rotation use the smaller radius. Physics and suspension settings are unchanged.

![Six garage cars side by side with their rear views](garage.jpg)

| Car      | Front                                                      | Rear                                            | Garage triangles |
| -------- | ---------------------------------------------------------- | ----------------------------------------------- | ---------------: |
| Waymo    | ![White SUV](waymo-after.jpg)                              | ![Roof sensor and angled lamps](waymo-rear.jpg) |            7,976 |
| Cruise   | ![White and orange shuttle](cruise-after.jpg)              | ![Vertical lamps](cruise-rear.jpg)              |            7,180 |
| Zoox     | ![Charcoal shuttle with teal trim](zoox-after.jpg)         | ![Teal corner lights](zoox-rear.jpg)            |            7,096 |
| Lyft     | ![White sedan with a curled pink mustache](lyft-after.jpg) | ![Oval lamps](lyft-rear.jpg)                    |            8,144 |
| Uber     | ![Black sedan](uber-after.jpg)                             | ![Double strip lamps](uber-rear.jpg)            |            7,456 |
| Cybercab | ![Gold coupe with panoramic glass](cybercab-after.jpg)     | ![Single light bar](cybercab-rear.jpg)          |            4,530 |

Counts include the stand and contact shadow. The 540 × 346 captures use the garage renderer with a blue backdrop. Compare the earlier [Waymo](waymo-before.jpg), [Lyft](lyft-before.jpg) and [Uber](uber-before.jpg) designs.

## Compact proportions

The left column shows the previous lineup. The right column shows the curved glass, tapered roofs and softer shoulders on Waymo, Lyft and Uber. Each garage view fits the car to its own turntable, so compare the proportions within each frame. Cruise and Zoox retain their shuttle profiles, and Cybercab retains its low roof.

![Three pairs of garage views before and after the trim and profile changes](compact-comparison.jpg)

## Lyft driving video

[Watch the Lyft driving reel](lyft-drive.mp4) to see the steering lean, meadow planting and two charge tiers. The game registered the mini-turbo on release.

| Start   | Shot                                                        |
| ------- | ----------------------------------------------------------- |
| 0.00 s  | Front tracking and downtown steering from the previous reel |
| 5.20 s  | Two new meadow passes at wheel height                       |
| 6.85 s  | Chase camera through the drift                              |
| 9.85 s  | Cropped half-speed replay                                   |
| 14.85 s | Previous and current drift side by side                     |

The silent reel combines separate takes with scripted controls and game physics. Software WebGL rendered 20 frames per simulated second without the HUD. The replay shows motion and framing. Hardware frame times need separate measurement.

### Before and after

The left column shows the previous reel. The right column shows the new planting, cyan charge, orange charge and boost release with matching driving inputs. The boost now sends two short jets behind the car.

![Lyft in the meadow and three moments in the drift](lyft-compare.jpg)

The game reads the rear axle position from each model when the driver selects a car. The bright spark stays near the tire while the longer streaks travel away. Removing the extra skid stamps at each charge leaves a continuous pair of tracks.

The park mixes folded fern blades, flowering shrubs and taller tree groups. Each meadow plant uses 12 triangles on mobile and 18 on desktop. The grove uses 1,394 triangles near the camera and 1,070 at a distance.

The west lawn stood 0.40 units above the driving surface. Player and remote cars now use the recorded lawn height for their visual placement, with a short transition at tile edges. Collision shapes and handling are unchanged. Acceleration, braking and landing move the sprung body independently of the wheels. The chase camera follows most of the car’s horizontal movement before smoothing, and the charge particles follow the rear wheels.

## Steering motion

![Steering in both directions and settling to center](lean.gif)

This garage demonstration drives the production body spring at a simulated speed of 16 game units per second. Steering changes direction, then returns to center. The wheels stay on the platform as the body leans around axle height. The steady lean reaches about 6.4 degrees in normal turns and 8.2 degrees in drifts, with a brief rebound. The spring relaxes at rest and in the air.

The garage, steering preview, street lineup and Lyft driving stills show the rounded cabins. The map, drift and traffic stills below document earlier builds. Use the driving reel and comparison above for the latest camera, materials and particles.

The player and multiplayer cars pivot the body separately from the wheels. Traffic uses a smaller lean in the existing batch transform, keeping the ground plane fixed. These changes leave physical tire size, collision shapes and steering response intact.

## Lyft mustache and roof rack

Two curved pink lobes replace the grille and lean with the body. Two strapped cases sit on Lyft’s roof. The rack and luggage add 468 triangles to the existing trim mesh without adding a draw call. The other five cars keep their rooflines. These chase camera captures use a 960 × 540 viewport.

| Downtown                                     | Golden Gate Park                     |
| -------------------------------------------- | ------------------------------------ |
| ![Lyft approaching the plaza](lyft-city.jpg) | ![Lyft in the meadow](lyft-park.jpg) |

## Street fleet

![Traffic, service, construction and editor vehicles](street.jpg)

The 16 moving traffic designs each use one indexed mesh and share an enamel material. They range from 2,250 to 2,682 triangles. The two tractors retain the original transform hierarchy to preserve baked references. Some editor entries reuse civilian models.

[Environment review](../park-lighting/README.md)

## Drift charge

Compare the [approach](../park-lighting/rush.jpg) and [initial slide](../park-lighting/drift.jpg) before the first charge.

The early slide, charged slide and release were captured from separate runs. The tier-two test started the slide at 15 game units per second, then countersteered for 2.38 seconds. Both desktop and simulated touch captures reported tier two at capture time. The touch test disabled WEBGL_multi_draw to exercise the compatibility renderer.

| Cyan first charge                                                    | Orange second charge                                                |
| -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![Drifting on asphalt](../park-lighting/drift-blue.jpg)              | ![Holding a charge across grass](../park-lighting/drift-orange.jpg) |
| ![Second charge on the touch tier](../park-lighting/drift-touch.jpg) | ![Releasing the charge](../park-lighting/release.jpg)               |

These six frames from the new chase view show the orange charge at 50 ms intervals. Read left to right across each row.

![Second drift charge over a quarter second](promotion.jpg)

## Traffic lighting

Three active traffic vehicles were positioned around the taxi in the test harness to compare bumper alignment across different body lengths. The production light pass uses the loaded model bounds and retains the existing two instanced light layers.

| Day                                  | Night                                                           |
| ------------------------------------ | --------------------------------------------------------------- |
| ![Fleet fit by day](traffic-day.jpg) | ![Truck rear lights and oncoming headlights](traffic-night.jpg) |
