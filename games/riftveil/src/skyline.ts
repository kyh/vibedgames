import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const { cos, sin, PI, random } = Math;
const bob = 0.42;
const spireCount = 16;
const copy = (template: T.BufferGeometry) => new T.BufferGeometry().copy(template);

const driftingShards = (scene: T.Scene, rock: T.MeshStandardMaterial) => {
  const rubble = new T.IcosahedronGeometry(1, 1);
  const vertices = rubble.getAttribute("position");
  const point = new T.Vector3();
  let radius = 0;

  for (let i = 0; i < vertices.count; i += 1) {
    point.fromBufferAttribute(vertices, i);
    point.multiplyScalar(0.84 + 0.31 * sin(point.x * 4 + point.z * 7 + point.y * 9));
    vertices.setXYZ(i, point.x, point.y, point.z);
    radius = Math.max(radius, point.length());
  }

  rubble.computeVertexNormals();
  const shards = new T.InstancedMesh(rubble, rock, 70);
  shards.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const bounds = new T.Sphere();
  const matrix = new T.Matrix4();
  const orientation = new T.Quaternion();

  const poses = Array.from({ length: shards.count }, (_, i) => {
    const angle = i * 2.4;
    const distance = 32 + random() * 19;
    const height = random() * 17;
    const size = 0.12 + random() ** 4 * 2.75;
    const position = new T.Vector3(sin(angle) * distance, height, cos(angle) * distance);
    const rotation = new T.Euler(random() * 2, random() * 3, random());
    const scale = new T.Vector3(size, size * 2.1, size);
    bounds.union(new T.Sphere(position, radius * scale.y + bob));
    shards.setMatrixAt(i, matrix.compose(position, orientation.setFromEuler(rotation), scale));

    return { position, rotation, scale, height };
  });

  shards.boundingSphere = bounds;
  scene.add(shards);

  return (time: number, dt: number) => {
    if (dt === 0) {
      return;
    }

    for (const [i, { position, rotation, scale, height }] of poses.entries()) {
      position.y = height + sin(time + i) * bob;
      rotation.y += dt * 0.14;
      shards.setMatrixAt(i, matrix.compose(position, orientation.setFromEuler(rotation), scale));
    }

    shards.instanceMatrix.needsUpdate = true;
  };
};

const gild = (geometry: T.BufferGeometry, tint: number) => {
  const { count } = geometry.getAttribute("position");
  const colors = new T.BufferAttribute(new Float32Array(count * 3), 3);
  const color = new T.Color(tint);

  for (let i = 0; i < count; i += 1) {
    colors.setXYZ(i, color.r, color.g, color.b);
  }

  if (!geometry.index) {
    geometry.setIndex(Array.from({ length: count }, (_, i) => i));
  }

  return geometry.setAttribute("color", colors);
};

const finialGlows = (tex: T.Texture) => {
  const glow = new T.MeshBasicMaterial({
    map: tex,
    color: 0xff_ad_53,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });

  glow.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `
      vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
      mvPosition.xy += position.xy;
      gl_Position = projectionMatrix * mvPosition;`,
    );
  };

  return new T.InstancedMesh(new T.PlaneGeometry(3, 3), glow, spireCount);
};

export const skyline = (scene: T.Scene, rock: T.MeshStandardMaterial, tex: T.Texture) => {
  const drift = driftingShards(scene, rock);
  const stone: T.BufferGeometry[] = [];
  const gold: T.BufferGeometry[] = [];
  const glows = finialGlows(tex);
  const band = gild(new T.CylinderGeometry(1.07, 1.07, 0.09, 10), 0xae_86_55);
  const finial = gild(new T.OctahedronGeometry(0.46).scale(1, 1.8, 1), 0xff_e7_ac);
  const fin = new T.BoxGeometry(0.19, 5, 0.44);
  const ornament = gild(new T.TorusGeometry(0.53, 0.048, 5, 4), 0xc2_9e_68);
  const trim = gild(new T.BoxGeometry(0.045, 1, 0.065), 0xbd_97_61);

  for (let i = 0; i < spireCount; i += 1) {
    const angle = ((i + 0.5) * 2 * PI) / spireCount;
    const distance = 24 + random() * 6;
    const h = 3 + random() * 6;
    const tilt = (random() - 0.5) * 0.32;

    const base = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(0, angle, tilt))
      .setPosition(sin(angle) * distance, 0, cos(angle) * distance);

    stone.push(
      new T.CylinderGeometry(0.67, 2.3, h + 9, 10).translate(0, (h - 9) / 2, 0).applyMatrix4(base),
    );

    for (const side of [-1, 1]) {
      stone.push(
        copy(fin)
          .rotateZ(side * -0.14)
          .translate(side * 0.91, h - 1, 0)
          .applyMatrix4(base),
      );
    }

    for (const y of [h - 1, h - 0.7, h]) {
      gold.push(copy(band).translate(0, y, 0).applyMatrix4(base));
    }

    gold.push(
      copy(finial)
        .translate(0, h + 1, 0)
        .applyMatrix4(base),
      copy(ornament)
        .translate(0, h - 1.94, -1.02)
        .applyMatrix4(base),
      copy(trim)
        .scale(1, h + 1, 1)
        .rotateX(0.095)
        .translate(0, (h - 5) / 2, -1.2)
        .applyMatrix4(base),
    );
    glows.setMatrixAt(i, new T.Matrix4().makeTranslation(0, h + 1, 0).premultiply(base));
  }

  scene.add(
    new T.Mesh(mergeGeometries(stone), rock),
    new T.Mesh(
      mergeGeometries(gold),
      new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
    ),
    glows,
  );

  return drift;
};
