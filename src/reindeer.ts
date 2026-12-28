import * as THREE from 'three';

const sharedReindeerTimeUniform = { value: 0 };
const sharedReindeerPixelRatioUniform = { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio, 2) : 1 };

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Soft radial volumetric starlight glow billboard (used for sleigh lanterns & lead stag beacon — ZERO blocky spheres!)
function createSoftStarGlow(size: number, colorHex: number, coreHex = 0xfff8e2, intensity = 0.92): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedReindeerTimeUniform,
      uColor: { value: new THREE.Color(colorHex) },
      uCore: { value: new THREE.Color(coreHex) },
      uIntensity: { value: intensity }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sc = length(modelViewMatrix[0].xyz);
        mvCenter.xy += position.xy * sc;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uCore;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(p);
        if (d >= 1.0) discard;
        float mask = smoothstep(1.0, 0.24, d);
        float core = exp(-d * d * 36.0);
        float halo = exp(-d * 4.2) * 0.48 * mask;
        float glintH = exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 4.5) * mask * 0.45;
        float glintV = exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 4.5) * mask * 0.35;
        float pulse = 0.88 + 0.12 * sin(uTime * 3.6);
        vec3 col = mix(uColor, uCore, clamp(core * 0.9 + glintH * 0.4, 0.0, 1.0));
        gl_FragColor = vec4(col, (core * 0.92 + halo + glintH + glintV) * uIntensity * pulse);
      }
    `
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
}

interface LoftSection {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  color: number;
}

interface LoftStyle {
  rimColor?: number;
  rimStrength?: number;
  alphaScale?: number;
  normalBlend?: boolean;
}

// Sculpt an organic anatomical volume along cross-section rings (shell-biased for crisp 3D silhouette!)
function createSculptedLoft(
  sections: LoftSection[],
  count: number,
  seed: number,
  pointScale = 1.0,
  addContourLines = false,
  contourColor = 0xf7cf74,
  contourOpacity = 0.24,
  style: LoftStyle = {}
): THREE.Group {
  const group = new THREE.Group();
  const rand = mulberry32(seed);

  const centers = sections.map((s) => new THREE.Vector3(s.x, s.y, s.z));
  const curve = new THREE.CatmullRomCurve3(centers, false, 'centripetal', 0.5);

  const sampleSection = (u: number, outPos: THREE.Vector3, outCol: THREE.Color) => {
    curve.getPoint(u, outPos);
    const scaled = u * (sections.length - 1);
    const i0 = Math.min(sections.length - 2, Math.floor(scaled));
    const i1 = i0 + 1;
    const f = scaled - i0;
    const sf = f * f * (3 - 2 * f);
    const rx = THREE.MathUtils.lerp(sections[i0].rx, sections[i1].rx, sf);
    const ry = THREE.MathUtils.lerp(sections[i0].ry, sections[i1].ry, sf);
    const c0 = new THREE.Color(sections[i0].color);
    const c1 = new THREE.Color(sections[i1].color);
    outCol.lerpColors(c0, c1, sf);
    return { rx, ry };
  };

  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const sz = new Float32Array(count);
  const ph = new Float32Array(count);

  const center = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const fallbackUp = new THREE.Vector3(0, 0, 1);
  const tmpCol = new THREE.Color();
  const rimHighlight = new THREE.Color(style.rimColor ?? 0xfff1c4);
  const rimStrength = style.rimStrength ?? 0.28;
  const alphaScale = style.alphaScale ?? 0.38;
  const normalBlend = style.normalBlend ?? false;

  for (let i = 0; i < count; i++) {
    const u = rand();
    const { rx, ry } = sampleSection(u, center, tmpCol);
    curve.getTangent(u, tan).normalize();

    const refUp = Math.abs(tan.y) > 0.92 ? fallbackUp : worldUp;
    right.crossVectors(refUp, tan).normalize();
    up.crossVectors(tan, right).normalize();

    const theta = rand() * Math.PI * 2;
    // Strongly shell-biased (72%..100%) so musculature & taper read cleanly rather than a fuzzy fog sausage
    const shell = 0.70 + 0.30 * Math.pow(rand(), 0.22);
    const lx = Math.cos(theta) * rx * shell;
    const ly = Math.sin(theta) * ry * shell;

    pos[i * 3] = center.x + right.x * lx + up.x * ly;
    pos[i * 3 + 1] = center.y + right.y * lx + up.y * ly;
    pos[i * 3 + 2] = center.z + right.z * lx + up.z * ly;

    // Subtle dorsal rim lighting along upper silhouette for 3D sculptural depth
    const topRim = Math.max(0, Math.sin(theta)) * rimStrength;
    if (topRim > 0.001) {
      tmpCol.lerp(rimHighlight, topRim);
    }
    col[i * 3] = tmpCol.r;
    col[i * 3 + 1] = tmpCol.g;
    col[i * 3 + 2] = tmpCol.b;
    sz[i] = (0.78 + rand() * 0.86) * pointScale;
    ph[i] = rand() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: normalBlend ? THREE.NormalBlending : THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: {
      uTime: sharedReindeerTimeUniform,
      uPixelRatio: sharedReindeerPixelRatioUniform,
      uAlphaScale: { value: alphaScale }
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = color;
        vTwinkle = 0.76 + 0.24 * sin(uTime * 4.4 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * (0.90 + vTwinkle * 0.14) * uPixelRatio * (68.0 / max(4.0, -mv.z)), 1.05, 9.6);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAlphaScale;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float core = exp(-d * d * 34.0);
        float halo = pow(max(0.0, 1.0 - d * 2.0), 2.5) * 0.34;
        gl_FragColor = vec4(vColor, clamp((core * 0.86 + halo) * vTwinkle * uAlphaScale, 0.0, 0.96));
      }
    `
  });
  group.add(new THREE.Points(geo, mat));

  // Optional delicate gilded filigree contour lines tracing dorsal/ventral & flank anatomy
  if (addContourLines) {
    const angles = [Math.PI * 0.5, -Math.PI * 0.5, 0.22, Math.PI - 0.22];
    const linePts: number[] = [];
    const steps = 22;
    const prev = new THREE.Vector3();
    const curr = new THREE.Vector3();

    for (const ang of angles) {
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const { rx, ry } = sampleSection(u, center, tmpCol);
        curve.getTangent(u, tan).normalize();
        const refUp = Math.abs(tan.y) > 0.92 ? fallbackUp : worldUp;
        right.crossVectors(refUp, tan).normalize();
        up.crossVectors(tan, right).normalize();

        curr.copy(center)
          .addScaledVector(right, Math.cos(ang) * rx)
          .addScaledVector(up, Math.sin(ang) * ry);

        if (s > 0) {
          linePts.push(prev.x, prev.y, prev.z, curr.x, curr.y, curr.z);
        }
        prev.copy(curr);
      }
    }

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: contourColor,
      transparent: true,
      opacity: contourOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    group.add(new THREE.LineSegments(lineGeo, lineMat));
  }

  return group;
}

