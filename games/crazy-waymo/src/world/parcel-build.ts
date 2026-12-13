import * as THREE from "three";

import { applyMaterialBreakup, CITY_BREAKUP } from "../render/material-breakup.ts";
import { isCoarsePointer, liveQuality } from "../render/quality.ts";
import {
  buildParcelGeometry,
  FACADE_SCALE,
  FUV_V_BIAS,
  SHOP_ACCENTS,
  SHOP_TEXT_SHARE,
  tierDistance,
} from "./parcel-mesh.ts";
import type { DetailLevel, ParcelGeo, ParcelGeoStats, ParcelMaterial } from "./parcel-mesh.ts";
import { TRAFFIC_CARS } from "../assets/manifest.ts";
import { ROAD_TILE, WORLD_HALF_X, WORLD_HALF_Z } from "../shared/constants.ts";
import { Rng } from "../shared/rng.ts";
import {
  SHOP_SIGNS,
  SIGN_ATLAS_WIDTH,
  SIGN_ATLAS_HEIGHT,
  SIGN_COLUMNS,
  SIGN_ROWS,
} from "./parcel-signs.ts";
import type { ParkedSpec } from "./furniture.ts";
import { distToRing, pointInRing } from "./parcel-plan.ts";
import type { ParcelLot, ParcelPlan } from "./parcel-plan.ts";

const WALL = new THREE.MeshStandardMaterial({
  color: 0xff_ff_ff,
  metalness: 0,
  roughness: 0.92,
  vertexColors: true,
});

WALL.name = "parcel-wall";

applyMaterialBreakup(WALL, CITY_BREAKUP);

const GLASS_DARK = new THREE.MeshStandardMaterial({
  color: 0xff_ff_ff,
  metalness: 0.08,
  roughness: 0.38,
  vertexColors: true,
});

GLASS_DARK.name = "parcel-glass";

const GLASS_LIT = new THREE.MeshStandardMaterial({
  color: 0xff_ff_ff,
  emissive: new THREE.Color(0xff_c9_78),
  emissiveIntensity: 0,
  metalness: 0.08,
  roughness: 0.38,
  vertexColors: true,
});

GLASS_LIT.name = "parcel-glass-lit";

const SIGN = new THREE.MeshStandardMaterial({
  alphaTest: 0.12,
  color: 0xff_ff_ff,
  emissive: 0xff_ec_c5,
  emissiveIntensity: 0,
  metalness: 0,
  roughness: 0.95,
});

SIGN.name = "parcel-shop-lettering";

const signClock = { value: 0 };

SIGN.onBeforeCompile = (shader) => {
  shader.uniforms.uSignTime = signClock;
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform float uSignTime;")
    .replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
#ifdef USE_EMISSIVEMAP
float sweep = fract(vEmissiveMapUv.x * 1.5 + vEmissiveMapUv.y * 3.1 - uSignTime * 0.23);
totalEmissiveRadiance *= 1.0 + 1.2 * (1.0 - smoothstep(0.0,0.065,abs(sweep - 0.5)));
#endif`,
    );
};

const CUP = "M-7 -2 H4 Q4 6 -2 6 Q-7 6 -7 -2 M4 -1 Q10 -1 4 3 M-7 7 H6 M-3 -5 l1 -3 M1 -5 l1 -3";
const FLOWER = "M0 2 C-10 4 -9 -6 -4 -4 C-5 -11 5 -11 4 -4 C9 -6 10 4 0 2 V8 M0 7 L-5 4 M0 6 L5 3";
const LOAF = "M-8 3 Q-8 -6 0 -6 Q8 -6 8 3 L6 5 H-6 Z M-4 -4 L-2 0 M0 -5 L2 -1";
const GOODS = "M-7 -4 L0 -8 L7 -4 V4 L0 8 L-7 4 Z M-7 -4 L0 0 L7 -4 M0 0 V8";
const BOOK = "M0 -4 Q-3 -7 -8 -6 V5 Q-3 4 0 7 Q3 4 8 5 V-6 Q3 -7 0 -4 V7";

