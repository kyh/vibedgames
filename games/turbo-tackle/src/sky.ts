import {
  BackSide,
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  SphereGeometry,
  SRGBColorSpace,
} from "three";

export const makeSky = () => {
  const sky = document.createElement("canvas");
  const width = 2048;
  const height = width / 2;
  sky.width = width;
  sky.height = height;
  const c = sky.getContext("2d");

  if (!c) {
    throw new Error("The panorama needs a canvas.");
  }

  let seed = 773;

  const random = () => {
    seed = (seed * 16_807) % 2_147_483_647;

    return seed / 2_147_483_647;
  };

  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));

    if (x + w > width) {
      c.fillRect(Math.floor(x) - width, Math.floor(y), Math.ceil(w), Math.ceil(h));
    }
  };

  const gradient = c.createLinearGradient(0, 240, 0, 512);
  gradient.addColorStop(0, "#3659b1");
  gradient.addColorStop(0.42, "#5096db");
  gradient.addColorStop(0.72, "#97d4f6");
  gradient.addColorStop(0.94, "#ffe8cc");
  gradient.addColorStop(1, "#ffdb9b");
  c.fillStyle = gradient;
  c.fillRect(0, 0, width, height);

  for (let i = 0; i < 42; i += 1) {
    const left = Math.floor(random() * width);
    const y = Math.floor(310 + random() * 151);
    const size = 0.3 + random() * 1.3;
    const base = y > 405 ? "#cad8ec" : "#aac9e9";
    const shadows: [number, number, number, number][] = [];
    rect(left, y, 104 * size, 3, "#fff9ed");

    for (let j = 0; j < 8; j += 1) {
      const xx = left + (12 + j * 9) * size;
      const h = Math.floor((1 - Math.abs(j - 4) / 5) * (10 + 15 * random()) * size);
      const w = (17 + 9 * random()) * size;
      rect(xx, y - h, w, h, "#fffcf8");
      const shade = Math.floor(h * 0.52);
      shadows.push([xx + 2, y - shade, w - 3, shade + 1]);
    }

    for (const layer of shadows) {
      rect(...layer, base);
    }

    rect(left + 20 * size, y, 74 * size, 2, base);
    rect(left + 48 * size, y + 6, 85 * size, 2, "#fff8ebc0");
  }

  const halo = c.createRadialGradient(916, 379, 14, 916, 379, 113);
  halo.addColorStop(0, "#fffbd6ff");
  halo.addColorStop(0.25, "#fff7bd9a");
  halo.addColorStop(0.58, "#ffe2b93b");
  halo.addColorStop(1, "#ffcf9900");
  c.fillStyle = halo;
  c.fillRect(803, 266, 226, 226);

  for (let y = -17; y <= 17; y += 1) {
    const half = Math.round(Math.sqrt(17 ** 2 - y ** 2));
    rect(916 - half, 379 + y, 2 * half, 1, "#fffee9");
  }

  rect(858, 376, 112, 1, "#ffffed60");
  rect(870, 382, 96, 2, "#fffbe94a");
  const map = new CanvasTexture(sky);
  map.colorSpace = SRGBColorSpace;
  map.magFilter = NearestFilter;

  const mesh = new Mesh(
    new SphereGeometry(900, 64, 32),
    new MeshBasicMaterial({ depthWrite: false, map, side: BackSide }),
  );

  mesh.renderOrder = -10;

  return mesh;
};