// Create a luminous filigree curve: fine gilded wireframe spline + shimmering stardust coating
function createFiligreeCurve(
  points: THREE.Vector3[],
  count: number,
  radius: number,
  seed: number,
  colorHex: number,
  pointScale = 1.0,
  lineOpacity = 0.42,
  normalBlend = false,
  alphaScale = 0.46
): THREE.Group {
  const group = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5);

  if (lineOpacity > 0.01) {
    const samplePts = curve.getPoints(Math.max(14, points.length * 6));
    const lineGeo = new THREE.BufferGeometry().setFromPoints(samplePts);
    const lineMat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: lineOpacity,
      blending: normalBlend ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false
    });
    group.add(new THREE.Line(lineGeo, lineMat));
  }

  if (count > 0) {
    const pos = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    const ph = new Float32Array(count);
    const rand = mulberry32(seed);
    const pt = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      curve.getPoint(rand(), pt);
      pos[i * 3] = pt.x + (rand() - 0.5) * radius;
      pos[i * 3 + 1] = pt.y + (rand() - 0.5) * radius;
      pos[i * 3 + 2] = pt.z + (rand() - 0.5) * radius;
      sz[i] = (0.78 + rand() * 0.85) * pointScale;
      ph[i] = rand() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: normalBlend ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: {
        uTime: sharedReindeerTimeUniform,
        uColor: { value: new THREE.Color(colorHex) },
        uPixelRatio: sharedReindeerPixelRatioUniform,
        uAlphaScale: { value: alphaScale }
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTw;
        void main() {
          vTw = 0.78 + 0.22 * sin(uTime * 4.0 + aPhase);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (68.0 / max(4.0, -mv.z)), 1.0, 10.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uAlphaScale;
        varying float vTw;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float core = exp(-d * d * 34.0);
          float halo = pow(max(0.0, 1.0 - d * 2.0), 2.5) * 0.34;
          gl_FragColor = vec4(uColor, clamp((core * 0.88 + halo) * vTw * uAlphaScale, 0.0, 0.96));
        }
      `
    });
    group.add(new THREE.Points(geo, mat));
  }

  return group;
}

// Tapered 3D anatomical limb segment extending downward along -Y (shoulder->knee or knee->hoof)
function createTaperedLimb(
  length: number,
  topR: number,
  botR: number,
  count: number,
  seed: number,
  topColor: number,
  botColor: number,
  pointScale = 0.9
): THREE.Group {
  return createSculptedLoft(
    [
      { x: 0, y: 0.04, z: 0, rx: topR * 1.05, ry: topR * 1.15, color: topColor },
      { x: 0, y: -length * 0.38, z: 0.02, rx: THREE.MathUtils.lerp(topR, botR, 0.42), ry: THREE.MathUtils.lerp(topR, botR, 0.48), color: topColor },
      { x: 0, y: -length, z: 0, rx: botR, ry: botR * 1.05, color: botColor }
    ],
    count,
    seed,
    pointScale,
    true,
    botColor,
    0.22
  );
}

interface LegRig {
  hip: THREE.Group;
  knee: THREE.Group;
  fetlock: THREE.Group;
  phaseOffset: number;
  isFront: boolean;
}

class ArticulatedReindeer {
  public readonly root = new THREE.Group();
  public readonly collarLeftAnchor = new THREE.Object3D();
  public readonly collarRightAnchor = new THREE.Object3D();

  private bodyPivot = new THREE.Group();
  private neckPivot = new THREE.Group();
  private headPivot = new THREE.Group();
  private tailPivot = new THREE.Group();
  private legs: LegRig[] = [];
  private hoofAnchors: THREE.Object3D[] = [];
  private strideOffset: number;

  constructor(seed: number, strideOffset: number, isLeader: boolean) {
    this.strideOffset = strideOffset;
    this.root.add(this.bodyPivot);

    // Facing +Z forward!
    // 1. Sculpted Athletic Stag Torso (broad heroic chest -> tucked-up lean waist -> muscular hindquarters)
    const torso = createSculptedLoft(
      [
        { x: 0, y: 0.16, z: -1.32, rx: 0.14, ry: 0.16, color: 0xa66b18 },
        { x: 0, y: 0.14, z: -1.02, rx: 0.40, ry: 0.44, color: 0xc88822 },
        { x: 0, y: 0.08, z: -0.60, rx: 0.39, ry: 0.43, color: 0xd6962a },
        { x: 0, y: 0.10, z: -0.16, rx: 0.28, ry: 0.31, color: 0xc98924 }, // Iconic athletic deer waist tuck!
        { x: 0, y: 0.04, z: 0.30, rx: 0.43, ry: 0.51, color: 0xe4ab3e },
        { x: 0, y: 0.06, z: 0.74, rx: 0.47, ry: 0.54, color: 0xf4c45c },
        { x: 0, y: 0.16, z: 1.04, rx: 0.24, ry: 0.28, color: 0xffe49c }
      ],
      820,
      seed + 1,
      0.94,
      true,
      0xf6cf72,
      0.26
    );
    this.bodyPivot.add(torso);

    // 2. Royal Emerald-Velvet & Gilded Filigree Saddle Blanket draped over mid-back
    const saddlePts: number[] = [];
    const saddleCol: number[] = [];
    const sRand = mulberry32(seed + 12);
    const cEmer = new THREE.Color(0x0f7a54);
    const cGoldTrim = new THREE.Color(0xffe49c);
    const cTmp = new THREE.Color();
    for (let i = 0; i < 210; i++) {
      const u = sRand(); // along z: -0.48..+0.26
      const v = (sRand() - 0.5) * 2.0; // drape angle left/right
      const z = -0.48 + u * 0.74;
      const waist = 1.0 - 0.22 * Math.exp(-Math.pow((z + 0.16) * 2.6, 2));
      const ang = v * 1.18;
      const rx = 0.41 * waist;
      const ry = 0.45 * waist;
      saddlePts.push(Math.sin(ang) * rx, 0.10 + Math.cos(ang) * ry, z);
      const isTrim = u < 0.12 || u > 0.88 || Math.abs(v) > 0.84;
      cTmp.copy(isTrim ? cGoldTrim : cEmer);
      saddleCol.push(cTmp.r, cTmp.g, cTmp.b);
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.Float32BufferAttribute(saddlePts, 3));
    sGeo.setAttribute('color', new THREE.Float32BufferAttribute(saddleCol, 3));
    const sSz = new Float32Array(210).fill(0.95);
    const sPh = new Float32Array(210);
    for (let i = 0; i < 210; i++) sPh[i] = sRand() * Math.PI * 2;
    sGeo.setAttribute('aSize', new THREE.BufferAttribute(sSz, 1));
    sGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPh, 1));
    const sMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: { uTime: sharedReindeerTimeUniform, uPixelRatio: sharedReindeerPixelRatioUniform },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vTw;
        void main() {
          vColor = color;
          vTw = 0.76 + 0.24 * sin(uTime * 3.8 + aPhase);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (68.0 / max(4.0, -mv.z)), 1.1, 8.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vTw;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float g = exp(-d * d * 34.0);
          gl_FragColor = vec4(vColor, g * vTw * 0.46);
        }
      `
    });
    this.bodyPivot.add(new THREE.Points(sGeo, sMat));

    // 3. Festive Gilded Collar Harness + Jingle Bell Glints + Dynamic Rein Anchors
    const collarPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      collarPts.push(new THREE.Vector3(Math.cos(a) * 0.49, Math.sin(a) * 0.54 + 0.14, 0.80 + Math.sin(a) * 0.14));
    }
    this.bodyPivot.add(createFiligreeCurve(collarPts, 120, 0.06, seed + 4, 0xfff3c4, 1.08, 0.56));

    // Exact animated anchor points for left & right golden reins
    this.collarLeftAnchor.position.set(-0.48, 0.24, 0.84);
    this.collarRightAnchor.position.set(0.48, 0.24, 0.84);
    this.bodyPivot.add(this.collarLeftAnchor, this.collarRightAnchor);

    // 4. Proud Arched Stag Neck + Flowing Winter Mane Ruff + Sculpted Wedge Head
    this.neckPivot.position.set(0, 0.30, 0.86);
    this.bodyPivot.add(this.neckPivot);

    const neck = createSculptedLoft(
      [
        { x: 0, y: -0.08, z: -0.04, rx: 0.34, ry: 0.38, color: 0xe6ac3c },
        { x: 0, y: 0.34, z: 0.18, rx: 0.26, ry: 0.30, color: 0xf4c762 },
        { x: 0, y: 0.78, z: 0.30, rx: 0.20, ry: 0.22, color: 0xfbe096 },
        { x: 0, y: 1.06, z: 0.32, rx: 0.17, ry: 0.18, color: 0xffe8aa }
      ],
      280,
      seed + 5,
      0.92,
      true,
      0xffe49c,
      0.24
    );
    this.neckPivot.add(neck);

    // Shimmering champagne-gold winter throat mane cascading along chest & lower neck
    const mane = createSculptedLoft(
      [
        { x: 0, y: -0.22, z: 0.22, rx: 0.28, ry: 0.20, color: 0xfff3cb },
        { x: 0, y: 0.16, z: 0.36, rx: 0.24, ry: 0.22, color: 0xffe6a2 },
        { x: 0, y: 0.54, z: 0.40, rx: 0.15, ry: 0.16, color: 0xf7cf74 }
      ],
      165,
      seed + 6,
      1.02,
      false
    );
    this.neckPivot.add(mane);

    // Head Pivot (counter-stabilized during gallop so the crown stays noble)
    this.headPivot.position.set(0, 1.06, 0.32);
    this.neckPivot.add(this.headPivot);

    const head = createSculptedLoft(
      [
        { x: 0, y: 0.06, z: -0.04, rx: 0.20, ry: 0.21, color: 0xf8d47c },
        { x: 0, y: 0.05, z: 0.18, rx: 0.21, ry: 0.20, color: 0xffe6a0 },
        { x: 0, y: -0.02, z: 0.46, rx: 0.12, ry: 0.13, color: 0xffefc0 },
        { x: 0, y: -0.07, z: 0.72, rx: 0.08, ry: 0.085, color: 0xfff6d8 }
      ],
      250,
      seed + 7,
      0.88,
      true,
      0xffe9ae,
      0.32
    );
    this.headPivot.add(head);

    // Leader Stag's ethereal warm-gold Bethlehem starlight beacon (soft shader glow, zero chunky sphere!)
    if (isLeader) {
      const beacon = createSoftStarGlow(0.72, 0xffd166, 0xfff9e6, 0.95);
      beacon.position.set(0, -0.06, 0.78);
      this.headPivot.add(beacon);
    }

    // Perked Leaf-Shaped Ears
    for (const side of [-1, 1]) {
      const ear = createSculptedLoft(
        [
          { x: 0, y: 0, z: 0, rx: 0.05, ry: 0.06, color: 0xf5ca68 },
          { x: side * 0.08, y: 0.16, z: -0.04, rx: 0.075, ry: 0.05, color: 0xffe8a6 },
          { x: side * 0.14, y: 0.30, z: -0.09, rx: 0.02, ry: 0.02, color: 0xfff5d4 }
        ],
        42,
        seed + 8 + side,
        0.82,
        true,
        0xffe49c,
        0.36
      );
      ear.position.set(side * 0.18, 0.16, -0.02);
      this.headPivot.add(ear);
    }

    // 5. Majestic 6-Tine Royal Crown Filigree Antlers (crisp gilded splines + champagne-gold stardust!)
    for (const side of [-1, 1]) {
      const s = side;
      const mainBeam = createFiligreeCurve(
        [
          new THREE.Vector3(s * 0.11, 0.20, 0.04),
          new THREE.Vector3(s * 0.36, 0.66, -0.18),
          new THREE.Vector3(s * 0.68, 1.18, -0.40),
          new THREE.Vector3(s * 0.86, 1.62, -0.18),
          new THREE.Vector3(s * 0.80, 1.94, 0.14)
        ],
        145,
        0.06,
        seed + 20 + side,
        0xfff2c4,
        1.02,
        0.64
      );
      const browTine = createFiligreeCurve(
        [
          new THREE.Vector3(s * 0.20, 0.38, -0.04),
          new THREE.Vector3(s * 0.28, 0.56, 0.34),
          new THREE.Vector3(s * 0.22, 0.74, 0.62)
        ],
        52,
        0.045,
        seed + 24 + side,
        0xffe6a2,
        0.88,
        0.54
      );
      const bezTine = createFiligreeCurve(
        [
          new THREE.Vector3(s * 0.38, 0.70, -0.20),
          new THREE.Vector3(s * 0.44, 0.98, 0.14),
          new THREE.Vector3(s * 0.40, 1.24, 0.34)
        ],
        45,
        0.045,
        seed + 26 + side,
        0xffe6a2,
        0.86,
        0.50
      );
      const trezTine = createFiligreeCurve(
        [
          new THREE.Vector3(s * 0.62, 1.08, -0.36),
          new THREE.Vector3(s * 0.60, 1.46, -0.02)
        ],
        42,
        0.045,
        seed + 28 + side,
        0xffe6a2,
        0.86,
        0.50
      );
      const crownBack = createFiligreeCurve(
        [
          new THREE.Vector3(s * 0.76, 1.38, -0.32),
          new THREE.Vector3(s * 1.02, 1.68, -0.58)
        ],
        40,
        0.045,
        seed + 32 + side,
        0xffe6a2,
        0.86,
        0.48
      );
      const crownInner = createFiligreeCurve(
        [
          new THREE.Vector3(s * 0.85, 1.62, -0.18),
          new THREE.Vector3(s * 0.62, 1.88, -0.02)
        ],
        34,
        0.04,
        seed + 36 + side,
        0xfff4cc,
        0.85,
        0.48
      );
      this.headPivot.add(mainBeam, browTine, bezTine, trezTine, crownBack, crownInner);
    }

    // 6. Sculpted Tail
    this.tailPivot.position.set(0, 0.22, -1.28);
    const tail = createSculptedLoft(
      [
        { x: 0, y: 0, z: 0, rx: 0.10, ry: 0.10, color: 0xe6a836 },
        { x: 0, y: 0.16, z: -0.18, rx: 0.13, ry: 0.11, color: 0xffe8a6 },
        { x: 0, y: 0.30, z: -0.28, rx: 0.05, ry: 0.05, color: 0xfff8de }
      ],
      62,
      seed + 40,
      0.92,
      false
    );
    this.tailPivot.add(tail);
    this.bodyPivot.add(this.tailPivot);

    // 7. Four Articulated 3-Joint Galloping Legs (Shoulder/Hip -> Knee/Hock -> Fetlock & Glowing Cloven Hoof!)
    const legSpecs = [
      { x: -0.32, y: -0.14, z: 0.76, phase: 0.0, isFront: true },
      { x: 0.32, y: -0.14, z: 0.76, phase: 0.62, isFront: true },
      { x: -0.31, y: -0.08, z: -0.82, phase: Math.PI + 0.15, isFront: false },
      { x: 0.31, y: -0.08, z: -0.82, phase: Math.PI + 0.78, isFront: false }
    ];

    legSpecs.forEach((spec, idx) => {
      const hip = new THREE.Group();
      hip.position.set(spec.x, spec.y, spec.z);
      this.bodyPivot.add(hip);

      // Muscular upper arm (front) / sculpted thigh (hind)
      const upperLen = spec.isFront ? 0.60 : 0.62;
      const upper = createTaperedLimb(
        upperLen,
        spec.isFront ? 0.16 : 0.21,
        spec.isFront ? 0.095 : 0.11,
        105,
        seed + 50 + idx * 6,
        0xf2c158,
        0xd69324,
        0.88
      );
      hip.add(upper);

      const knee = new THREE.Group();
      knee.position.set(0, -upperLen, 0);
      hip.add(knee);

      // Slender cannon bone
      const lowerLen = spec.isFront ? 0.60 : 0.64;
      const lower = createTaperedLimb(
        lowerLen,
        0.085,
        0.062,
        85,
        seed + 52 + idx * 6,
        0xffe49c,
        0xe5a535,
        0.84
      );
      knee.add(lower);

      const fetlock = new THREE.Group();
      fetlock.position.set(0, -lowerLen, 0);
      knee.add(fetlock);

      // Delicate pastern + glowing champagne-gold cloven hoof flare
      const pastern = createTaperedLimb(0.24, 0.058, 0.095, 36, seed + 54 + idx * 6, 0xfff0c2, 0xfff8de, 0.92);
      fetlock.add(pastern);

      const hoof = new THREE.Object3D();
      hoof.position.set(0, -0.25, 0.04);
      fetlock.add(hoof);
      this.hoofAnchors.push(hoof);

      this.legs.push({
        hip,
        knee,
        fetlock,
        phaseOffset: spec.phase,
        isFront: spec.isFront
      });
    });
  }

  public updateGallop(time: number): void {
    // Expressive airborne rotary stag gallop (~2.35 strides/sec with graceful leap suspension!)
    const cycle = time * 10.2 + this.strideOffset;

    // Suspension bounce + spinal flexion/extension pitch
    const lift = Math.sin(cycle);
    const pitchWave = Math.cos(cycle);
    this.bodyPivot.position.y = lift * 0.28;
    this.bodyPivot.rotation.x = pitchWave * 0.17;
    this.bodyPivot.rotation.z = Math.sin(cycle * 0.5) * 0.04;

    // Neck & head gracefully counter-stabilize so the crowned antlers glide proudly through the sky
    this.neckPivot.rotation.x = -pitchWave * 0.14 + 0.05 * Math.sin(cycle * 0.5);
    this.headPivot.rotation.x = pitchWave * 0.07 - 0.06;
    this.tailPivot.rotation.x = -0.24 + Math.sin(cycle + 1.1) * 0.26;

    // Authentic 3-joint deer kinematics: front legs reach far forward & fold neatly back; hind legs tuck & kick back!
    for (const leg of this.legs) {
      const p = cycle + leg.phaseOffset;
      if (leg.isFront) {
        // Negative X rotates leg forward (+Z), positive swings backward (-Z)
        leg.hip.rotation.x = Math.sin(p) * 0.92 - 0.18;
        const retract = Math.max(0, Math.cos(p - 0.30));
        leg.knee.rotation.x = retract * 1.28 + 0.12;
        leg.fetlock.rotation.x = retract * 0.42 - Math.max(0, -Math.sin(p)) * 0.28;
      } else {
        // Hind thigh angles forward at rest, drives far backward (+X) during leap thrust
        leg.hip.rotation.x = Math.sin(p) * 0.94 + 0.14;
        // Authentic deer hock angles backward (-X), flexing tightly during gather & extending cleanly on thrust
        const gather = Math.max(0, -Math.cos(p + 0.18));
        leg.knee.rotation.x = -gather * 0.98 - 0.26;
        leg.fetlock.rotation.x = gather * 0.58 + 0.18;
      }
    }
  }

  public getHoofWorldPosition(index: number, out: THREE.Vector3): THREE.Vector3 {
    const anchor = this.hoofAnchors[index % this.hoofAnchors.length];
    return anchor.getWorldPosition(out);
  }
}