const BIKE =
  "M-3 3 A3 3 0 1 0 -9 3 A3 3 0 1 0 -3 3 M9 3 A3 3 0 1 0 3 3 A3 3 0 1 0 9 3 M-6 3 L-2 -3 H4 L0 3 H-6 M6 3 L3 -6 H6 M0 3 L-3 -6 H-5";

const NOTE =
  "M-4 4 V-5 L6 -8 V2 M-4 -2 L6 -5 M-4 4 a2 2 0 1 1 -4 0 a2 2 0 1 1 4 0 M6 2 a2 2 0 1 1 -4 0 a2 2 0 1 1 4 0";

const SHOP_MOTIFS = [
  GOODS,
  LOAF,
  GOODS,
  FLOWER,
  LOAF,
  BOOK,
  CUP,
  CUP,
  NOTE,
  GOODS,
  LOAF,
  CUP,
  CUP,
  GOODS,
  BIKE,
  FLOWER,
];

const drawShopBadge = (context: CanvasRenderingContext2D, x: number, y: number, index: number) => {
  context.save();
  context.translate(x, y);
  context.beginPath();
  context.arc(0, 0, 12.5, 0, Math.PI * 2);
  context.fillStyle = `#${(SHOP_ACCENTS[index] ?? 0x34_55_67).toString(16).padStart(6, "0")}`;
  context.fill();
  context.strokeStyle = "#fff1c8";
  context.lineWidth = 1.6;
  context.stroke();
  context.lineJoin = "round";
  context.lineCap = "round";
  context.stroke(new Path2D(SHOP_MOTIFS[index] ?? GOODS));
  context.restore();
};

