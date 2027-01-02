import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { cover } from "./arena.ts";
import type { Fighter } from "./sim.ts";

const { sin, cos, PI } = Math;
const gold = 0xd9_98_50;
const light = 0xff_e2_a2;
const iron = 0x22_21_38;
const ice = 0x7c_ea_ff;

const finish = (shader: T.WebGLProgramParametersWithUniforms) => {
  shader.vertexShader = `attribute vec2 finish;varying vec2 trim;
${shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntrim=finish;")}`;
  shader.fragmentShader = `varying vec2 trim;
${shader.fragmentShader}`
    .replace(
      "#include <map_fragment>",
      `
      vec3 ore = texture2D(map,vMapUv).rgb;
      float grain = clamp((ore.g-.055)*7.,-.37,.45);
      float wear = smoothstep(.028,.145,texture2D(map,vMapUv*3.).g);
      float gem = step(.5,trim.y);
      float sunstone = step(1.5,trim.y);
      float gold = trim.x;
      float etch = smoothstep(.026,.22,ore.r-ore.g);
      vec3 patina = diffuseColor.rgb * (.91+grain*(.86-.27*gold)+.24*wear);
      vec3 metal = mix(patina,vec3(.72,.33,.09),etch*.23);
      diffuseColor.rgb = mix(metal,diffuseColor.rgb*(.48+.32*grain),gem);
    `,
    )
    .replace(
      "#include <roughnessmap_fragment>",
      `
      float roughnessFactor = mix(.49,.31,gold) + .13*grain - .18*gem;
    `,
    )
    .replace(
      "#include <metalnessmap_fragment>",
      `
      float metalnessFactor = .12+.52*gold;
    `,
    )
    .replace(
      "#include <emissivemap_fragment>",
      `
      #include <emissivemap_fragment>
      float facing = saturate(dot(normal,normalize(vViewPosition)));
      float fresnel = pow(1.-facing,3.);
      float up = dot(viewMatrix[1].xyz,normal);
      float facet = saturate(.38+.41*up+.31*dot(normal,mat3(viewMatrix)*vec3(-.8,.24,.31)));
      vec3 quartz = mix(vec3(.016,.18,.68), vec3(.70,.083,.004),sunstone);
      vec3 tip = mix(vec3(.14,.94,1.35),vec3(1.36,.83,.16),sunstone);
      float fire = smoothstep(.15,.99,facet + .42*fresnel + .25*grain);
      vec3 shine = mix(quartz,tip,fire) * diffuse;
      totalEmissiveRadiance += gem*shine*(.47+.57*facet+.62*fresnel);
      float glint = .5+.5*cos(vMapUv.y*34.+.63);
      totalEmissiveRadiance += gold*vColor.rgb*patina*(.13+.37*fresnel+.16*glint);
      totalEmissiveRadiance += vec3(.009,.021,.047)*wear*(1.-gem)*(1.-gold);
      totalEmissiveRadiance += vec3(.013,.045,.086)*exp(-abs(vMapUv.y-.621)*24.)*(1.-gold);
      totalEmissiveRadiance += .07*patina*vColor.rgb;
    `,
    )
    .replace(
      "#include <opaque_fragment>",
      `
      vec3 excess = max(outgoingLight-vec3(.72),vec3(0.));
      outgoingLight -= pow2(excess)/(.38+excess);
      #include <opaque_fragment>
    `,
    );
};

