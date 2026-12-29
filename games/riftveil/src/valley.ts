import * as T from "three";

const { sin, cos, PI, max } = Math;
const tau = 2 * PI;
const branch = new T.CylinderGeometry(0.58, 1, 1, 6).toNonIndexed();
const cube = new T.BoxGeometry().toNonIndexed();
const crown = new T.IcosahedronGeometry(1);
const rock = new T.DodecahedronGeometry(1);

const paint = (random: () => number) => {
  const colors: number[] = [];
  const positions: number[] = [];
  const up = new T.Vector3();
  const p = new T.Vector3();
  const spin = new T.Euler();
  const matrix = new T.Matrix4();
  const tint = new T.Color();
  const color = new T.Color();

  const add = (
    geometry: T.BufferGeometry,
    hex: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    yaw = 0,
    tilt = 0,
  ) => {
    const vertices = geometry.getAttribute("position");
    const normals = geometry.getAttribute("normal");
    matrix.makeRotationFromEuler(spin.set(0, yaw, tilt, "YXZ"));
    tint.setHex(hex);

    for (let i = 0; i < vertices.count; i += 1) {
      p.fromBufferAttribute(vertices, i);

      if (i % 3 === 0) {
        up.fromBufferAttribute(normals, i).applyMatrix4(matrix);
        const sun = 0.31 * up.x + 0.82 * up.y - 0.24 * up.z;
        const light = 0.61 + (sun > 0.29 ? 0.34 : 0) + 0.25 * sun + 0.19 * random();
        color.copy(tint).multiplyScalar(light);
        color.b += max(0, 1 - light) * 0.056;
      }

      const shade = geometry === crown ? 0.84 + p.y * 0.33 : 1;
      p.set(p.x * sx, p.y * sy, p.z * sz).applyMatrix4(matrix);
      positions.push(x + p.x, y + p.y, z + p.z);
      colors.push(color.r * shade, color.g * shade, color.b * shade);
    }
  };

  const build = (material: T.Material) => {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));

    return new T.Mesh(geometry, material);
  };

  return { add, build };
};

type Place = ReturnType<typeof paint>["add"];

const peaks = (material: T.Material, random: () => number) => {
  const points: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const light = new T.Color(0x76_88_94);
  const snow = new T.Color(0xe4_e3_d9);
  const color = new T.Color();
  const sections = 512;
  const levels = 9;

  for (let i = 0; i < sections; i += 1) {
    const theta = (tau * i) / sections;

    const peak =
      23 + 7 * cos(theta * 10) + 3.21 * sin(theta * 21) + 1.59 * sin(theta * 34) + random() * 1.89;

    const hardEdge = random() * 3;
    const sunlight = 0.7 + 0.42 * sin(theta * 17) + random() * 0.23;

    for (let j = 0; j < levels; j += 1) {
      const p = j / (levels - 1);
      const distance = 66 + p * 34 + hardEdge + random() * 1.63;
      const y = peak * p + random() * 1.6;
      points.push(sin(theta) * distance, y, cos(theta) * distance);
      color
        .lerpColors(light, snow, T.MathUtils.smoothstep(y + random() * 4, 27, 30))
        .multiplyScalar(sunlight);
      colors.push(color.r, color.g, color.b);

      if (j > 0) {
        const index = i * levels + j;
        const next = ((i + 1) % sections) * levels + j;
        indices.push(index - 1, index, next, next, next - 1, index - 1);
      }
    }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);

  return new T.Mesh(geo, material);
};

const hills = (place: Place, random: () => number) => {
  for (let i = 0; i < 75; i += 1) {
    const a = (i * tau) / 75;
    const x = sin(a) * 70;
    const z = cos(a) * 70;
    place(crown, 0x4b_88_64, x, -8, z, 24, 13 + 12 * random(), 18, a);
  }

  for (let i = 0; i < 148; i += 1) {
    const a = (i * tau) / 148;
    const d = 49 + 6 * cos(5 * a);
    const h = 5 + 3 * sin(a * 7) + 1.5 * random() + 1.5 * cos(a * 9);
    const x = sin(a) * d;
    const z = cos(a) * d;
    place(rock, 0xdf_bb_92, x, -6, z, 6.8, h + 7, 6, a, random() * 0.25);
    place(crown, 0x76_b3_50, x, h * 0.87 - 0.74, z, 7, 1.44, 6, a);
    place(crown, 0x56_97_46, x * 0.8, -4.8, z * 0.8, 9, 5 + random() * 3, 11, a);
  }

  for (let i = 0; i < 58; i += 1) {
    const a = (i * tau) / 58;
    place(crown, 0x70_a6_48, 26 * sin(a), -3.6, 26 * cos(a), 8, 3 + random() * 1.6, 8, a);
  }
};