const signMaterial = () => {
  if (SIGN.map || typeof document === "undefined") {
    return SIGN;
  }

  const canvas = document.createElement("canvas");
  canvas.width = SIGN_ATLAS_WIDTH;
  canvas.height = SIGN_ATLAS_HEIGHT;
  const context = canvas.getContext("2d");

  if (!context) {
    return SIGN;
  }

  const cellWidth = SIGN_ATLAS_WIDTH / SIGN_COLUMNS;
  const cellHeight = SIGN_ATLAS_HEIGHT / SIGN_ROWS;
  context.fillStyle = "#fff0cf";
  context.textAlign = "center";
  context.textBaseline = "middle";

  for (const [index, name] of SHOP_SIGNS.entries()) {
    const textWidth = cellWidth * SHOP_TEXT_SHARE;
    const x = (index % SIGN_COLUMNS) * cellWidth;
    const y = (Math.floor(index / SIGN_COLUMNS) + 0.5) * cellHeight;
    const serif = index === 5 || index === 15 || index === 3;
    context.font = serif ? "bold 14px Georgia, serif" : "900 13px Arial, sans-serif";
    context.fillText(name, x + textWidth / 2, y, textWidth - 7);
    drawShopBadge(context, x + (cellWidth + textWidth) / 2, y, index);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.name = "fictional-sf-shop-names";
  SIGN.map = texture;
  SIGN.emissiveMap = texture;
  SIGN.needsUpdate = true;

  return SIGN;
};

const NIGHT_EMISSIVE = 1.05;

const FACADE_NIGHT = { value: 0 };

for (const glass of [GLASS_DARK, GLASS_LIT]) {
  glass.customProgramCacheKey = () => "parcel-sky-glass-v5";
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.uFacadeNight = FACADE_NIGHT;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPaneWorld;")
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvPaneWorld = (modelMatrix * vec4(transformed,1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float uFacadeNight;\nvarying vec3 vPaneWorld;",
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
// Fine mullions subdivide long near shopfronts. A stable room tint and
// ceiling-to-sill gradient keep neighbouring night panes distinct.
// Tower strips pack a stable floor seed in the red byte (160..223).
// Project along the actual wall tangent, including diagonal street fronts.
bool office = vColor.r > 0.62 && vColor.r < 0.89;
float bay = dot(vPaneWorld.xz,vec2(0.642,0.493));
if (office) {
  vec3 face = transformDirectionByInverseViewMatrix(normal,viewMatrix);
  bay = dot(vPaneWorld.xz,vec2(face.z,-face.x))*0.54;
  diffuseColor.r = diffuseColor.g * 0.77;
}
float width = max(fwidth(bay),0.001);
float divider = smoothstep(0.008,0.028+width,abs(fract(bay)-0.5));
float paneDetail = 1.0-smoothstep(0.08,0.3,width);
float floorSeed = office ? floor(vColor.r*255.0 + 0.5) : 0.0;
float room = fract(sin(floor(bay + 0.5)*127.17 + floorSeed*17.73)*1531.73);
float paneMask = mix(1.0,0.17+0.83*divider,paneDetail);
vec3 eye = normalize(vViewPosition);
vec3 reflected = transformDirectionByInverseViewMatrix(reflect(-eye, normal), viewMatrix);
float sky = smoothstep(-0.12, 0.27, reflected.y);
// Broad sky streak, projected in reflection space so it rolls across
// adjoining panes as the taxi turns. No environment capture or extra pass.
float cloud = 1.0 - smoothstep(0.02, 0.13, abs(reflected.y - 0.22 + reflected.x * 0.19));
float edge = 1.0 - clamp(dot(eye, normal), 0.0, 1.0);
vec3 horizon = mix(vec3(0.042,0.07,0.105),vec3(0.19,0.53,0.83),sky);
horizon += vec3(0.32,0.29,0.24) * cloud * sky;
// Lit storefronts use a reserved red byte plus two normalized shop
// coordinates in the existing glass colour buffer. Keep the three bays
// aligned with the physical posts regardless of the orientation of the lot.
float shopAA = max(fwidth(vColor.b),0.012);
if (office && uFacadeNight > 0.001) {
  float occupied = smoothstep(0.62,0.74,room);
  vec3 desk = mix(vec3(0.16,0.32,0.64),vec3(0.86,0.53,0.19),fract(room*7.0));
  vec3 skyBounce = vec3(0.012,0.034,0.095)*(0.25+0.75*sky);
  totalEmissiveRadiance *= mix(1.0,0.13+0.87*smoothstep(0.15,0.5,room),paneDetail);
  totalEmissiveRadiance += uFacadeNight * (skyBounce + desk*occupied*paneDetail*0.42);
}
if (vColor.r > 0.93) {
  float shopKind = floor(vColor.r * 255.0 + 0.5) - 240.0;
  float flavour = fract(shopKind * 0.37);
  vec3 look = transformDirectionByInverseViewMatrix(eye,viewMatrix);
  vec3 outward = transformDirectionByInverseViewMatrix(normal,viewMatrix);
  float shift = dot(look.xz,vec2(outward.z,-outward.x));
  vec2 shop = vec2(vColor.g * 3.0 + 0.21*shift, vColor.b);
  float centre = abs(fract(shop.x)-0.5);
  float sill = 0.18 + flavour * 0.12;
  float stockU = shop.x * (shopKind == 5.0 ? 9.0 : 4.0);
  float stockX = abs(fract(stockU) - 0.5);
  float itemH = fract(floor(stockU)*0.732 + flavour);
  float shelf = 1.0-smoothstep(sill,sill+shopAA,shop.y);
  float silhouette;
  if (shopKind == 3.0 || shopKind == 15.0) {
    float vase = step(stockX, 0.19 + (shop.y-sill)*0.55) * step(shop.y, sill+0.13);
    float crown = length(vec2(stockX*0.24,shop.y-sill-0.14-0.07*itemH));
    silhouette = max(vase,1.0-smoothstep(0.082,0.082+shopAA,crown));
  } else if (shopKind == 11.0 || shopKind == 12.0 || shopKind == 1.0) {
    float tables = step(centre,0.28)*step(abs(shop.y-0.32),0.025);
    float stem = step(centre,0.04)*step(shop.y,0.32);
    silhouette = max(tables,stem);
    shelf *= 0.42;
  } else {
    float tall = shopKind == 5.0 ? 0.14 : 0.06;
    silhouette = step(stockX,0.39)*(1.0-smoothstep(sill+tall,sill+tall+shopAA,
      shop.y - itemH*0.1));
  }
  float entry = step(abs(vColor.g - 0.5),0.16);
  silhouette = mix(max(shelf,silhouette),0.2,entry);
  float lampY = 0.56+flavour*0.13;
  float spill = 1.0 - smoothstep(0.02,0.47,centre + abs(shop.y-lampY+0.1)*0.32);
  float lamp = 1.0-smoothstep(0.048,0.048+shopAA,
    length(vec2(centre*0.72,shop.y-lampY)));
  float cable = (1.0-smoothstep(0.004,0.004+shopAA,centre))*step(lampY+0.04,shop.y);
  float fixture = (1.0-smoothstep(0.11,0.11+shopAA,centre+abs(shop.y-lampY-0.05)*1.7))*step(lampY+0.02,shop.y);
  float shade = max(cable,fixture);
  float detail = 1.0-smoothstep(0.07,0.23,shopAA);
  float roomLight = (0.33+0.82*spill)*(1.0-0.9*max(silhouette,shade));
  totalEmissiveRadiance *= mix(1.0,roomLight,detail);
  totalEmissiveRadiance += detail * vec3(1.0,0.58,0.19)*(lamp*1.55+spill*0.14);
  diffuseColor.rgb = mix(vec3(0.09,0.17,0.24),vec3(0.28,0.14,0.06)*roomLight,detail);
  paneMask = 1.0;
  room = 0.24+flavour*0.74;
}
diffuseColor.rgb = mix(diffuseColor.rgb, horizon,
  (0.52 + edge * edge * 0.34) * (1.0 - uFacadeNight));
diffuseColor.rgb *= paneMask;
totalEmissiveRadiance *= paneMask * mix(vec3(0.44,0.53,0.66),vec3(1.0,0.91,0.78),room)
 * (0.86 + 0.14*sin(vPaneWorld.y*3.1));
`,
      );
  };
}

const FACADE = new THREE.MeshStandardMaterial({
  color: 0xff_ff_ff,
  metalness: 0,
  roughness: 0.92,
  vertexColors: true,
});

FACADE.name = "parcel-facade";

applyMaterialBreakup(FACADE, CITY_BREAKUP);

{
  const prev = FACADE.onBeforeCompile.bind(FACADE);
  const prevKey = FACADE.customProgramCacheKey.bind(FACADE);
  FACADE.customProgramCacheKey = () => `${prevKey()}|facade-sashes-v4`;
  FACADE.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    shader.uniforms.uFacadeNight = FACADE_NIGHT;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute vec2 fuv;
attribute vec4 facade;
attribute vec3 facade2;
varying vec2 vFuv;
// FLAT: facade/facade2 are per-face constants (cell metrics, seed, packed
// flag bits). A face whose vertices disagree — welded neighbours, quantized
// merges — used to INTERPOLATE them, so the mod/floor bit decode flipped per
// pixel and painted window-sized patches of salt-and-pepper static beside
// the near kit windows. Flat takes the provoking vertex: one facade per face.
flat varying vec4 vFacade;
flat varying vec3 vFacade2;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vFuv = fuv * 655.35 - vec2(0.0, ${FUV_V_BIAS.toFixed(1)});
vFacade = facade;
vFacade2 = facade2;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uFacadeNight;
varying vec2 vFuv;
flat varying vec4 vFacade;
flat varying vec3 vFacade2;
float facadeHash(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
vec4 fF = vFacade * ${FACADE_SCALE.toFixed(1)};
float fStoreys = vFacade2.x;
float fSeed = vFacade2.y;
float fFlags = vFacade2.z;
bool fBlank = mod(floor(fFlags / 8.0), 2.0) > 0.5;
bool fShop = mod(fFlags, 2.0) > 0.5;
bool fHouse = mod(floor(fFlags / 2.0), 2.0) > 0.5;
bool fShed = mod(floor(fFlags / 4.0), 2.0) > 0.5;
bool fBrick = mod(floor(fFlags / 16.0), 2.0) > 0.5;
bool fSiding = mod(floor(fFlags / 32.0), 2.0) > 0.5;
float fTower = floor(fFlags / 64.0);
float fu = vFuv.x - fF.w * 0.5;
float fv = vFuv.y;
vec3 fGlass = vec3(0.16, 0.27, 0.34);
vec3 fFrame = mix(diffuseColor.rgb, vec3(0.91, 0.87, 0.76), 0.70);
vec3 fWall = diffuseColor.rgb;
if (fBrick) {
  float course = floor(fv / 0.18);
  vec2 brickUv = vec2(vFuv.x / 0.42 + mod(course, 2.0) * 0.5, fv / 0.18);
  vec2 brick = fract(brickUv);
  vec2 aa = max(fwidth(brickUv), vec2(0.001));
  vec2 joint = 1.0 - smoothstep(vec2(0.025) - aa, vec2(0.055) + aa, brick);
  // Toon pass: per-brick tone and joints fade out once a brick is only a few
  // pixels tall — past that the hash aliases into salt-and-pepper static.
  float brickFade = 1.0 - smoothstep(0.08, 0.25, max(aa.x, aa.y));
  float variation = 1.0 + (0.10 * facadeHash(vec3(floor(brickUv), fSeed)) - 0.06) * brickFade;
  diffuseColor.rgb *= variation * (1.0 - 0.2 * brickFade * max(joint.x, joint.y));
} else if (fSiding) {
  float board = fract(fv / 0.14);
  float seam = 1.0 - smoothstep(0.035, 0.10 + fwidth(fv / 0.14), board);
  diffuseColor.rgb *= 1.0 - seam * 0.17;
}
// A restrained foundation and cornice remain legible at the distant LOD.
float fRoofY = fF.z + max(0.0, fStoreys - 1.0) * fF.x;
if (fv < 0.12) diffuseColor.rgb *= 0.72;
if (fv > fRoofY - 0.16) diffuseColor.rgb = fFrame;
else if (fv > fRoofY - 0.23) diffuseColor.rgb *= 0.66;
float fLit = 0.0;
float fOpen = 0.0;
// Upper storeys: a window per cell, centred on the wall.
if (!fBlank && fv > fF.z && fF.x > 0.2) {
  float k = floor((fv - fF.z) / fF.x);
  float sy = fract((fv - fF.z) / fF.x);
  float span = fF.w - 0.4;
  float cells = max(1.0, floor(span / fF.y + 0.35));
  float cw = span / cells;
  float uu = fu + span * 0.5;
  float ci = floor(uu / cw);
  float sx = fract(uu / cw);
  bool fits = uu > 0.0 && uu < span && cw > 0.7;
  if (k < fStoreys - 1.0 && fits) {
    float ex = min(0.075, 0.065 / cw);
    float ey = min(0.065, 0.07 / fF.x);
    float aa = max(fwidth(sx), fwidth(sy));
    vec2 opening = vec2(sx, sy);
    vec2 glassLo = vec2(0.26, 0.23);
    vec2 glassHi = vec2(0.74, 0.79);
    if (fTower > 0.5) {
      // Glass curtain wall, horizontal office ribbons, and punched stone
      // remain distinct at distance without adding facade triangles.
      glassLo = fTower < 1.5 ? vec2(0.035, 0.07)
        : fTower < 2.5 ? vec2(0.015, 0.29) : vec2(0.16, 0.19);
      glassHi = vec2(1.0) - glassLo;
      ex = fTower < 2.5 ? 0.012 : ex;
      ey = fTower < 2.5 ? 0.012 : ey;
    }
    vec2 frameLo = glassLo - vec2(ex, ey);
    vec2 frameHi = glassHi + vec2(ex, ey);
    vec2 inFrame = smoothstep(frameLo - aa, frameLo + aa, opening)
      * (1.0 - smoothstep(frameHi - aa, frameHi + aa, opening));
    vec2 inGlass = smoothstep(glassLo - aa, glassLo + aa, opening)
      * (1.0 - smoothstep(glassHi - aa, glassHi + aa, opening));
    // Toon pass: a window cell only a few pixels across draws as speckle
    // (frame, pane, glint and sash collapse into one or two noisy texels), so
    // the whole opening fades to plain wall as the cell shrinks on screen.
    float cellDetail = 1.0 - smoothstep(0.12, 0.3, aa);
    float frameMask = inFrame.x * inFrame.y * cellDetail;
    float glassMask = inGlass.x * inGlass.y * cellDetail;
    // Cool sky at the top, a dark room below. The diagonal glint and sash
    // keep a block of windows from reading as black stickers.
    float reflection = smoothstep(0.28, 0.82, sy);
    vec3 pane = mix(fGlass * 0.50, vec3(0.33, 0.48, 0.52), reflection);
    float glint = (1.0 - smoothstep(0.025, 0.07, abs(sx + sy * 0.43 - 0.78))) * 0.12;
    pane += glint;
    float sash = 1.0 - smoothstep(0.013, 0.025 + aa, abs(sy - 0.51));
    if (fTower > 0.5) sash = 0.0;
    pane = mix(pane, fFrame * 0.83, sash);
    // A reveal shadow beneath the header and a bright projecting sill.
    float reveal = 1.0 - smoothstep(0.73, 0.78, sy);
    pane *= 0.67 + 0.33 * reveal;
    diffuseColor.rgb = mix(diffuseColor.rgb, fFrame, frameMask);
    diffuseColor.rgb = mix(diffuseColor.rgb, pane, glassMask);
    float sillShadow = step(frameLo.x, sx) * step(sx, frameHi.x)
      * step(frameLo.y - 0.045, sy) * step(sy, frameLo.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, fWall * 0.65, sillShadow * cellDetail * (1.0 - frameMask));
    fOpen = glassMask * (1.0 - sash);
    float onBuilding = step(0.34, fSeed / 255.0);
    fLit = onBuilding * step(0.62, facadeHash(vec3(ci, k, fSeed)));
  }
}
// Ground floor.
if (!fBlank && fv < fF.z) {
  float fHalf = fF.w * 0.5;
  if (fShop && fv > 0.12 && fv < fF.z - 0.42 && abs(fu) < fHalf - 0.25) {
    float shopPitch = max(0.7, fF.w / max(2.0, floor(fF.w / 1.25)));
    float shopU = fract((fu + fHalf) / shopPitch);
    float mullion = step(0.045, shopU) * step(shopU, 0.955);
    diffuseColor.rgb = mix(fFrame * 0.52, fGlass * (0.55 + fv * 0.3), mullion);
    fOpen = mullion;
    float bayId = floor((fu+fHalf)/shopPitch);
    float display = facadeHash(vec3(bayId, 0.0, fSeed));
    fLit = step(0.25, fSeed / 255.0) * (0.36+0.57*display) * smoothstep(0.16,1.1,fv);
  } else if (fShop && fv >= fF.z - 0.42 && fv < fF.z - 0.1 && abs(fu) < fHalf - 0.2) {
    diffuseColor.rgb = diffuseColor.rgb * 0.55;
  } else if (fHouse && fHalf > 1.2) {
    float garageW = min(1.5, fHalf * 0.9);
    if (abs(fu - 0.45) < garageW * 0.5 && fv < 1.35) {
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.56, 0.58), 0.8);
      if (abs(fract(fv / 0.34) - 0.5) < 0.06) diffuseColor.rgb *= 0.85;
    } else if (abs(fu + garageW * 0.5 + 0.6) < 0.27 && fv < 1.15) {
      diffuseColor.rgb = diffuseColor.rgb * 0.35;
    }
  } else if (fShed && abs(fu) < min(0.85, fHalf * 0.6) && fv < min(1.45, fF.z - 0.2)) {
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.44, 0.47), 0.85);
  }
}
// Soft ambient occlusion below the eaves and where the ground meets
// the facade. Keep the emissive window mask independent of wall shade.
float fBase = smoothstep(0.0, 1.65, fv);
float fEave = smoothstep(0.14, 0.58, fRoofY - fv);
diffuseColor.rgb *= mix(vec3(0.63,0.70,0.80), vec3(1.0), fBase);
diffuseColor.rgb *= 1.0 - 0.15 * (1.0 - fEave) * step(0.16, fRoofY - fv);
vec3 fEmit = vec3(1.0, 0.78, 0.47) * (0.95 * uFacadeNight * fLit * fOpen);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
totalEmissiveRadiance += fEmit;`,
      );
  };
}

/** Lamp factor 0 (day) .. 1 (night) — window glow tracks it. */
export const setParcelNight = (night: number, elapsed = 0) => {
  signClock.value = elapsed;
  GLASS_LIT.emissiveIntensity = NIGHT_EMISSIVE * Math.max(0, Math.min(1, night));
  FACADE_NIGHT.value = Math.max(0, Math.min(1, night));
  SIGN.emissiveIntensity = 0.14 + FACADE_NIGHT.value * 0.61;
};

export const materialFor = (mat: ParcelMaterial) => {
  switch (mat) {
    case "wall": {
      return WALL;
    }

    case "glassLit": {
      return GLASS_LIT;
    }

    case "glassDark": {
      return GLASS_DARK;
    }

    case "facade": {
      return FACADE;
    }

    case "sign": {
      return signMaterial();
    }

    default: {
      return WALL;
    }
  }
};

export interface ParcelChunk {
  readonly cx: number;
  readonly cz: number;
  readonly radius: number;
  readonly dist: number;
  readonly group: THREE.Group;
}

export interface ParcelBuild {
  readonly chunks: readonly ParcelChunk[];
  readonly stats: ParcelGeoStats;
  /** Cars on the surface lots — punt-able bodies like the kerb parking. */
  readonly parkedCars: readonly ParkedSpec[];
}

export interface ParcelBands {
  readonly imposter: number;
  readonly midImposter: number;
  readonly detail: number;
}

/** Device-class near detail; the streamer separately selects distant shader walls. */
export const parcelDetailLevel: () => DetailLevel = () => {
  if (typeof window === "undefined") {
    return 2;
  }

  return isCoarsePointer() ? 1 : 2;
};

export const parcelGeometryOf = (g: ParcelGeo) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    "position",
    new THREE.BufferAttribute(g.position, 3, g.encoding === "quantized"),
  );
  geo.setAttribute("normal", new THREE.BufferAttribute(g.normal, 3, true));
  geo.setAttribute("color", new THREE.BufferAttribute(g.color, 3, true));
  geo.setIndex(new THREE.BufferAttribute(g.index, 1));

  if (g.fuv && g.facade && g.facade2) {
    geo.setAttribute("fuv", new THREE.BufferAttribute(g.fuv, 2, true));
    geo.setAttribute("facade", new THREE.BufferAttribute(g.facade, 4, true));
    geo.setAttribute("facade2", new THREE.BufferAttribute(g.facade2, 3, false));
  }

  if (g.uv) {
    geo.setAttribute("uv", new THREE.BufferAttribute(g.uv, 2, true));
  }

  geo.computeBoundingSphere();

  return geo;
};

