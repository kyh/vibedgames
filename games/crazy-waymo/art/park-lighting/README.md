# Crazy Waymo park and lighting review

Golden Gate Park west, looking south at noon. Both views use the same camera start at normalized map coordinates (0.14, 0.4), a 720 × 405 touch viewport and quality tier 4. Clouds and traffic vary between runs.

| Before                                               | After                                                |
| ---------------------------------------------------- | ---------------------------------------------------- |
| ![Glossy tree crowns and flat turf](west-before.jpg) | ![Matte canopies, shade and poppies](west-after.jpg) |

## Current views

These 960 × 540 captures include the new coachwork, distance-based planting and road materials. The comparison above records the first lighting pass. The lake view uses a free camera and a debug spawn inside the fence to check the stationary wake around the wheels.

| Touch and scenic views                        | Desktop views            |
| --------------------------------------------- | ------------------------ |
| ![West meadow](west-mobile.jpg)               | ![Park slope](park.jpg)  |
| ![Fountain from a free camera](lakefront.jpg) | ![Bridge](gate.jpg)      |
| ![Downtown](downtown.jpg)                     | ![After dark](night.jpg) |

| Downtown pedestrian square                                          | West meadow at tier 0            |
| ------------------------------------------------------------------- | -------------------------------- |
| ![Brass compass in paving](square.jpg)                              | ![Park at full detail](west.jpg) |
| ![Park on touch settings with multi-draw disabled](compat-park.jpg) | ![Golden hour](north.jpg)        |

The plaza camera looks across the concrete square centered on (781.5, −772). Ray casts and street-network sampling confirmed a sidewalk and paved gap between the two roads. The compass is shaded onto the existing grade. The grass slide and release were captured separately.

![Storefront displays and signs at night](shops.jpg)

[Garage comparison and driving effects](../coachwork/README.md)

## First lighting pass

![Driving through Golden Gate Park](park-drive.jpg)

| Downtown at noon                                | Downtown at night                                          |
| ----------------------------------------------- | ---------------------------------------------------------- |
| ![Downtown glass in sunlight](downtown-day.jpg) | ![Lit windows and headlights downtown](downtown-night.jpg) |

## Fleet and scenery pass

The closer low-speed camera returns to the original long boom at top speed. The park uses four new canopy silhouettes, irregular sprays of leaves, flowering shrubs and a split gravel trail. A grove now submits 1,376 triangles up close and 1,069 at distance. The Golden Gate approach adds two draws for the headland and painted deck. Downtown uses merchant-specific blade signs, lit displays, planters and painted utility cabinets.

## Checks

The neighborhood sweep targeted the center of each of the 53 boxes in `sf-map.ts` with the dev teleport hook. It snaps to a nearby street, so some targets share an approach. Interior park checks placed the car directly on the terrain. The desktop drive started at (0.275, 0.4) with heading 1.57 and used the forward key. Downtown uses the street near (0.738, 0.19) at phases 0.25 and 0.7.

Chromium used software WebGL. The review harness advanced the game between captures and rendered selected frames to the canvas. These images show the scene without the HTML overlay. They do not measure sustained frame rates.

During the first pass at tier 4, rendering the same scene twice with the meadow visible and hidden isolated its cost. Both park samples submitted 400 tufts in one extra draw, or 4,800 triangles. Downtown submitted zero extra draws. The canopy shade texture uses 2,061,800 bytes before driver overhead. Run `pnpm test` to check planting height, placement, instance limits, uploads and deterministic re-entry.

In the earlier adaptive planting pass, the west mobile view submitted 111 tufts in one draw. The downtown sample submitted none. See the [device benchmark](../../README.md#device-benchmark) for hardware measurements.

## Freeway visibility

Before the closer chase-camera adjustment, the original concrete mesh submitted 81,804 triangles per camera, including views far from the freeway. A single multi-draw batch now holds 88 sections. The table counts only the concrete structure in the main camera, using touch settings at tier 4, 960 × 540. Browsers without WEBGL_multi_draw retain the unsplit mesh.

| View        | Map coordinates | Submitted concrete triangles |
| ----------- | --------------- | ---------------------------: |
| Park slope  | 0.275, 0.4      |                       46,472 |
| West meadow | 0.14, 0.4       |                       19,576 |
| Haight      | 0.437, 0.401    |                        8,888 |
| Presidio    | 0.275, 0.18     |                       38,262 |
| North       | 0.675, 0.112    |                       46,386 |
| Downtown    | 0.738, 0.19     |                       19,970 |

The two park cameras start on the lawn with headings 1.57 and 0 respectively. Other starts use street snapping with heading 0. The north view uses phase 0.4. The world tests compare the complete sorted triangles and their normals and UVs across both paths. Frame rates still require a physical device.

## Streaming after a camera jump

| About 2.5 seconds after the jump       | After the queues drain         |
| -------------------------------------- | ------------------------------ |
| ![Early hill view](park-streaming.jpg) | ![Settled hill view](park.jpg) |

Both images use the same park slope position. A temporary mesh follows building footprints while full facades stream in. It uses up to 4 MiB and a 1.25 ms slice of the existing 3 ms update budget. Blocks still depend on the underlying tiles arriving. They come from a software WebGL test with the simulation advancing between individual renders. The first two rings of building cells retain distance priority. Beyond them the streaming queue now favors the camera's forward direction. Each update retains the existing 3 ms soft budget. A short camera jump test does not establish sustained frame rate.