const monument = (crystal: boolean) => {
  const parts: T.BufferGeometry[] = [];

  const part = (
    g: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    tilt = 0,
    turn = 0,
  ) => {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.rotateZ(tilt);
    geo.rotateY(turn);
    geo.translate(x, y, z);
    const uv = geo.getAttribute("uv");

    geo.computeVertexNormals();
    const normal = geo.getAttribute("normal");
    const pos = geo.getAttribute("position");
    const color = new T.Color(c);
    const colors = [];
    const finishes = [];
    const brass = c === gold || c === light;
    const ember = c === 0xfe_7b_28 || c === 0xff_ac_38 || c === 0xff_dc_84;

    for (let i = 0; i < pos.count; i += 1) {
      const cap = Math.abs(normal.getY(i)) > 0.72;
      const side = !cap && Math.abs(normal.getX(i)) > Math.abs(normal.getZ(i));
      const u = side ? pos.getZ(i) : pos.getX(i);
      uv.setXY(i, 0.5 + u * 0.27, cap ? 0.5 + pos.getZ(i) * 0.27 : 0.103 + 0.185 * pos.getY(i));
      finishes.push(brass ? 1 : 0, ember ? 2 : Number(c === ice));

      const shade =
        0.72 +
        0.24 * normal.getY(i) +
        0.25 * normal.getX(i) +
        0.12 * normal.getZ(i) +
        0.13 * sin(8 * pos.getY(i));

      const f = c === ice || c === light ? 1 : Math.max(0.21, shade);
      const height = pos.getY(i);
      const tint = crystal ? 0.33 + 0.49 * height : 0.76 + 0.25 * sin(height * 3.36);
      colors.push(color.r * f * tint, color.g * f * tint * tint, color.b * f * tint);
    }

    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.setAttribute("finish", new T.Float32BufferAttribute(finishes, 2));
    parts.push(geo);
  };

  const band = (bottom: number, top: number, y: number, h: number, c: number) => {
    part(new T.CylinderGeometry(top, bottom, h, 8), c, 0, y + h / 2, 0);
  };

  band(1.21, 1.16, 0, 0.049, iron);
  band(1.16, 1.12, 0.049, 0.022, gold);
  band(1.12, 1.04, 0.071, 0.032, iron);
  band(1.06, 1.03, 0, 0.12, iron);
  band(1.03, 1, 0.12, 0.045, gold);
  band(1, 0.92, 0.165, 0.18, 0x40_37_4c);
  band(0.94, 0.94, 0.345, 0.05, light);

  if (crystal) {
    band(0.93, 0.75, 0.395, 0.18, 0x78_2f_27);

    for (let j = 0; j < 7; j += 1) {
      const mid = j === 0;
      const a = (j * PI) / 3;
      const r = mid ? 0 : 0.49;
      const size = mid ? 0.53 : 0.31;
      const h = mid ? 1.34 : 0.64 + 0.19 * cos(a * 3);
      const tilt = mid ? 0 : -0.23;

      const x = r * cos(a);
      const z = -r * sin(a);

      const tint = j % 2 ? 0xfe_7b_28 : 0xff_ac_38;
      part(new T.CylinderGeometry(size, size * 0.81, h, 5), tint, x, 0.47 + h / 2, z, tilt, a);
      const d = mid ? 0 : 0.12;
      part(
        new T.ConeGeometry(size, mid ? 0.69 : 0.49, 5),
        mid ? 0xff_dc_84 : tint,
        (r + d) * cos(a),
        0.47 + h + (mid ? 0.345 : 0.22),
        -(r + d) * sin(a),
        tilt,
        a,
      );
      part(new T.OctahedronGeometry(0.13).scale(0.8, 4, 1), light, x * 1.5, 1.1, z * 1.5, tilt, a);
    }
  } else {
    band(0.96, 0.81, 0.395, 0.37, 0x35_34_4d);
    band(0.82, 0.82, 0.765, 0.085, gold);
    band(0.82, 0.78, 0.85, 1.92, 0x22_28_42);
    band(0.827, 0.836, 0.87, 0.024, light);
    band(0.82, 0.84, 2.67, 0.046, gold);
    band(0.84, 0.84, 2.77, 0.06, ice);
    band(0.85, 1, 2.83, 0.22, 0x42_48_68);
    band(1, 1, 3.05, 0.085, gold);
    band(0.98, 0.76, 3.135, 0.15, iron);
    band(0.76, 0.35, 3.285, 0.19, 0x4d_45_61);

    for (let j = 0; j < 8; j += 1) {
      const a = (j * PI) / 4;
      part(new T.BoxGeometry(0.075, 2.2, 0.072), gold, 0.796 * sin(a), 1.83, 0.796 * cos(a), 0, a);
      const face = a + PI / 8;

      const gem = (s: number, c: number, r: number, y: number) => {
        part(
          new T.OctahedronGeometry(s).scale(1, 2.42, 0.45),
          c,
          r * sin(face),
          y,
          r * cos(face),
          0,
          face,
        );
      };

      gem(0.27, gold, 0.75, 1.91);
      gem(0.197, iron, 0.807, 1.91);
      gem(0.113, ice, 0.853, 1.91);
      gem(0.052, ice, 0.757, 1.08);
      gem(0.033, light, 0.747, 2.56);
      part(
        new T.OctahedronGeometry(0.115).scale(1, 3.9, 1),
        gold,
        0.78 * sin(a),
        3.22,
        0.78 * cos(a),
        0,
        a,
      );
    }

    part(new T.OctahedronGeometry(0.3).scale(1, 1.6, 1), ice, 0, 3.68, 0);
  }

  return mergeGeometries(parts);
};

