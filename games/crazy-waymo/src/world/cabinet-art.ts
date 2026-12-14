import * as THREE from "three";

const panelArt = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Cabinet artwork requires a 2D canvas");
  }

  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  const circle = (color: string, x: number, y: number, r: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  rect("#284761", 0, 0, 128, 160);
  rect("#ffebbc", 4, 4, 120, 152);
  rect("#75cee0", 8, 8, 112, 144);
  circle("#ffe499", 82, 55, 27);
  rect("#ffe9b9", 8, 83, 112, 13);
  rect("#268692", 8, 96, 112, 56);

  for (let i = 0; i < 8; i += 1) {
    rect("#72ded4", 12 + ((i * 29) % 75), 101 + i * 6, 22, 2);
  }

  const red = "#cb5036";

  for (const x of [32, 87]) {
    rect(red, x, 37, 7, 68);
    rect(red, x + 10, 37, 6, 68);

    for (let i = 0; i < 5; i += 1) {
      rect(red, x, 39 + i * 10, 16, 3);
    }
  }

  rect(red, 8, 87, 112, 6);

  for (let i = 8; i < 120; i += 1) {
    const y = 72 - 31 * ((i - 68) / 28) ** 2;
    rect(red, i, Math.max(39, y), 1, 3);

    if (i % 6 === 0) {
      rect(red, i, Math.max(39, y), 1, 87 - Math.max(39, y));
    }
  }

  for (let i = 0; i < 6; i += 1) {
    rect("#31516a", 17, 17 + i * 4, 33, 2);
  }

  for (const x of [8, 120]) {
    for (const y of [8, 152]) {
      circle("#b9b9a1", x, y, 2);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;

  return map;
};

export const cabinetPanels = (placements: readonly THREE.Matrix4[]) => {
  const map = panelArt();

  const mat = new THREE.MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: 0xff_ff_ff,
    emissiveIntensity: 0.27,
    roughness: 0.63,
  });

  const panels = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.061, 1.325, 0.621).translate(0, 0.66, 0),
    mat,
    placements.length,
  );

  panels.name = "painted-utility-cabinets";

  for (const [index, matrix] of placements.entries()) {
    panels.setMatrixAt(index, matrix);
  }

  return panels;
};