// ==================== ICONIC ROYAL CRIMSON-AND-WHITE SANTA CLAUS ====================
// Unmistakable Father Christmas silhouette: plump royal-crimson velvet coat & belly,
// wide obsidian-black leather belt with glowing golden square buckle, plush snow-white fur trim,
// rosy cheeks & button nose, golden round spectacles, voluminous snowy beard & curled handlebar mustache,
// tall wind-swept crimson Santa hat with oversized bobbing white pom-pom,
// left gloved hand firmly holding all 8 golden reins, right hand raised ringing a golden Christmas bell!
class ArticulatedSanta {
  public readonly root = new THREE.Group();
  public readonly reinHandAnchor = new THREE.Object3D();
  public readonly waveHandAnchor = new THREE.Object3D();

  private bodyPivot = new THREE.Group();
  private headPivot = new THREE.Group();
  private hatTailPivot = new THREE.Group();
  private leftArmPivot = new THREE.Group();
  private rightArmPivot = new THREE.Group();
  private rightForearmPivot = new THREE.Group();
  private bellPivot = new THREE.Group();

  constructor() {
    this.root.add(this.bodyPivot);

    const crimsonStyle: LoftStyle = {
      normalBlend: true,
      alphaScale: 0.90,
      rimColor: 0xffc978,
      rimStrength: 0.14
    };
    const snowFurStyle: LoftStyle = {
      normalBlend: true,
      alphaScale: 0.94,
      rimColor: 0xffffff,
      rimStrength: 0.25
    };
    const beltBlackStyle: LoftStyle = {
      normalBlend: true,
      alphaScale: 0.95,
      rimColor: 0x3b3530,
      rimStrength: 0.12
    };

    // 1. Plump Iconic Crimson Velvet Coat & Jolly Round Santa Belly (unmistakable Father Christmas silhouette!)
    const coatTorso = createSculptedLoft(
      [
        { x: 0, y: -0.08, z: -0.02, rx: 0.56, ry: 0.48, color: 0x991b1b },
        { x: 0, y: 0.28, z: 0.10, rx: 0.68, ry: 0.60, color: 0xc81e1e }, // Iconic jolly round belly!
        { x: 0, y: 0.68, z: 0.06, rx: 0.60, ry: 0.48, color: 0xdc2626 },
        { x: 0, y: 1.04, z: 0.00, rx: 0.48, ry: 0.34, color: 0xb91c1c }
      ],
      1150,
      9001,
      1.04,
      true,
      0xf5c86b,
      0.24,
      crimsonStyle
    );
    this.bodyPivot.add(coatTorso);

    // Wide Plush Snow-White Fur Coat Bottom Hem, Center Placket & Shoulder Capelet Trim
    const centerPlacket = createSculptedLoft(
      [
        { x: 0, y: -0.02, z: 0.52, rx: 0.13, ry: 0.08, color: 0xffffff },
        { x: 0, y: 0.34, z: 0.69, rx: 0.14, ry: 0.08, color: 0xfffdf8 },
        { x: 0, y: 0.72, z: 0.56, rx: 0.13, ry: 0.08, color: 0xffffff },
        { x: 0, y: 1.00, z: 0.36, rx: 0.12, ry: 0.07, color: 0xfffdf8 }
      ],
      190,
      9002,
      1.08,
      false,
      0xffffff,
      0,
      snowFurStyle
    );
    this.bodyPivot.add(centerPlacket);

    const shoulderFurPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      shoulderFurPts.push(new THREE.Vector3(Math.cos(a) * 0.55, 1.01 + Math.cos(a) * 0.04, Math.sin(a) * 0.40));
    }
    this.bodyPivot.add(createFiligreeCurve(shoulderFurPts, 210, 0.15, 9003, 0xffffff, 1.24, 0.35, true, 0.90));