/** Both static and streamed callers restore the same quantized coordinate frame. */
export const parcelMeshOf = (g: ParcelGeo) => {
  const mesh = new THREE.Mesh(parcelGeometryOf(g), materialFor(g.mat));

  if (g.encoding === "quantized") {
    mesh.position.set(...g.origin);
    mesh.scale.setScalar(g.scale);
  }

  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;

  return mesh;
};

const CAR_HALF_LEN = 1.4;
const CAR_HALF_W = 0.8;
const BAY_PITCH = 2.2;

const cellX = (x: number) => Math.floor((x + WORLD_HALF_X) / ROAD_TILE);
const cellZ = (z: number) => Math.floor((z + WORLD_HALF_Z) / ROAD_TILE);

class BuildingIndex {
  private readonly cells = new Map<number, ParcelPlan[]>();
  constructor(plans: readonly ParcelPlan[]) {
    for (const p of plans) {
      const r = Math.hypot(p.obb.halfA, p.obb.halfB) + 1;

      for (let gx = cellX(p.obb.cx - r); gx <= cellX(p.obb.cx + r); gx += 1) {
        for (let gz = cellZ(p.obb.cz - r); gz <= cellZ(p.obb.cz + r); gz += 1) {
          const k = gx * 1024 + gz;
          const arr = this.cells.get(k);

          if (arr) {
            arr.push(p);
          } else {
            this.cells.set(k, [p]);
          }
        }
      }
    }
  }
  inside(x: number, z: number, pad: number) {
    for (const p of this.cells.get(cellX(x) * 1024 + cellZ(z)) ?? []) {
      const dx = x - p.obb.cx;
      const dz = z - p.obb.cz;
      const a = dx * p.obb.ex + dz * p.obb.ez;
      const b = -dx * p.obb.ez + dz * p.obb.ex;

      if (Math.abs(a) < p.obb.halfA + pad && Math.abs(b) < p.obb.halfB + pad) {
        return true;
      }
    }

    return false;
  }
}