const grove = (place: Place, random: () => number) => {
  const tree = (x: number, z: number, s: number, pink: boolean, poplar: boolean) => {
    place(branch, 0x66_3e_30, x, 0.57 * s, z, 0.31 * s, 5.86 * s, 0.31 * s, x, 0.055);

    const leaves = (px: number, py: number, pz: number, rx: number, ry: number, rz: number) => {
      const light = random() < 0.47;
      const green = light ? 0x87_b2_44 : 0x47_8c_50;
      const blossom = light ? 0xff_c6_d3 : 0xed_a0_bc;
      place(crown, pink ? blossom : green, px, py, pz, rx, ry, rz, random() * tau, random() - 0.5);
    };

    if (poplar) {
      for (let i = 0; i < 12; i += 1) {
        leaves(
          x + s * (random() - 0.5),
          s * (2.4 + i * 0.37),
          z + s * (random() - 0.5),
          s * 0.8,
          s * 1.5,
          s * 0.8,
        );
      }

      return;
    }

    for (let i = 0; i < 7; i += 1) {
      const a = i * 2.4;
      const side = s * (1.12 + random() * 0.65);
      const x1 = x + side * sin(a);
      const z1 = z + side * cos(a);
      const y1 = s * (3.51 + random());
      place(
        branch,
        0x5a_3c_2c,
        (x1 + x) * 0.5,
        s * 2.51,
        (z1 + z) * 0.5,
        0.15 * s,
        s * 2.58,
        0.15 * s,
        a + PI * 0.5,
        0.61,
      );
      leaves(x1, y1, z1, 1.4 * s, 1.15 * s, 1.34 * s);

      for (let j = 0; j < 7; j += 1) {
        const size = (0.44 + random() * 0.57) * s;
        leaves(
          x1 + (random() - 0.5) * s * 2.69,
          y1 + (random() - 0.28) * 1.63 * s,
          z1 + (random() - 0.5) * s * 2.69,
          size,
          size,
          size,
        );
      }
    }

    leaves(x, s * 4.74, z, s * 1.91, s * 1.6, s * 1.79);
  };

  for (let i = 0; i < 49; i += 1) {
    const a = (i * tau) / 49 + 0.054 * random();
    const d = 24 + random() * 10;
    const s = 0.74 + random() * 0.68;
    const inFrontOfMill = cos(a) < 0 && Math.abs(d * sin(a) - 4) < 5.7;
    tree(d * sin(a), d * cos(a), inFrontOfMill ? s * 0.52 : s, i % 6 === 4, i % 4 === 0);
  }

  for (let i = 0; i < 220; i += 1) {
    const d = 21 + random() * 5;
    const a = i * 2.4;
    const s = 0.42 + random() * 0.83;
    place(
      crown,
      i % 3 === 2 ? 0x49_8d_48 : 0x76_a4_32,
      d * sin(a),
      0.13,
      d * cos(a),
      s * 1.27,
      s,
      s,
      a,
    );
  }

  for (let i = 0; i < 74; i += 1) {
    const d = 47 + random() * 6;
    const a = i * 2.4;
    const height = 3.65 + 3 * sin(a * 7) + 1.5 * cos(a * 9);
    const s = 1.22 + random() * 2.2;
    place(crown, 0x4d_85_57, d * sin(a), height + s, d * cos(a), s, s * 1.53, s, a);
  }
};