    // Wide Obsidian-Black Leather Belt Cinched Around the Belly + Big Glowing Golden Square Buckle!
    const beltBand = createSculptedLoft(
      [
        { x: 0, y: 0.25, z: 0.10, rx: 0.70, ry: 0.62, color: 0x111318 },
        { x: 0, y: 0.34, z: 0.10, rx: 0.71, ry: 0.63, color: 0x181b22 },
        { x: 0, y: 0.43, z: 0.10, rx: 0.70, ry: 0.62, color: 0x111318 }
      ],
      340,
      9004,
      1.05,
      false,
      0x222222,
      0,
      beltBlackStyle
    );
    this.bodyPivot.add(beltBand);

    const bucklePts = [
      new THREE.Vector3(-0.18, 0.22, 0.74),
      new THREE.Vector3(0.18, 0.22, 0.74),
      new THREE.Vector3(0.18, 0.46, 0.74),
      new THREE.Vector3(-0.18, 0.46, 0.74),
      new THREE.Vector3(-0.18, 0.22, 0.74)
    ];
    this.bodyPivot.add(createFiligreeCurve(bucklePts, 95, 0.045, 9005, 0xffe27a, 1.22, 0.92, false, 0.78));
    const buckleGlow = createSoftStarGlow(0.56, 0xffd56e, 0xfff8df, 0.58);
    buckleGlow.position.set(0, 0.34, 0.75);
    this.bodyPivot.add(buckleGlow);

    // 2. Cheerful Rosy Face, Round Nose, Golden Spectacles, Voluminous Snowy Beard & Iconic Tall Red Santa Hat!
    this.headPivot.position.set(0, 1.24, 0.06);
    this.bodyPivot.add(this.headPivot);

    const faceStyle: LoftStyle = {
      normalBlend: true,
      alphaScale: 0.92,
      rimColor: 0xffe6cc,
      rimStrength: 0.16
    };
    const head = createSculptedLoft(
      [
        { x: 0, y: -0.02, z: 0.00, rx: 0.24, ry: 0.24, color: 0xf0be96 },
        { x: 0, y: 0.17, z: 0.04, rx: 0.28, ry: 0.27, color: 0xfbd3b0 },
        { x: 0, y: 0.35, z: 0.00, rx: 0.23, ry: 0.22, color: 0xf7c9a2 }
      ],
      340,
      9006,
      1.02,
      false,
      0xffe4bc,
      0,
      faceStyle
    );
    this.headPivot.add(head);

    // Warm Rosy Cheeks & Jolly Round Button Nose
    for (const side of [-1, 1]) {
      const cheek = createSculptedLoft(
        [
          { x: side * 0.16, y: 0.12, z: 0.24, rx: 0.075, ry: 0.06, color: 0xe86c68 },
          { x: side * 0.16, y: 0.16, z: 0.24, rx: 0.065, ry: 0.055, color: 0xf0827d }
        ],
        45,
        9020 + side,
        0.95,
        false,
        0xe86c68,
        0,
        { normalBlend: true, alphaScale: 0.85, rimStrength: 0.0 }
      );
      this.headPivot.add(cheek);

      // Golden Wire-Rim Half-Moon Spectacles (iconic Santa detail!)
      const specPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        specPts.push(new THREE.Vector3(side * 0.105 + Math.cos(a) * 0.058, 0.21 + Math.sin(a) * 0.052, 0.285));
      }
      this.headPivot.add(createFiligreeCurve(specPts, 24, 0.012, 9024 + side, 0xffe699, 0.72, 0.85));

