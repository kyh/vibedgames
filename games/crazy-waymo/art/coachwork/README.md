# Crazy Waymo garage review

All six playable cars share the same procedural models across the garage, local play and multiplayer. The bodywork is logo-free. Each car has four independently rotating wheels, its own brake state and a roof or hatch detail visible from the chase camera.

![Six garage cars side by side with their rear views](garage.jpg)

| Car             | Front                           | Rear                                      | Garage triangles |
| --------------- | ------------------------------- | ----------------------------------------- | ---------------: |
| Mint sprout     | ![Waymo](waymo-after.jpg)       | ![Leaf sensor](waymo-rear.jpg)            |            7,322 |
| Weekend getaway | ![Cruise](cruise-after.jpg)     | ![Leather luggage](cruise-rear.jpg)       |            7,078 |
| Sky camper      | ![Zoox](zoox-after.jpg)         | ![Split doors and bedroll](zoox-rear.jpg) |            6,802 |
| Bunny           | ![Lyft](lyft-after.jpg)         | ![Cotton tail](lyft-rear.jpg)             |            7,266 |
| Midnight kitten | ![Uber](uber-after.jpg)         | ![Curled tail](uber-rear.jpg)             |            6,726 |
| Honey racer     | ![Cybercab](cybercab-after.jpg) | ![Wing and stripes](cybercab-rear.jpg)    |            7,150 |

Counts include the stand and contact shadow. The 540 × 346 captures use the garage renderer with a blue backdrop. Compare the earlier [Waymo](waymo-before.jpg), [Lyft](lyft-before.jpg) and [Uber](uber-before.jpg) designs.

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