const ruins = (place: Place, random: () => number) => {
  const limestone = 0xdd_ba_90;
  const cap = 0xf3_d4_99;
  const stone = 0xb7_8c_6a;
  const wood = 0x87_4d_28;
  const arch = new T.CylinderGeometry(1, 1, 1, 10).toNonIndexed();

  for (let j = 0; j < 3; j += 1) {
    const yaw = j * 2.17 + 0.5;
    const d = 35;

    for (let i = -4; i < 5; i += 1) {
      const x = i * 5.5;
      const dx = x * cos(yaw) - d * sin(yaw);
      const dz = -x * sin(yaw) - d * cos(yaw);
      place(cube, stone, dx, 2.67, dz, 1.5, 9, 2, yaw);
      place(cube, cap, dx, 6.95, dz, 1.95, 0.39, 2.26, yaw);

      if (i === 4) {
        continue;
      }

      for (let k = 0; k < 10; k += 1) {
        const angle = ((k + 0.5) * PI) / 10;
        const t = 2.75 + cos(angle) * 2.43;
        place(
          cube,
          k % 3 === 0 ? cap : limestone,
          dx + t * cos(yaw),
          7.18 + sin(angle) * 2.43,
          dz - t * sin(yaw),
          1.05,
          0.8,
          1.9,
          yaw,
          angle,
        );
      }

      place(cube, stone, dx + 2.75 * cos(yaw), 10.41, dz - 2.75 * sin(yaw), 5.5, 1.1, 1.96, yaw);
      place(cube, cap, dx + 2.75 * cos(yaw), 11, dz - 2.75 * sin(yaw), 5.5, 0.19, 2.24, yaw);
    }
  }

  for (let i = 0; i < 68; i += 1) {
    const a = (i * tau) / 68;
    const d = 20;

    if (i % 8 < 5) {
      place(
        cube,
        wood,
        d * sin(a),
        0.49,
        d * cos(a),
        0.19,
        1.36 + 0.23 * random(),
        0.19,
        a,
        0.14 * (random() - 0.5),
      );

      if (i % 8 < 4) {
        const b = a + PI / 68;

        for (const y of [0.43, 0.89]) {
          place(cube, wood, d * sin(b), y, d * cos(b), 2.02, 0.16, 0.1, b);
        }
      }
    } else {
      for (let j = 0; j < 3; j += 1) {
        const t = a + 0.06 * random();
        place(
          rock,
          limestone,
          d * sin(t),
          -0.25,
          d * cos(t),
          1.1,
          0.42 + random() * 0.94,
          1.2,
          t,
          0.31 * random(),
        );
      }
    }
  }

  place(branch, 0xf0_d6_a3, 4.5, 4.4, -37, 3.35, 13, 3.35);
  place(arch, 0x78_46_34, 4.5, 10.58, -37, 2.65, 0.63, 2.65);
  place(new T.ConeGeometry(2.9, 5.5, 10).toNonIndexed(), 0xa7_46_2e, 4.5, 13.6, -37, 1, 1, 1);

  for (const x of [3.38, 5.62]) {
    place(cube, 0x44_31_38, x, 6.5, -34.76, 0.62, 1.44, 0.34);
  }
};

const windmill = (material: T.Material, random: () => number) => {
  const { add, build } = paint(random);
  const wood = 0x71_3d_23;
  add(rock, 0xa2_64_35, 0, 0, 0.21, 0.79, 0.79, 0.58);

  for (let i = 0; i < 4; i += 1) {
    const angle = i * PI * 0.5;

    const radial = (d: number, offset: number, w: number, h: number, color: number) => {
      add(
        cube,
        color,
        offset * cos(angle) - d * sin(angle),
        d * cos(angle) + offset * sin(angle),
        0,
        w,
        h,
        0.15,
        0,
        angle,
      );
    };

    radial(4, 0, 0.21, 8, wood);
    radial(5.2, 0.72, 1.34, 5.45, 0xf7_e3_b6);
    radial(5.2, 1.39, 0.15, 5.57, wood);

    for (let j = 0; j < 6; j += 1) {
      radial(2.51 + 1.07 * j, 0.7, 1.54, 0.094, wood);
    }
  }

  const sails = build(material);
  sails.position.set(4.5, 9.24, -33.85);

  return sails;
};