      // Bushy Snow-White Eyebrows
      const brow = createFiligreeCurve(
        [
          new THREE.Vector3(side * 0.04, 0.275, 0.27),
          new THREE.Vector3(side * 0.11, 0.295, 0.265),
          new THREE.Vector3(side * 0.19, 0.275, 0.24)
        ],
        28,
        0.04,
        9028 + side,
        0xffffff,
        1.0,
        0.5,
        true,
        0.92
      );
      this.headPivot.add(brow);
    }

    const nose = createSculptedLoft(
      [
        { x: 0, y: 0.13, z: 0.28, rx: 0.055, ry: 0.052, color: 0xe66a65 },
        { x: 0, y: 0.16, z: 0.31, rx: 0.050, ry: 0.048, color: 0xf2847e }
      ],
      48,
      9023,
      0.95,
      false,
      0xe66a65,
      0,
      { normalBlend: true, alphaScale: 0.90, rimStrength: 0.0 }
    );
    this.headPivot.add(nose);

    // Voluminous, Lush Snow-White Father Christmas Beard cascading proudly over the crimson chest!
    const beard = createSculptedLoft(
      [
        { x: 0, y: 0.12, z: 0.20, rx: 0.31, ry: 0.17, color: 0xffffff },
        { x: 0, y: -0.06, z: 0.33, rx: 0.36, ry: 0.20, color: 0xfffefb },
        { x: 0, y: -0.30, z: 0.39, rx: 0.31, ry: 0.18, color: 0xffffff },
        { x: 0, y: -0.54, z: 0.36, rx: 0.21, ry: 0.13, color: 0xfffaf0 },
        { x: 0, y: -0.72, z: 0.26, rx: 0.08, ry: 0.07, color: 0xfff3d8 }
      ],
      520,
      9007,
      1.12,
      false,
      0xffffff,
      0,
      snowFurStyle
    );
    this.headPivot.add(beard);

    // Big Fluffy Curled Snow-White Handlebar Mustache
    const mustache = createFiligreeCurve(
      [
        new THREE.Vector3(-0.30, 0.08, 0.28),
        new THREE.Vector3(-0.14, 0.13, 0.35),
        new THREE.Vector3(0.00, 0.10, 0.36),
        new THREE.Vector3(0.14, 0.13, 0.35),
        new THREE.Vector3(0.30, 0.08, 0.28)
      ],
      110,
      0.085,
      9008,
      0xffffff,
      1.18,
      0.45,
      true,
      0.94
    );
    this.headPivot.add(mustache);

    // Thick Fluffy Snow-White Fur Santa Hat Brim Ring
    const brimPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      brimPts.push(new THREE.Vector3(Math.cos(a) * 0.31, 0.34, Math.sin(a) * 0.30));
    }
    this.headPivot.add(createFiligreeCurve(brimPts, 220, 0.13, 9009, 0xffffff, 1.26, 0.45, true, 0.94));

    // Iconic Tall Sweeping Royal-Crimson Conical Santa Hat + Oversized Wind-Bobbing White Pom-Pom!
    this.hatTailPivot.position.set(0, 0.35, 0.0);
    this.headPivot.add(this.hatTailPivot);

    const hatCone = createSculptedLoft(
      [
        { x: 0, y: 0.00, z: 0.00, rx: 0.29, ry: 0.29, color: 0xb91c1c },
        { x: 0, y: 0.28, z: -0.08, rx: 0.25, ry: 0.24, color: 0xdc2626 },
        { x: 0, y: 0.56, z: -0.28, rx: 0.19, ry: 0.18, color: 0xdc2626 },
        { x: 0, y: 0.72, z: -0.62, rx: 0.12, ry: 0.12, color: 0xc81e1e },
        { x: 0, y: 0.60, z: -0.98, rx: 0.06, ry: 0.06, color: 0xef4444 },
        { x: 0, y: 0.38, z: -1.20, rx: 0.04, ry: 0.04, color: 0xdc2626 }
      ],
      480,
      9010,
      1.04,
      true,
      0xffd88a,
      0.26,
      crimsonStyle
    );
    this.hatTailPivot.add(hatCone);

    // Oversized Fluffy Snow-White Pom-Pom bobbing playfully at the tip of Santa's hat!
    const pomPom = createSculptedLoft(
      [
        { x: 0, y: 0.22, z: -1.24, rx: 0.15, ry: 0.15, color: 0xffffff },
        { x: 0, y: 0.34, z: -1.24, rx: 0.19, ry: 0.19, color: 0xffffff },
        { x: 0, y: 0.46, z: -1.24, rx: 0.14, ry: 0.14, color: 0xfffcf2 }
      ],
      180,
      9011,
      1.26,
      false,
      0xffffff,
      0,
      snowFurStyle
    );
    const pomGlow = createSoftStarGlow(0.62, 0xfff4d6, 0xffffff, 0.58);
    pomGlow.position.set(0, 0.34, -1.24);
    this.hatTailPivot.add(pomPom, pomGlow);

    // 3. Left Arm: Crimson Sleeve + Plush White Fur Cuff + Black-Gold Mitten Holding ALL 8 Dynamic Golden Reins!
    this.leftArmPivot.position.set(-0.54, 0.94, 0.06);
    this.bodyPivot.add(this.leftArmPivot);

    const leftSleeve = createSculptedLoft(
      [
        { x: 0.00, y: 0.00, z: 0.00, rx: 0.19, ry: 0.19, color: 0xb91c1c },
        { x: 0.06, y: -0.18, z: 0.38, rx: 0.17, ry: 0.17, color: 0xdc2626 },
        { x: 0.20, y: -0.24, z: 0.72, rx: 0.15, ry: 0.15, color: 0xc81e1e }
      ],
      220,
      9012,
      1.0,
      false,
      0xf6cf72,
      0,
      crimsonStyle
    );
    const leftCuff = createSculptedLoft(
      [
        { x: 0.20, y: -0.24, z: 0.72, rx: 0.18, ry: 0.18, color: 0xffffff },
        { x: 0.26, y: -0.24, z: 0.86, rx: 0.17, ry: 0.17, color: 0xfffef8 }
      ],
      95,
      9032,
      1.15,
      false,
      0xffffff,
      0,
      snowFurStyle
    );
    const leftMitten = createSculptedLoft(
      [
        { x: 0.26, y: -0.24, z: 0.86, rx: 0.12, ry: 0.11, color: 0x181b22 },
        { x: 0.32, y: -0.23, z: 1.02, rx: 0.11, ry: 0.10, color: 0x242933 }
      ],
      70,
      9033,
      1.02,
      true,
      0xf6cf72,
      0.32,
      beltBlackStyle
    );
    this.leftArmPivot.add(leftSleeve, leftCuff, leftMitten);

    this.reinHandAnchor.position.set(0.34, -0.22, 1.04);
    const reinKnotGlow = createSoftStarGlow(0.45, 0xffd56e, 0xfff9e6, 0.62);
    reinKnotGlow.position.copy(this.reinHandAnchor.position);
    this.leftArmPivot.add(this.reinHandAnchor, reinKnotGlow);

    // 4. Right Arm: Raised High Waving & Ringing a Gleaming Golden Christmas Handbell!
    this.rightArmPivot.position.set(0.54, 0.94, 0.06);
    this.bodyPivot.add(this.rightArmPivot);

    const rightUpper = createSculptedLoft(
      [
        { x: 0.00, y: 0.00, z: 0.00, rx: 0.19, ry: 0.19, color: 0xb91c1c },
        { x: 0.25, y: 0.18, z: 0.10, rx: 0.17, ry: 0.17, color: 0xdc2626 },
        { x: 0.46, y: 0.36, z: 0.16, rx: 0.15, ry: 0.15, color: 0xc81e1e }
      ],
      180,
      9013,
      1.0,
      false,
      0xf6cf72,
      0,
      crimsonStyle
    );
    this.rightArmPivot.add(rightUpper);

    this.rightForearmPivot.position.set(0.46, 0.36, 0.16);
    this.rightArmPivot.add(this.rightForearmPivot);

    const rightForearm = createSculptedLoft(
      [
        { x: 0.00, y: 0.00, z: 0.00, rx: 0.15, ry: 0.15, color: 0xdc2626 },
        { x: 0.06, y: 0.26, z: 0.06, rx: 0.14, ry: 0.14, color: 0xc81e1e }
      ],
      135,
      9014,
      1.0,
      false,
      0xf6cf72,
      0,
      crimsonStyle
    );
    const rightCuff = createSculptedLoft(
      [
        { x: 0.06, y: 0.24, z: 0.06, rx: 0.18, ry: 0.18, color: 0xffffff },
        { x: 0.09, y: 0.36, z: 0.08, rx: 0.17, ry: 0.17, color: 0xfffef8 }
      ],
      95,
      9034,
      1.16,
      false,
      0xffffff,
      0,
      snowFurStyle
    );
    const rightMitten = createSculptedLoft(
      [
        { x: 0.09, y: 0.36, z: 0.08, rx: 0.11, ry: 0.11, color: 0x181b22 },
        { x: 0.11, y: 0.48, z: 0.10, rx: 0.10, ry: 0.10, color: 0x252a34 }
      ],
      65,
      9035,
      1.02,
      true,
      0xf6cf72,
      0.32,
      beltBlackStyle
    );
    this.rightForearmPivot.add(rightForearm, rightCuff, rightMitten);

    // Gleaming Golden Christmas Handbell ringing in Santa's raised hand!
    this.bellPivot.position.set(0.11, 0.50, 0.10);
    const goldenBell = createSculptedLoft(
      [
        { x: 0, y: 0.02, z: 0, rx: 0.05, ry: 0.05, color: 0xffe8a6 },
        { x: 0, y: 0.14, z: 0, rx: 0.12, ry: 0.12, color: 0xf5c85c },
        { x: 0, y: 0.28, z: 0, rx: 0.20, ry: 0.20, color: 0xfff0b8 }
      ],
      95,
      9036,
      1.0,
      true,
      0xfff6d4,
      0.68
    );
    const bellGlow = createSoftStarGlow(0.68, 0xffd76a, 0xfffdf2, 0.82);
    bellGlow.position.set(0, 0.20, 0);
    this.bellPivot.add(goldenBell, bellGlow);
    this.rightForearmPivot.add(this.bellPivot);

    this.waveHandAnchor.position.set(0.11, 0.68, 0.10);
    this.rightForearmPivot.add(this.waveHandAnchor);
  }

  public update(ambientTime: number): void {
    // Jolly rhythmic breathing & proud forward lean as Santa pilots the sleigh
    this.bodyPivot.position.y = Math.sin(ambientTime * 5.0) * 0.05;
    this.bodyPivot.rotation.x = 0.06 + Math.sin(ambientTime * 2.5) * 0.045;

    // Warm, charismatic head glance looking proudly ahead & smiling toward the audience
    this.headPivot.rotation.y = Math.sin(ambientTime * 1.15) * 0.22;
    this.headPivot.rotation.x = -0.04 + Math.cos(ambientTime * 2.4) * 0.05;

    // Playful wind-whipped Santa hat tail & bouncing snow-white pom-pom!
    this.hatTailPivot.rotation.x = Math.sin(ambientTime * 6.4) * 0.18;
    this.hatTailPivot.rotation.z = Math.cos(ambientTime * 5.0) * 0.16;

    // Left driver hand gently tugs/guides the golden reins in sync with the 4 galloping stags
    this.leftArmPivot.rotation.x = Math.sin(ambientTime * 5.2) * 0.10;
    this.leftArmPivot.rotation.y = Math.cos(ambientTime * 2.6) * 0.06;

    // Right arm waves joyfully & rings the golden Christmas handbell!
    this.rightArmPivot.rotation.z = Math.sin(ambientTime * 2.4) * 0.12;
    this.rightForearmPivot.rotation.z = -0.14 + Math.sin(ambientTime * 5.2) * 0.36;
    this.rightForearmPivot.rotation.x = Math.cos(ambientTime * 5.2) * 0.12;
    this.bellPivot.rotation.z = Math.sin(ambientTime * 11.5) * 0.38;
  }
}

interface DynamicRein {
  deer: ArticulatedReindeer;
  isRight: boolean;
  sleighAnchor: THREE.Object3D;
  lineAttr: THREE.BufferAttribute;
  sparkAttr: THREE.BufferAttribute;
  phase: number;
}

export class ReindeerSleighRig {
  public readonly root = new THREE.Group();
  public readonly trailPoints: THREE.Points;

  private deerList: ArticulatedReindeer[] = [];
  private runnerAnchors: THREE.Object3D[] = [];
  private sleighPivot = new THREE.Group();
  private santa!: ArticulatedSanta;
  private sleighReinLeft = new THREE.Object3D();
  private sleighReinRight = new THREE.Object3D();
  private dynamicReins: DynamicRein[] = [];

  // Animated billowing starlight cloak/ribbon streaming from Santa's shoulders
  private mantleGeo!: THREE.BufferGeometry;
  private mantleBasePos!: Float32Array;

  private trailCount = 1100;
  private trailPos: Float32Array;
  private trailCol: Float32Array;
  private trailAlpha: Float32Array;
  private trailVel: Float32Array;
  private trailCursor = 0;
  private tmpVec = new THREE.Vector3();
  private tmpHand = new THREE.Vector3();
  private tmpStart = new THREE.Vector3();
  private tmpEnd = new THREE.Vector3();

  // Orbital trajectory around the hero Christmas tree (radius ~11..13, climbing past the star topper!)
  private orbitCurve: THREE.CatmullRomCurve3;