export const parkOnLots = (lots: readonly ParcelLot[], plans: readonly ParcelPlan[]) => {
  const out: ParkedSpec[] = [];
  const buildings = new BuildingIndex(plans);

  for (const lot of lots) {
    // oxlint-disable-next-line no-bitwise -- decorrelates the lot's parking stream from its building seed
    const rng = new Rng(lot.seed ^ 0x51_ed);
    const o = lot.obb;
    const long = o.halfA >= o.halfB;
    const lx = long ? o.ex : -o.ez;
    const lz = long ? o.ez : o.ex;
    const sx = long ? -o.ez : o.ex;
    const sz = long ? o.ex : o.ez;
    const halfL = long ? o.halfA : o.halfB;
    const halfS = long ? o.halfB : o.halfA;

    const clear = (x: number, z: number, r: number) => {
      if (!pointInRing(lot.ring, lot.n, x, z)) {
        return false;
      }

      if (distToRing(lot.ring, lot.n, x, z) < r) {
        return false;
      }

      if (buildings.inside(x, z, CAR_HALF_LEN)) {
        return false;
      }

      for (const p of lot.pillars) {
        if (Math.hypot(p.x - x, p.z - z) < p.half + CAR_HALF_LEN + 0.4) {
          return false;
        }
      }

      return true;
    };

    const place = (x: number, z: number, nx: number, nz: number, r: number) => {
      if (!clear(x, z, r) || !rng.chance(0.78)) {
        return;
      }

      out.push({
        model: rng.pick(TRAFFIC_CARS),
        x: x + rng.range(-0.1, 0.1),
        yaw: Math.atan2(nx, nz) + rng.range(-0.05, 0.05),
        z: z + rng.range(-0.1, 0.1),
      });
    };

    if (halfS * 2 >= 3.4) {
      const rows: number[] = halfS * 2 >= 5.6 ? [-1, 1] : [-1];

      for (const side of rows) {
        const b = side * (halfS - 0.5 - CAR_HALF_LEN);

        for (let a = -halfL + 1.2 + BAY_PITCH / 2; a <= halfL - 1.2; a += BAY_PITCH) {
          place(
            o.cx + lx * a + sx * b,
            o.cz + lz * a + sz * b,
            sx * side,
            sz * side,
            CAR_HALF_W + 0.2,
          );
        }
      }
    } else if (halfS * 2 >= 2) {
      for (let a = -halfL + CAR_HALF_LEN + 0.6; a <= halfL - CAR_HALF_LEN - 0.6; a += 3.4) {
        place(o.cx + lx * a, o.cz + lz * a, lx, lz, CAR_HALF_W + 0.1);
      }
    }
  }

  return out;
};