const footing = (arena: { value: number }, crystal: boolean) =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { arena, ember: { value: Number(crystal) } },
    vertexShader: `
    varying vec2 p,offset;
    void main(){
      vec4 world=modelMatrix*vec4(position,1.);
      p=world.xz;
      offset=position.xy;
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
    fragmentShader: `
    uniform float arena, ember;
    varying vec2 p,offset;
    void main(){
      float r=length(offset);
      float ao=exp(-max(0.,r-1.12)*3.8);
      vec2 trail=offset+vec2(.72,.86);
      float penumbra=exp(-dot(trail,trail)*.64);
      float occlusion=1.-(1.-.96*ao)*(1.-.51*penumbra);
      float glow=exp(-max(0.,r-1.12)*1.92)*ember;
      float mask=1.-smoothstep(arena-.05,arena,length(p));
      gl_FragColor=vec4(vec3(.002,.002,.011)+glow*vec3(.43,.077,.002),
        min(1.,occlusion+.37*glow)*mask);
      #include <colorspace_fragment>
    }`,
  });

export const monuments = (
  scene: T.Scene,
  map: T.Texture,
  gradient: T.Texture,
  arena: { value: number },
) => {
  const shadow = footing(arena, false);
  const warm = footing(arena, true);

  const plane = new T.PlaneGeometry(7.5, 7.5);

  const stone = monument(false);
  const amber = monument(true);
  const damageColors = [0, 0xff_57_37, 0xff_a3_64, 0xff_ff_ff];
  const strip = new T.TorusGeometry(0.96, 0.018, 5, 8).rotateX(PI / 2);
  const brass = new T.MeshBasicMaterial({ color: 0xff_b9_56 });

  const groups = cover.map((c) => {
    const group = new T.Group();
    group.position.set(c.x, 0, c.z);
    group.scale.set(c.radius, 1, c.radius);

    const mat = new T.MeshStandardMaterial({
      vertexColors: true,
      map,
      bumpMap: map,
      bumpScale: c.crystal ? 0.003 : 0.017,
      emissive: c.crystal ? 0x2a_0a_04 : 0x04_07_12,
    });

    mat.onBeforeCompile = finish;

    const ghost = new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.014,
      depthWrite: false,
    });

    const contact = new T.Mesh(plane, c.crystal ? warm : shadow);
    contact.position.y = 0.014;
    contact.rotation.x = -PI / 2;
    contact.renderOrder = -1;
    group.add(contact);
    const body = new T.Mesh<T.BufferGeometry, T.Material>(c.crystal ? amber : stone, mat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const halo = new T.Sprite(
      new T.SpriteMaterial({
        map: gradient,
        color: c.crystal ? 0xff_77_21 : ice,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: c.crystal ? 0.39 : 0.54,
      }),
    );

    halo.position.y = c.crystal ? 2.06 : 3.78;
    halo.scale.setScalar(c.crystal ? 3.8 : 2.26);
    group.add(halo);

    const bands = c.crystal ? new T.InstancedMesh(strip, brass, 3) : null;

    if (bands) {
      for (let i = 0; i < bands.count; i += 1) {
        bands.setMatrixAt(i, new T.Matrix4().makeTranslation(0, 0.6 + i * 0.14, 0));
      }

      bands.computeBoundingSphere();
      group.add(bands);
    }

    scene.add(group);

    return { group, mat, bands, c, body, ghost, halo };
  });

  return (health: readonly number[], cam: T.Camera, a: Fighter) => {
    const dx = cam.position.x - a.x;
    const dz = cam.position.z - a.z;

    for (const [i, { group, mat, bands, c, body, ghost, halo }] of groups.entries()) {
      const hp = health[i] ?? 0;
      group.visible = hp > 0;

      if (!group.visible) {
        continue;
      }

      const t = Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / (dx * dx + dz * dz));
      const gap = Math.hypot(a.x + t * dx - c.x, a.z + t * dz - c.z) - c.radius;
      const behind = t > 0 && gap < 0.56 + 0.84 * t;
      ghost.opacity = T.MathUtils.lerp(0.014, 0.22, T.MathUtils.smoothstep(gap, 0.56, 1.4));
      body.material = behind ? ghost : mat;
      halo.visible = !behind;

      if (bands) {
        mat.color.setHex(damageColors[hp] ?? 0xff_ff_ff);
        bands.count = behind ? 0 : hp;
      }
    }
  };
};