  constructor() {
    // 1. Royal Staggered 4-Reindeer Tandem Team (ascending diagonal arc from sleigh to front Lead Stag!)
    const teamSpecs = [
      { seed: 101, stride: 0.00, isLeader: true, pos: [-1.05, 0.56, 8.8], scale: 1.07 },
      { seed: 202, stride: 1.15, isLeader: false, pos: [1.22, 0.36, 7.5], scale: 1.02 },
      { seed: 303, stride: 2.65, isLeader: false, pos: [-1.32, 0.14, 3.5], scale: 0.97 },
      { seed: 404, stride: 3.85, isLeader: false, pos: [1.32, -0.02, 2.3], scale: 0.96 }
    ];

    for (const cfg of teamSpecs) {
      const deer = new ArticulatedReindeer(cfg.seed, cfg.stride, cfg.isLeader);
      deer.root.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      deer.root.scale.setScalar(cfg.scale);
      this.deerList.push(deer);
      this.root.add(deer.root);
    }

    // 2. Royal Victorian Baroque Filigree Sleigh (emerald-velvet hull + swan-neck gold scrollwork + hanging lanterns!)
    this.buildBaroqueSleigh();
    this.sleighPivot.position.set(0, -0.34, -4.3);
    this.root.add(this.sleighPivot);

    // 3. Real-Time Dynamic Catenary Golden Reins (8 articulated harness lines linked to actual bouncing collars!)
    this.buildDynamicReins();

    // 4. Sweeping 3D Helical Flight Path: Swoops in -> Circles the Christmas Tree 1.35 full turns -> Soars past the Star Topper!
    const pathPts: THREE.Vector3[] = [];
    const samples = 26;
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const angle = -2.35 + u * Math.PI * 2.65;
      const entryPull = Math.pow(1 - Math.min(1, u * 4.8), 2) * 18.0;
      const exitRise = Math.pow(Math.max(0, (u - 0.80) / 0.20), 1.8);
      const radius = 11.6 + Math.sin(u * Math.PI * 2.0) * 1.1 + entryPull + exitRise * 19.0;
      const y = -1.5 + u * 10.6 + Math.sin(u * Math.PI * 3.0) * 0.65 + exitRise * 7.2;
      pathPts.push(new THREE.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius));
    }
    this.orbitCurve = new THREE.CatmullRomCurve3(pathPts, false, 'centripetal', 0.5);

    // 5. Lush Golden-Emerald Stardust & Hoof-Spark Wake Pool
    this.trailPos = new Float32Array(this.trailCount * 3);
    this.trailCol = new Float32Array(this.trailCount * 3);
    this.trailAlpha = new Float32Array(this.trailCount);
    this.trailVel = new Float32Array(this.trailCount * 3);

    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3));
    tGeo.setAttribute('color', new THREE.BufferAttribute(this.trailCol, 3));
    tGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.trailAlpha, 1));

    const tMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: {
        uPixelRatio: sharedReindeerPixelRatioUniform
      },
      vertexShader: /* glsl */ `
        attribute float aAlpha;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          vAlpha = aAlpha;
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((1.2 + aAlpha * 2.5) * uPixelRatio * (92.0 / max(4.0, -mv.z)), 1.0, 13.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float core = exp(-d * d * 34.0);
          float star = (exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 6.5) + exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 6.5)) * 0.22;
          float halo = pow(max(0.0, 1.0 - d * 2.0), 2.5) * 0.34;
          gl_FragColor = vec4(vColor, (core * 0.80 + star + halo) * vAlpha * 0.44);
        }
      `
    });
    this.trailPoints = new THREE.Points(tGeo, tMat);
    this.root.visible = false;
  }

  public setPixelRatio(pr: number): void {
    sharedReindeerPixelRatioUniform.value = pr;
  }

  private buildBaroqueSleigh(): void {
    // 1. Twin Sculpted S-Scroll Curled Runners + Baroque Filigree Side Walls + Swan-Neck Prow
    for (const side of [-1, 1]) {
      const x = side * 0.98;

      // Iconic curled royal sleigh runner with tight front spiral scroll
      const runnerPts = [
        new THREE.Vector3(x, -0.82, -2.35),
        new THREE.Vector3(x, -0.86, -0.55),
        new THREE.Vector3(x, -0.82, 1.15),
        new THREE.Vector3(x, -0.42, 2.05),
        new THREE.Vector3(x, 0.24, 2.18),
        new THREE.Vector3(x, 0.52, 1.72),
        new THREE.Vector3(x, 0.28, 1.48)
      ];
      this.sleighPivot.add(createFiligreeCurve(runnerPts, 195, 0.06, 610 + side, 0xffe8a6, 1.06, 0.68));

      // Sweeping baroque upper rail (high scalloped backrest -> graceful waist dip -> swan-neck prow)
      const railPts = [
        new THREE.Vector3(x * 0.94, 1.44, -2.02),
        new THREE.Vector3(x, 1.06, -1.48),
        new THREE.Vector3(x, 0.38, -0.52),
        new THREE.Vector3(x, 0.34, 0.62),
        new THREE.Vector3(x * 0.90, 0.82, 1.46),
        new THREE.Vector3(x * 0.72, 1.04, 1.74),
        new THREE.Vector3(x * 0.66, 0.86, 1.56)
      ];
      this.sleighPivot.add(createFiligreeCurve(railPts, 185, 0.07, 620 + side, 0xf8d172, 1.02, 0.65));

      // Lower hull trim rail
      const lowerRail = [
        new THREE.Vector3(x * 0.92, -0.18, -1.85),
        new THREE.Vector3(x * 0.96, -0.26, -0.30),
        new THREE.Vector3(x * 0.92, -0.18, 1.18),
        new THREE.Vector3(x * 0.76, 0.34, 1.62)
      ];
      this.sleighPivot.add(createFiligreeCurve(lowerRail, 110, 0.05, 625 + side, 0xe8ab3c, 0.9, 0.48));

      // Ornamental S-scroll filigree struts linking hull to runners
      const strutSpecs = [
        [
          new THREE.Vector3(x, -0.84, -1.42),
          new THREE.Vector3(x, -0.48, -1.60),
          new THREE.Vector3(x, -0.14, -1.32)
        ],
        [
          new THREE.Vector3(x, -0.84, -0.25),
          new THREE.Vector3(x, -0.52, -0.05),
          new THREE.Vector3(x, -0.20, -0.25)
        ],
        [
          new THREE.Vector3(x, -0.80, 0.92),
          new THREE.Vector3(x, -0.46, 1.12),
          new THREE.Vector3(x, -0.10, 0.96)
        ]
      ];
      strutSpecs.forEach((pts, sIdx) => {
        this.sleighPivot.add(createFiligreeCurve(pts, 38, 0.04, 630 + side * 7 + sIdx, 0xedb444, 0.85, 0.52));
      });

      // Decorative baroque side-panel scroll flourish
      const sideScroll = [
        new THREE.Vector3(x, 0.05, -1.25),
        new THREE.Vector3(x, 0.32, -0.78),
        new THREE.Vector3(x, 0.02, -0.15),
        new THREE.Vector3(x, 0.24, 0.52),
        new THREE.Vector3(x, 0.14, 1.05)
      ];
      this.sleighPivot.add(createFiligreeCurve(sideScroll, 75, 0.04, 640 + side, 0x6ee7b7, 0.82, 0.42));

      // Delicate Curved Golden Lantern Bracket + Glowing Volumetric Carriage Lantern at front bow!
      const bracket = [
        new THREE.Vector3(x * 0.92, 0.62, 1.24),
        new THREE.Vector3(x * 1.12, 0.96, 1.44),
        new THREE.Vector3(x * 1.06, 0.86, 1.50)
      ];
      this.sleighPivot.add(createFiligreeCurve(bracket, 26, 0.03, 646 + side, 0xffe8a6, 0.8, 0.55));

      const lanternGlow = createSoftStarGlow(1.05, 0xffd56e, 0xfff9e6, 0.86);
      lanternGlow.position.set(x * 1.06, 0.78, 1.50);
      this.sleighPivot.add(lanternGlow);

      // Trail emitter anchor at rear tip of each runner
      const anchor = new THREE.Object3D();
      anchor.position.set(x, -0.82, -2.35);
      this.sleighPivot.add(anchor);
      this.runnerAnchors.push(anchor);
    }

    // 2. Sculpted Regal Backrest Crown Arch & Swan-Neck Prow Crossbar
    const crownArch = [
      new THREE.Vector3(-0.92, 1.44, -2.02),
      new THREE.Vector3(-0.46, 1.66, -2.14),
      new THREE.Vector3(0.0, 1.76, -2.18),
      new THREE.Vector3(0.46, 1.66, -2.14),
      new THREE.Vector3(0.92, 1.44, -2.02)
    ];
    this.sleighPivot.add(createFiligreeCurve(crownArch, 95, 0.05, 654, 0xfff0c0, 1.0, 0.66));

    const prowArch = [
      new THREE.Vector3(-0.72, 1.04, 1.74),
      new THREE.Vector3(0.0, 1.16, 1.88),
      new THREE.Vector3(0.72, 1.04, 1.74)
    ];
    this.sleighPivot.add(createFiligreeCurve(prowArch, 68, 0.05, 655, 0xffe8a6, 0.98, 0.62));

    // Exact bow ring anchors for dynamic golden reins
    this.sleighReinLeft.position.set(-0.70, 0.86, 1.62);
    this.sleighReinRight.position.set(0.70, 0.86, 1.62);
    this.sleighPivot.add(this.sleighReinLeft, this.sleighReinRight);

    // 3. Lofted Emerald-Velvet & Burnished-Gold Sleigh Hull Body (sculpted boat-like taper, NOT a blob!)
    const hullBody = createSculptedLoft(
      [
        { x: 0, y: 0.72, z: -1.96, rx: 0.86, ry: 0.62, color: 0xdca032 },
        { x: 0, y: 0.26, z: -1.10, rx: 0.92, ry: 0.48, color: 0x0e6b4a },
        { x: 0, y: 0.12, z: -0.05, rx: 0.92, ry: 0.36, color: 0x0b583c },
        { x: 0, y: 0.18, z: 0.98, rx: 0.84, ry: 0.38, color: 0x127852 },
        { x: 0, y: 0.66, z: 1.66, rx: 0.64, ry: 0.32, color: 0xf4c55c }
      ],
      880,
      660,
      0.96,
      false
    );
    this.sleighPivot.add(hullBody);

    // 4. Miniature Filigree Wrapped Gift Boxes & Glowing Starlight Gift Pile in Rear Bay
    const giftSpecs = [
      { pos: [-0.32, 0.74, -1.18], size: [0.56, 0.52, 0.56], rotY: 0.18, col: 0xf7cf74 },
      { pos: [0.34, 0.78, -1.04], size: [0.52, 0.60, 0.50], rotY: -0.26, col: 0x34d399 },
      { pos: [0.02, 1.06, -1.26], size: [0.46, 0.44, 0.46], rotY: 0.42, col: 0xffe8a6 }
    ];
    const gLineVerts: number[] = [];
    for (const g of giftSpecs) {
      const [wx, wy, wz] = g.size;
      const hx = wx * 0.5;
      const hy = wy * 0.5;
      const hz = wz * 0.5;
      const cs = Math.cos(g.rotY);
      const sn = Math.sin(g.rotY);
      const xf = (lx: number, ly: number, lz: number): [number, number, number] => [
        g.pos[0] + lx * cs - lz * sn,
        g.pos[1] + ly,
        g.pos[2] + lx * sn + lz * cs
      ];
      const corners: [number, number, number][] = [
        xf(-hx, -hy, -hz), xf(hx, -hy, -hz), xf(hx, -hy, hz), xf(-hx, -hy, hz),
        xf(-hx, hy, -hz), xf(hx, hy, -hz), xf(hx, hy, hz), xf(-hx, hy, hz)
      ];
      const edges = [
        [0, 1], [1, 2], [2, 3], [3, 0],
        [4, 5], [5, 6], [6, 7], [7, 4],
        [0, 4], [1, 5], [2, 6], [3, 7]
      ];
      for (const [a, b] of edges) {
        gLineVerts.push(...corners[a], ...corners[b]);
      }
      // Crossed gift ribbon lines across top
      const r1 = xf(0, hy + 0.02, -hz);
      const r2 = xf(0, hy + 0.02, hz);
      const r3 = xf(-hx, hy + 0.02, 0);
      const r4 = xf(hx, hy + 0.02, 0);
      gLineVerts.push(...r1, ...r2, ...r3, ...r4);
    }
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute(gLineVerts, 3));
    this.sleighPivot.add(
      new THREE.LineSegments(
        gGeo,
        new THREE.LineBasicMaterial({
          color: 0xffe8a6,
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      )
    );

    // Iconic overflowing vintage Christmas toy sack cinched with golden rope behind Santa!
    const toySack = createSculptedLoft(
      [
        { x: 0, y: 0.42, z: -1.48, rx: 0.68, ry: 0.56, color: 0x8a521e },
        { x: 0, y: 0.86, z: -1.36, rx: 0.78, ry: 0.66, color: 0xb67630 },
        { x: 0, y: 1.32, z: -1.24, rx: 0.46, ry: 0.42, color: 0xd49642 },
        { x: 0, y: 1.54, z: -1.16, rx: 0.22, ry: 0.20, color: 0xffdf78 }, // Cinch neck
        { x: 0, y: 1.70, z: -1.10, rx: 0.36, ry: 0.30, color: 0xc81e1e }  // Overflowing red/gold toy top
      ],
      480,
      670,
      1.02,
      true,
      0xffe49c,
      0.34,
      { normalBlend: true, alphaScale: 0.86, rimColor: 0xffe49c, rimStrength: 0.20 }
    );
    this.sleighPivot.add(toySack);

    // 5. Iconic Royal Crimson-and-White Santa Claus standing tall & proud at the sleigh helm!
    this.santa = new ArticulatedSanta();
    this.santa.root.position.set(0, 0.50, 0.24);
    this.santa.root.scale.setScalar(1.24);
    this.sleighPivot.add(this.santa.root);

    // 6. Flowing Royal-Crimson & Snow-Fur-Trimmed Santa Cloak streaming from his shoulders!
    const mCount = 340;
    this.mantleBasePos = new Float32Array(mCount * 3);
    const mPos = new Float32Array(mCount * 3);
    const mCol = new Float32Array(mCount * 3);
    const mSz = new Float32Array(mCount);
    const mRand = mulberry32(688);
    const cCrimson = new THREE.Color(0xc81e1e);
    const cWhiteTrim = new THREE.Color(0xffffff);
    const cGoldEdge = new THREE.Color(0xffe6a0);
    const cMix = new THREE.Color();

    for (let i = 0; i < mCount; i++) {
      const u = mRand(); // 0 at Santa's shoulders -> 1 trailing behind in winter wind
      const v = (mRand() - 0.5) * 2.0; // left/right cape width
      const bx = v * (0.56 + u * 0.64);
      const by = 1.72 - u * 0.58 + Math.cos(v * 1.4) * 0.14;
      const bz = -0.06 - u * 2.85;
      this.mantleBasePos[i * 3] = bx;
      this.mantleBasePos[i * 3 + 1] = by;
      this.mantleBasePos[i * 3 + 2] = bz;
      mPos[i * 3] = bx;
      mPos[i * 3 + 1] = by;
      mPos[i * 3 + 2] = bz;

      if (Math.abs(v) > 0.80 || u > 0.88) {
        cMix.lerpColors(cWhiteTrim, cGoldEdge, mRand() * 0.35);
      } else {
        cMix.copy(cCrimson).multiplyScalar(0.85 + mRand() * 0.25);
      }
      mCol[i * 3] = cMix.r;
      mCol[i * 3 + 1] = cMix.g;
      mCol[i * 3 + 2] = cMix.b;
      mSz[i] = (0.85 + mRand() * 0.90) * (1.0 - u * 0.28);
    }
    this.mantleGeo = new THREE.BufferGeometry();
    this.mantleGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    this.mantleGeo.setAttribute('color', new THREE.BufferAttribute(mCol, 3));
    this.mantleGeo.setAttribute('aSize', new THREE.BufferAttribute(mSz, 1));
    const mMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexColors: true,
      uniforms: { uPixelRatio: sharedReindeerPixelRatioUniform },
      vertexShader: /* glsl */ `
        attribute float aSize;
        uniform float uPixelRatio;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (68.0 / max(4.0, -mv.z)), 1.1, 9.2);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float g = exp(-d * d * 28.0);
          gl_FragColor = vec4(vColor, g * 0.78);
        }
      `
    });
    this.sleighPivot.add(new THREE.Points(this.mantleGeo, mMat));
  }

  private buildDynamicReins(): void {
    const segs = 14;
    const sparkCount = 18;
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xf7cf74,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sparkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: sharedReindeerTimeUniform,
        uPixelRatio: sharedReindeerPixelRatioUniform
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTw;
        void main() {
          vTw = 0.68 + 0.32 * sin(uTime * 5.2 + aPhase);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(1.35 * uPixelRatio * (68.0 / max(4.0, -mv.z)), 1.2, 7.8);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vTw;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float g = exp(-d * d * 36.0);
          gl_FragColor = vec4(vec3(1.0, 0.92, 0.68), g * vTw * 0.58);
        }
      `
    });

    this.deerList.forEach((deer, dIdx) => {
      for (const isRight of [false, true]) {
        const linePos = new Float32Array((segs + 1) * 3);
        const lineGeo = new THREE.BufferGeometry();
        const lineAttr = new THREE.BufferAttribute(linePos, 3);
        lineGeo.setAttribute('position', lineAttr);
        this.root.add(new THREE.Line(lineGeo, lineMat));

        const sparkPos = new Float32Array(sparkCount * 3);
        const sparkPh = new Float32Array(sparkCount);
        for (let i = 0; i < sparkCount; i++) sparkPh[i] = i * 0.85 + dIdx * 1.7 + (isRight ? 0.9 : 0);
        const sparkGeo = new THREE.BufferGeometry();
        const sparkAttr = new THREE.BufferAttribute(sparkPos, 3);
        sparkGeo.setAttribute('position', sparkAttr);
        sparkGeo.setAttribute('aPhase', new THREE.BufferAttribute(sparkPh, 1));
        this.root.add(new THREE.Points(sparkGeo, sparkMat));

        this.dynamicReins.push({
          deer,
          isRight,
          sleighAnchor: isRight ? this.sleighReinRight : this.sleighReinLeft,
          lineAttr,
          sparkAttr,
          phase: dIdx * 1.4 + (isRight ? 0.6 : 0.0)
        });
      }
    });
  }

  private updateDynamicRigDetails(ambientTime: number): void {
    // 1. Update billowing royal cape streaming from Santa's shoulders in rushing wind
    const mAttr = this.mantleGeo.attributes.position as THREE.BufferAttribute;
    const arr = mAttr.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const bx = this.mantleBasePos[i];
      const by = this.mantleBasePos[i + 1];
      const bz = this.mantleBasePos[i + 2];
      const tailDist = Math.max(0, -0.06 - bz) / 2.85;
      arr[i] = bx + Math.sin(ambientTime * 6.5 - tailDist * 5.2 + by * 2.0) * 0.26 * tailDist;
      arr[i + 1] = by + Math.cos(ambientTime * 5.8 - tailDist * 4.6 + bx * 2.5) * 0.18 * tailDist;
      arr[i + 2] = bz;
    }
    mAttr.needsUpdate = true;

    // 2. Update all 8 golden reins in root-local space: Santa's gloved driver hand -> sleigh prow ring -> galloping collar!
    const invRoot = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    this.santa.reinHandAnchor.getWorldPosition(this.tmpHand).applyMatrix4(invRoot);

    const sampleReinPoint = (u: number, phase: number, sag: number): [number, number, number] => {
      // First 16% runs tautly from Santa's gloved hand to the gilded sleigh prow ring;
      // remaining 84% sweeps forward in a graceful wind-rippled catenary to each reindeer's collar!
      if (u <= 0.16) {
        const k = u / 0.16;
        return [
          THREE.MathUtils.lerp(this.tmpHand.x, this.tmpStart.x, k),
          THREE.MathUtils.lerp(this.tmpHand.y, this.tmpStart.y, k) + Math.sin(k * Math.PI) * 0.06,
          THREE.MathUtils.lerp(this.tmpHand.z, this.tmpStart.z, k)
        ];
      }
      const f = (u - 0.16) / 0.84;
      const catenary = 4.0 * f * (1.0 - f);
      const ripple = Math.sin(ambientTime * 7.2 - f * 6.2 + phase) * 0.055 * catenary;
      return [
        THREE.MathUtils.lerp(this.tmpStart.x, this.tmpEnd.x, f) + ripple * 0.6,
        THREE.MathUtils.lerp(this.tmpStart.y, this.tmpEnd.y, f) - sag * catenary + ripple,
        THREE.MathUtils.lerp(this.tmpStart.z, this.tmpEnd.z, f)
      ];
    };

    for (const r of this.dynamicReins) {
      r.sleighAnchor.getWorldPosition(this.tmpStart).applyMatrix4(invRoot);
      const collarAnchor = r.isRight ? r.deer.collarRightAnchor : r.deer.collarLeftAnchor;
      collarAnchor.getWorldPosition(this.tmpEnd).applyMatrix4(invRoot);

      const dist = this.tmpStart.distanceTo(this.tmpEnd);
      const sag = Math.min(0.68, dist * 0.055);
      const lineCount = r.lineAttr.count;

      for (let i = 0; i < lineCount; i++) {
        const u = i / (lineCount - 1);
        const [x, y, z] = sampleReinPoint(u, r.phase, sag);
        r.lineAttr.setXYZ(i, x, y, z);
      }
      r.lineAttr.needsUpdate = true;

      const spCount = r.sparkAttr.count;
      for (let i = 0; i < spCount; i++) {
        const u = (i + 0.5) / spCount;
        const [x, y, z] = sampleReinPoint(u, r.phase, sag);
        r.sparkAttr.setXYZ(i, x, y, z);
      }
      r.sparkAttr.needsUpdate = true;
    }
  }

  private emitSpark(worldPos: THREE.Vector3, isEmeraldHint: boolean): void {
    const idx = this.trailCursor % this.trailCount;
    this.trailCursor++;
    this.trailPos[idx * 3] = worldPos.x + (Math.random() - 0.5) * 0.48;
    this.trailPos[idx * 3 + 1] = worldPos.y + (Math.random() - 0.5) * 0.42;
    this.trailPos[idx * 3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.48;
    this.trailVel[idx * 3] = (Math.random() - 0.5) * 1.15;
    this.trailVel[idx * 3 + 1] = -0.32 - Math.random() * 0.52;
    this.trailVel[idx * 3 + 2] = (Math.random() - 0.5) * 1.15;

    const c = isEmeraldHint
      ? new THREE.Color(0x34d399)
      : Math.random() < 0.48
        ? new THREE.Color(0xf8dc92)
        : new THREE.Color(0xdca032);
    this.trailCol[idx * 3] = c.r;
    this.trailCol[idx * 3 + 1] = c.g;
    this.trailCol[idx * 3 + 2] = c.b;
    this.trailAlpha[idx] = 0.88;
  }

  public clearTrail(): void {
    this.trailAlpha.fill(0);
    this.trailPoints.geometry.attributes.aAlpha.needsUpdate = true;
  }

  public getPositionAt(progress: number, out: THREE.Vector3): THREE.Vector3 {
    return this.orbitCurve.getPoint(Math.max(0, Math.min(1, progress)), out);
  }

  // Scene 2 Mode: Monumental high-altitude flight gliding & banking over the rushing Aurora Cloud Sea!
  public updateSkyFlight(dt: number, ambientTime: number, progress: number): THREE.Vector3 {
    sharedReindeerTimeUniform.value = ambientTime;
    let dirty = false;
    for (let i = 0; i < this.trailCount; i++) {
      if (this.trailAlpha[i] > 0.004) {
        this.trailAlpha[i] = Math.max(0, this.trailAlpha[i] - dt * 0.56);
        this.trailPos[i * 3] += this.trailVel[i * 3] * dt;
        this.trailPos[i * 3 + 1] += this.trailVel[i * 3 + 1] * dt;
        this.trailPos[i * 3 + 2] += (this.trailVel[i * 3 + 2] - 15.0) * dt;
        dirty = true;
      }
    }

    this.root.visible = true;
    const swayX = Math.sin(progress * Math.PI * 1.8) * 1.8;
    const climbY = 0.55 + Math.sin(progress * Math.PI * 1.4) * 1.0 - Math.pow(Math.max(0, (progress - 0.78) / 0.22), 2.0) * 3.5;
    const zOffset = -2.6 + progress * 3.2;

    this.root.position.set(swayX, climbY, zOffset);
    const bank = -Math.cos(progress * Math.PI * 2.0) * 0.14;
    const pitch = Math.max(0, (progress - 0.75) / 0.25) * 0.34 - Math.cos(progress * Math.PI * 1.5) * 0.075;
    this.root.rotation.set(pitch, 0, bank);

    for (const deer of this.deerList) {
      deer.updateGallop(ambientTime * 1.12);
    }
    this.santa.update(ambientTime);
    this.sleighPivot.rotation.x = Math.sin(ambientTime * 5.0) * 0.045;
    this.sleighPivot.rotation.z = Math.cos(ambientTime * 4.2) * 0.055;

    this.root.updateMatrixWorld(true);
    this.updateDynamicRigDetails(ambientTime);

    // Subtle trail of golden magic stardust drifting from Santa's waving hand!
    if (Math.random() < 0.45) {
      this.santa.waveHandAnchor.getWorldPosition(this.tmpVec);
      this.emitSpark(this.tmpVec, false);
      dirty = true;
    }

    for (const anchor of this.runnerAnchors) {
      anchor.getWorldPosition(this.tmpVec);
      this.emitSpark(this.tmpVec, false);
      this.emitSpark(this.tmpVec, Math.random() < 0.22);
      dirty = true;
    }
    // Emit sparkling hoof magic dust from two galloping stags per frame
    for (let k = 0; k < 2; k++) {
      const hoofDeer = this.deerList[(Math.floor(ambientTime * 22) + k * 2) % this.deerList.length];
      hoofDeer.getHoofWorldPosition((Math.floor(ambientTime * 28) + k) % 4, this.tmpVec);
      this.emitSpark(this.tmpVec, false);
      dirty = true;
    }

    if (dirty) {
      this.trailPoints.geometry.attributes.position.needsUpdate = true;
      this.trailPoints.geometry.attributes.color.needsUpdate = true;
      this.trailPoints.geometry.attributes.aAlpha.needsUpdate = true;
    }

    return this.root.position;
  }

  public update(dt: number, ambientTime: number, active: boolean, progress: number): void {
    sharedReindeerTimeUniform.value = ambientTime;
    let dirty = false;
    for (let i = 0; i < this.trailCount; i++) {
      if (this.trailAlpha[i] > 0.004) {
        this.trailAlpha[i] = Math.max(0, this.trailAlpha[i] - dt * 0.42);
        this.trailPos[i * 3] += this.trailVel[i * 3] * dt;
        this.trailPos[i * 3 + 1] += this.trailVel[i * 3 + 1] * dt;
        this.trailPos[i * 3 + 2] += this.trailVel[i * 3 + 2] * dt;
        dirty = true;
      }
    }

    this.root.visible = active;
    if (active) {
      const p = Math.max(0.001, Math.min(0.999, progress));
      const pos = this.orbitCurve.getPoint(p);
      const tangent = this.orbitCurve.getTangent(p).normalize();

      this.root.position.copy(pos);
      const lookTarget = pos.clone().add(tangent);
      this.root.lookAt(lookTarget);
      this.root.rotateZ(-0.22);

      for (const deer of this.deerList) {
        deer.updateGallop(ambientTime);
      }
      this.santa.update(ambientTime);
      this.sleighPivot.rotation.x = Math.sin(ambientTime * 4.5) * 0.04;
      this.sleighPivot.rotation.z = Math.cos(ambientTime * 3.8) * 0.05;

      this.root.updateMatrixWorld(true);
      this.updateDynamicRigDetails(ambientTime);

      if (Math.random() < 0.42) {
        this.santa.waveHandAnchor.getWorldPosition(this.tmpVec);
        this.emitSpark(this.tmpVec, false);
        dirty = true;
      }

      for (const anchor of this.runnerAnchors) {
        anchor.getWorldPosition(this.tmpVec);
        this.emitSpark(this.tmpVec, false);
        this.emitSpark(this.tmpVec, Math.random() < 0.18);
        dirty = true;
      }

      for (let k = 0; k < 2; k++) {
        const hoofDeer = this.deerList[(Math.floor(ambientTime * 18) + k * 2) % this.deerList.length];
        hoofDeer.getHoofWorldPosition((Math.floor(ambientTime * 24) + k) % 4, this.tmpVec);
        this.emitSpark(this.tmpVec, false);
        dirty = true;
      }
    }

    if (dirty) {
      this.trailPoints.geometry.attributes.position.needsUpdate = true;
      this.trailPoints.geometry.attributes.color.needsUpdate = true;
      this.trailPoints.geometry.attributes.aAlpha.needsUpdate = true;
    }
  }
}
