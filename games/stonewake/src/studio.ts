import { watchContextLoss } from "@repo/embed";
import * as T from "three";

/** A plain lit stage for the Animation Lab, without the arena. */
export const openStudio = () => {
  const canvas = document.querySelector<HTMLCanvasElement>("#world");

  if (!canvas) {
    throw new Error("Missing arena canvas");
  }

  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  watchContextLoss(canvas);
  const studio = new T.Scene();
  studio.background = new T.Color(0x07_0e_1c);
  const softbox = new T.DirectionalLight(0xff_ea_dd, 2.55);
  softbox.position.set(3, 5, 4);
  studio.add(softbox, new T.HemisphereLight(0xee_f5_ff, 0xc1_8f_ba, 1.22));

  const stage = new T.Mesh(
    new T.CylinderGeometry(1.23, 1.28, 0.07, 72),
    new T.MeshStandardMaterial({ color: 0x8a_90_a4, roughness: 0.8 }),
  );

  const rim = new T.Mesh(
    new T.RingGeometry(1.185, 1.193, 90).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xff_ee_d3 }),
  );

  stage.position.y = -0.045;
  studio.add(stage, rim);

  return {
    renderer,
    studio,
    tint: (hex: number) => {
      rim.material.color.setHex(hex);
    },
  };
};
