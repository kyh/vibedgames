# Crazy Waymo garage review

The same garage camera at 540 × 346, with a blue background for inspecting the roofline and glass.

| Original                            | Updated                   |
| ----------------------------------- | ------------------------- |
| ![Previous Waymo](waymo-before.jpg) | ![Waymo](waymo-after.jpg) |
| ![Previous Lyft](lyft-before.jpg)   | ![Lyft](lyft-after.jpg)   |
| ![Previous Uber](uber-before.jpg)   | ![Uber](uber-after.jpg)   |

The Waymo preview including its stand went from 31 meshes and 5,404 triangles to 11 meshes and 7,496 triangles. The four wheels can rotate independently. The running lights and stop lights share a mesh. Cruise, Zoox and Cybercab retain their imported shapes.

| Rear view                               | Boost                                     | Drift                                       |
| --------------------------------------- | ----------------------------------------- | ------------------------------------------- |
| ![Connected tail lamps](waymo-rear.jpg) | ![Boost plume](../park-lighting/rush.jpg) | ![Drift sparks](../park-lighting/drift.jpg) |

[Environment review](../park-lighting/README.md)

## Drift charge

The early slide, charged slide and release were captured from separate runs. The tier-two test started the slide at 15 game units per second, then countersteered for 2.38 seconds. Both desktop and simulated touch captures reported tier two at capture time. The touch test disabled WEBGL_multi_draw to exercise the compatibility renderer.

| Cyan first charge                                                    | Orange second charge                                                |
| -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![Drifting on asphalt](../park-lighting/drift-blue.jpg)              | ![Holding a charge across grass](../park-lighting/drift-orange.jpg) |
| ![Second charge on the touch tier](../park-lighting/drift-touch.jpg) | ![Releasing the charge](../park-lighting/release.jpg)               |

## Traffic lighting

Three active traffic vehicles were positioned around the taxi in the test harness to compare bumper alignment across different body lengths. The production light pass uses the loaded model bounds and retains the existing two instanced light layers.

| Day                                  | Night                                                           |
| ------------------------------------ | --------------------------------------------------------------- |
| ![Fleet fit by day](traffic-day.jpg) | ![Truck rear lights and oncoming headlights](traffic-night.jpg) |
