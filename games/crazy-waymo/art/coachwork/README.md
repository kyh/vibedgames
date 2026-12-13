# Crazy Waymo garage review

All six playable cars share the same procedural models across the garage, local play and multiplayer. The bodywork is logo-free. Each car has four independently rotating wheels, its own brake state and a distinct rear light design visible from the chase camera. The tire radius is 0.224 model units, down from 0.365. The wheel arches and visual rotation use the smaller radius. Physics and suspension settings are unchanged.

![Six garage cars side by side with their rear views](garage.jpg)

| Car      | Front                                                  | Rear                                            | Garage triangles |
| -------- | ------------------------------------------------------ | ----------------------------------------------- | ---------------: |
| Waymo    | ![White SUV](waymo-after.jpg)                          | ![Roof sensor and angled lamps](waymo-rear.jpg) |            7,744 |
| Cruise   | ![White and orange shuttle](cruise-after.jpg)          | ![Vertical lamps](cruise-rear.jpg)              |            6,836 |
| Zoox     | ![Charcoal shuttle with teal trim](zoox-after.jpg)     | ![Teal corner lights](zoox-rear.jpg)            |            6,752 |
| Lyft     | ![White sedan with pink trim](lyft-after.jpg)          | ![Oval lamps](lyft-rear.jpg)                    |            7,916 |
| Uber     | ![Black sedan](uber-after.jpg)                         | ![Double strip lamps](uber-rear.jpg)            |            7,224 |
| Cybercab | ![Gold coupe with panoramic glass](cybercab-after.jpg) | ![Single light bar](cybercab-rear.jpg)          |            4,450 |

Counts include the stand and contact shadow. The 540 × 346 captures use the garage renderer with a blue backdrop. Compare the earlier [Waymo](waymo-before.jpg), [Lyft](lyft-before.jpg) and [Uber](uber-before.jpg) designs.

## Compact proportions

The left column shows the first small-wheel pass. The right column shows the taller cabins, rounded hoods, painted arches and window trim on Waymo, Lyft and Uber. The tires stay the same size in both columns. Cruise and Zoox retain their shuttle profiles, and Cybercab retains its low roof. The garage views include the final door seams and seat adjustments. The earlier Waymo driving captures predate those two details.

![Three pairs of garage views before and after the trim and profile changes](compact-comparison.jpg)

## Lyft roof rack

Two strapped cases sit on Lyft’s roof. The rack and luggage add 468 triangles to the existing trim mesh without adding a draw call. The other five cars keep their rooflines. These chase camera captures use a 960 × 540 viewport.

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

The second charge now ramps up over 85 ms as the sparks separate. This sequence holds the camera and car fixed and advances the effects to 0, 33, 66, 100, 160 and 250 ms, reading left to right.

![Second drift charge over a quarter second](promotion.jpg)

## Traffic lighting

Three active traffic vehicles were positioned around the taxi in the test harness to compare bumper alignment across different body lengths. The production light pass uses the loaded model bounds and retains the existing two instanced light layers.

| Day                                  | Night                                                           |
| ------------------------------------ | --------------------------------------------------------------- |
| ![Fleet fit by day](traffic-day.jpg) | ![Truck rear lights and oncoming headlights](traffic-night.jpg) |