const sky = (scene: T.Scene) => {
  const clock = { value: 0 };
  const night = { value: 0 };

  const dome = new T.Mesh(
    new T.SphereGeometry(146, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { clock, night },
      vertexShader: `varying vec3 dir;
    void main(){
      dir = position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `
    varying vec3 dir;
    uniform float clock,night;
    float hash(vec2 p){return fract(sin(dot(p,vec2(31.4,93.7)))*4523.4);}
    float noise(vec2 q){
      vec2 a=floor(q),b=fract(q);
      b=b*b*(3.-2.*b);
      return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
    }
    void main(){
      vec3 d=normalize(dir);
      vec2 plane=d.xz/(.21+max(.0,d.y));
      float height=smoothstep(.04,.57,d.y);
      vec3 blue=mix(vec3(.59,.82,.88),vec3(.091,.39,.78),height);
      vec3 navy=mix(vec3(.094,.17,.36),vec3(.008,.019,.093),height);
      vec3 color=mix(blue,navy,night);
      float stars=hash(floor(plane*113.));
      color+=step(.999,stars)*height*night;
      vec2 p=plane*2.3+vec2(clock*.009,.0);
      float wisps=noise(p)*.61+noise(p*2.5)*.23+noise(p*6.7)*.12+noise(p*12.)*.04;
      vec3 cloud=mix(vec3(.69,.82,.95),vec3(1.,.96,.85),smoothstep(.57,.64,wisps));
      cloud*=mix(vec3(1.),vec3(.145,.24,.45),night);
      color=mix(color,cloud,smoothstep(.51,.54,wisps)*smoothstep(.055,.26,d.y));
      float sun=distance(d,normalize(vec3(.48,.44,-1.)));
      color+=mix(vec3(1.,.78,.43),vec3(.58,.81,1.),night)*(.69*(1.-smoothstep(.054,.058,sun))+.29*exp(-4.1*sun));
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );

  dome.renderOrder = 20;
  scene.add(dome);

  return (camera: T.Camera, time: number, shade: number) => {
    clock.value = time;
    night.value = shade;
    dome.position.copy(camera.position);
  };
};

export const valley = (scene: T.Scene, random: () => number) => {
  const tint = new T.MeshBasicMaterial({ vertexColors: true });
  const grain = new Uint8Array(256 * 256);

  for (let i = 0; i < grain.length; i += 1) {
    grain[i] = random() * 255;
  }

  const paper = new T.DataTexture(grain, 256, 256, T.RedFormat);
  paper.wrapS = T.RepeatWrapping;
  paper.wrapT = T.RepeatWrapping;
  paper.magFilter = T.LinearFilter;
  paper.minFilter = T.LinearMipmapLinearFilter;
  paper.generateMipmaps = true;
  paper.needsUpdate = true;
  const outer = { value: 0 };
  tint.onBeforeCompile = (shader) => {
    shader.uniforms.outer = outer;
    shader.uniforms.paper = { value: paper };
    shader.vertexShader = `varying vec3 world; uniform float outer;\n${shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      world=vec3(modelMatrix*vec4(position,1.));
      float inland=1.-smoothstep(25.,33.,length(world.xz));
      transformed.y-=min(17.,max(.0,outer-17.)*1.9)*inland;`,
    )}`;
    shader.fragmentShader = `varying vec3 world; uniform sampler2D paper;\n${shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
       if(distance(world.xz,cameraPosition.xz)<9.9) discard;
       vec2 uv=vec2(world.x+.48*world.z,world.y-.67*world.z);
       float fleck=texture2D(paper,uv*.081).r;
       float leaf=texture2D(paper,uv*.019).r;
       float stroke=texture2D(paper,uv*.005).r;
       float grain=.37*fleck+.37*leaf+.26*stroke;
       float value=floor(grain*6.)/5.;
       outgoingLight*=.64+value*.72;
       #include <opaque_fragment>`,
    )}`;
  };

  const terrain = paint(random);
  hills(terrain.add, random);
  ruins(terrain.add, random);
  grove(terrain.add, random);
  const sails = windmill(tint, random);
  const backdrop = terrain.build(tint);
  const skyline = peaks(tint, random);
  backdrop.renderOrder = 10;
  sails.renderOrder = 10;
  skyline.renderOrder = 11;
  scene.add(backdrop, sails, skyline);
  const clouds = sky(scene);
  const dayHaze = new T.Color(0xc0_de_e1);
  const nightHaze = new T.Color(0x50_6f_ae);
  const fog = new T.FogExp2(dayHaze, 0.0138);
  scene.fog = fog;

  return (camera: T.Camera, time: number, shade: number, overflow: number) => {
    outer.value = overflow;
    sails.rotation.z = time * -0.23;
    clouds(camera, time, shade);
    fog.color.lerpColors(dayHaze, nightHaze, shade);
    tint.color.setRGB(1 - 0.86 * shade, 1 - 0.72 * shade, 1 - 0.12 * shade);
  };
};