/**
 * Meshes for the plan, grouped per stream tile and cull band so the caller
 * can hand them to the chunk streamer as-is.
 */
export const buildParcelFabric = async (
  plans: readonly ParcelPlan[],
  lots: readonly ParcelLot[],
  bands: ParcelBands,
  detail: DetailLevel,
  onBreathe?: () => Promise<void>,
) => {
  const { geos, stats } = await buildParcelGeometry(plans, detail, onBreathe, lots);
  const detailDist = bands.detail * liveQuality().detailScale;
  const groups = new Map<string, ParcelChunk>();

  for (const g of geos) {
    const dist = tierDistance(g.tier, bands.imposter, bands.midImposter, detailDist);
    const key = `${g.cx},${g.cz},${dist}`;
    let chunk = groups.get(key);

    if (!chunk) {
      chunk = { cx: g.cx, cz: g.cz, dist, group: new THREE.Group(), radius: g.radius };
      chunk.group.name = `parcels-${g.tier}`;
      groups.set(key, chunk);
    }

    const mesh = parcelMeshOf(g);
    mesh.name = `parcel-${g.tier}-${g.mat}`;
    mesh.castShadow = g.tier !== "detail" && (g.mat === "wall" || g.mat === "facade");
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    chunk.group.add(mesh);
  }

  return { chunks: [...groups.values()], parkedCars: parkOnLots(lots, plans), stats };
};
