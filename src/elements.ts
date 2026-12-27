import * as THREE from 'three';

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

// ==================== 1. LUMINOUS CRESCENT MOON WITH LUNAR MARIA & EARTHSHINE ====================
export function createCrescentMoon(): { group: THREE.Group; uniforms: Record<string, THREE.IUniform> } {
  const group = new THREE.Group();
  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uOpacity: { value: 1.0 }
  };

  // Procedural antialiased crescent moon with delicate lunar maria, subtle earthshine sphere, & atmospheric mist
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mvCenter.xy += position.xy;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec2(4.2, 1.9);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(p);
        if (d >= 1.0) discard;

        // Main lunar disk & graceful shadow cut for slender waxing crescent
        float rOuter = 0.245;
        float dMain = length(p);
        float dCut = length(p - vec2(0.112, 0.062));
        float mainDisk = smoothstep(rOuter + 0.010, rOuter - 0.010, dMain);
        float cutDisk = smoothstep(rOuter * 0.89 + 0.015, rOuter * 0.89 - 0.015, dCut);
        float crescent = clamp(mainDisk - cutDisk, 0.0, 1.0);

        // Subtle lunar maria surface variation & sunlit outer limb sheen
        float maria = fbm(p * 11.0 + vec2(2.3, 1.1));
        float surfaceShade = 0.82 + 0.24 * smoothstep(0.28, 0.78, maria);
        float rimGlow = smoothstep(rOuter * 0.72, rOuter, dMain) * crescent * 0.26;

        // Whisper-soft earthshine on the shadowed lunar hemisphere so it reads as a true celestial sphere
        float earthshine = mainDisk * (1.0 - crescent) * (0.045 + 0.025 * maria);
        float earthRim = smoothstep(rOuter * 0.84, rOuter, dMain) * mainDisk * (1.0 - crescent) * 0.04;

        // Atmospheric winter mist drifting gently across the moonbeam halo
        float mistNoise = 0.82 + 0.18 * fbm(p * 3.4 + vec2(uTime * 0.04, -uTime * 0.02));
        float edgeMask = smoothstep(1.0, 0.26, d);
        float innerHalo = exp(-d * 4.8) * 0.34 * edgeMask * mistNoise;
        float outerMist = exp(-d * 2.1) * 0.11 * edgeMask * mistNoise;
        float shimmer = 0.95 + 0.05 * sin(uTime * 0.9);

        vec3 moonCol = vec3(1.0, 0.94, 0.80) * surfaceShade + vec3(0.14, 0.10, 0.04) * rimGlow;
        vec3 earthCol = vec3(0.36, 0.50, 0.46);
        vec3 haloCol = vec3(0.70, 0.82, 0.76);

        vec3 col = mix(haloCol, moonCol, clamp(crescent * 1.25 + innerHalo * 0.65, 0.0, 1.0));
        col = mix(col, earthCol, clamp((earthshine + earthRim) * 8.0, 0.0, 0.65));

        float alpha = (crescent * 0.95 + earthshine + earthRim + innerHalo + outerMist) * uOpacity * shimmer;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  const plane = new THREE.Mesh(new THREE.PlaneGeometry(16.0, 16.0), mat);
  group.add(plane);
  // Poised high in upper-right night sky, gracefully balancing the hero tree
  group.position.set(22.0, 18.5, -36.0);
  return { group, uniforms };
}

// ==================== 2. FEATHERED CHAMPAGNE-CRYSTAL BOKEH SNOWFLAKES ====================
// Soft shader-sculpted 6-fold snow crystals with warm champagne-pearl bokeh glow (zero harsh CAD wireframe lines!)
interface CrystalFlake {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  baseX: number;
  baseZ: number;
  startY: number;
  fallSpeed: number;
  rotSpeed: number;
  phase: number;
}

export class CrystallineSnowflakeSystem {
  public readonly group = new THREE.Group();
  private flakes: CrystalFlake[] = [];
  private sharedGeo: THREE.PlaneGeometry;

  constructor(count = 14) {
    this.sharedGeo = new THREE.PlaneGeometry(2.1, 2.1);

    const rand = mulberry32(202612);
    for (let i = 0; i < count; i++) {
      const phase = rand() * Math.PI * 2;
      const warmth = rand(); // blend from icy-jade pearl to warm champagne gold
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uRot: { value: phase },
          uWarmth: { value: warmth }
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying float vDepthFade;
          void main() {
            vUv = uv;
            // True camera-facing billboard so delicate 6-fold symmetry never collapses into an ugly edge-on needle
            vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            float scale = length(modelViewMatrix[0].xyz);
            mvCenter.xy += position.xy * scale;
            // Gently soften ultra-close flakes for natural macro bokeh feel
            vDepthFade = smoothstep(3.5, 11.0, -mvCenter.z);
            gl_Position = projectionMatrix * mvCenter;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          uniform float uRot;
          uniform float uWarmth;
          varying vec2 vUv;
          varying float vDepthFade;

          void main() {
            if (uOpacity <= 0.005) discard;
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r >= 1.0) discard;

            float c = cos(uRot);
            float s = sin(uRot);
            p = mat2(c, -s, s, c) * p;

            // 6-fold radial symmetry folded into one 60-degree wedge
            float a = atan(p.y, p.x);
            float sector = 1.04719755; // PI / 3
            float fa = abs(mod(a + sector * 0.5, sector) - sector * 0.5);
            vec2 q = vec2(cos(fa), sin(fa)) * r;

            // Softly feathered main crystal arm
            float armMask = smoothstep(0.80, 0.62, q.x);
            float spine = exp(-q.y * q.y * 420.0) * armMask;

            // Two delicate 60-degree dendrite side-veins
            vec2 b1 = q - vec2(0.30, 0.0);
            float d1Proj = b1.x * 0.5 + b1.y * 0.866025;
            float d1Perp = abs(-b1.x * 0.866025 + b1.y * 0.5);
            float branch1 = exp(-d1Perp * d1Perp * 520.0) * smoothstep(0.0, 0.04, d1Proj) * smoothstep(0.32, 0.16, d1Proj);

            vec2 b2 = q - vec2(0.54, 0.0);
            float d2Proj = b2.x * 0.5 + b2.y * 0.866025;
            float d2Perp = abs(-b2.x * 0.866025 + b2.y * 0.5);
            float branch2 = exp(-d2Perp * d2Perp * 560.0) * smoothstep(0.0, 0.03, d2Proj) * smoothstep(0.22, 0.10, d2Proj);

            // Inner hex diamond core & bokeh mist halo
            float hexDist = max(q.x * 0.866025 + q.y * 0.5, q.x);
            float hexRing = exp(-pow(hexDist - 0.19, 2.0) * 620.0) * 0.68;
            float centerJewel = exp(-r * r * 36.0) * 0.72;
            float bokehMist = exp(-r * r * 6.5) * 0.24 * smoothstep(1.0, 0.2, r);

            float crystal = clamp(spine * 0.82 + branch1 * 0.65 + branch2 * 0.58 + hexRing + centerJewel, 0.0, 1.0);
            float radialFade = smoothstep(1.0, 0.35, r);
            float twinkle = 0.78 + 0.22 * sin(uTime * 2.2 + uRot * 2.0);

            vec3 icePearl = vec3(0.84, 0.95, 0.91);
            vec3 champagne = vec3(1.0, 0.92, 0.74);
            vec3 col = mix(icePearl, champagne, 0.35 + uWarmth * 0.55);

            float alpha = (crystal * 0.54 + bokehMist) * radialFade * twinkle * (0.45 + 0.55 * vDepthFade) * uOpacity;
            gl_FragColor = vec4(col, alpha);
          }
        `
      });

      const mesh = new THREE.Mesh(this.sharedGeo, mat);

      // Keep delicate crystal snowflakes on the outer frame perimeter (clear of star topper & right-third finale text!)
      const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.3;
      const dist = 11.5 + rand() * 15.5;
      let bx = Math.cos(angle) * dist;
      let bz = Math.sin(angle) * dist;
      if (bx > 2.5 && bz > 2.5) {
        bx = -Math.abs(bx) - 3.0;
      }
      if (Math.abs(bx) < 3.6 && Math.abs(bz) < 4.5) {
        bx = bx >= 0 ? 5.2 : -5.2;
      }
      const scale = 0.52 + rand() * 0.56;
      mesh.scale.setScalar(scale);

      this.group.add(mesh);
      this.flakes.push({
        mesh,
        mat,
        baseX: bx,
        baseZ: bz,
        startY: -4.0 + rand() * 22.0,
        fallSpeed: 0.34 + rand() * 0.38,
        rotSpeed: (rand() > 0.5 ? 1 : -1) * (0.16 + rand() * 0.24),
        phase
      });
    }
  }

  public update(ambientTime: number, visibility: number): void {
    this.group.visible = visibility > 0.01;
    if (!this.group.visible) return;

    for (const f of this.flakes) {
      const y = (((f.startY - ambientTime * f.fallSpeed) + 6.0) % 24.0 + 24.0) % 24.0 - 6.0;
      const swayX = Math.sin(ambientTime * 0.42 + f.phase) * 1.15;
      const swayZ = Math.cos(ambientTime * 0.36 + f.phase * 1.2) * 1.15;
      f.mesh.position.set(f.baseX + swayX, y, f.baseZ + swayZ);
      f.mat.uniforms.uTime.value = ambientTime;
      f.mat.uniforms.uOpacity.value = 0.72 * visibility;
      f.mat.uniforms.uRot.value = f.phase + ambientTime * f.rotSpeed;
    }
  }
}

// ==================== 3. ETHEREAL AURORA STARDUST RIBBON STREAMS ====================
// Pure feathered stardust streams hugging the tree gracefully (zero harsh solid tubes crossing the finale typography!)
export class SilkLightRibbons {
  public readonly group = new THREE.Group();
  private uniforms: Record<string, THREE.IUniform>;
  private streams: THREE.Points[] = [];

  constructor() {
    this.uniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
    };

    const configs = [
      { radius: 6.4, turns: 2.6, yMin: -5.2, yMax: 7.4, phase: 0.0, colA: 0xf6c963, colB: 0x34d399 },
      { radius: 7.6, turns: 2.1, yMin: -4.4, yMax: 6.8, phase: 3.14, colA: 0xffe49c, colB: 0x10b981 }
    ];

    const rand = mulberry32(808808);

    for (const cfg of configs) {
      const count = 1600;
      const pos = new Float32Array(count * 3);
      const uAttr = new Float32Array(count);
      const sz = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        const u = i / count;
        const ang = u * Math.PI * 2 * cfg.turns + cfg.phase;
        const taper = 1.0 - u * 0.68;
        const r = cfg.radius * taper + (rand() - 0.5) * 0.45;
        const y = cfg.yMin + (cfg.yMax - cfg.yMin) * u + (rand() - 0.5) * 0.32;
        pos[i * 3] = Math.cos(ang) * r;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = Math.sin(ang) * r;
        uAttr[i] = u;
        sz[i] = 0.65 + rand() * 1.15;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('aU', new THREE.BufferAttribute(uAttr, 1));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: this.uniforms.uTime,
          uOpacity: this.uniforms.uOpacity,
          uPixelRatio: this.uniforms.uPixelRatio,
          uPhase: { value: cfg.phase },
          uColA: { value: new THREE.Color(cfg.colA) },
          uColB: { value: new THREE.Color(cfg.colB) }
        },
        vertexShader: /* glsl */ `
          attribute float aU;
          attribute float aSize;
          uniform float uTime;
          uniform float uPixelRatio;
          uniform float uPhase;
          varying float vPulse;
          varying float vEndFade;
          void main() {
            vPulse = pow(0.5 + 0.5 * sin(aU * 18.0 - uTime * 2.4 + uPhase), 2.4);
            vEndFade = smoothstep(0.0, 0.12, aU) * smoothstep(1.0, 0.88, aU);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(aSize * (0.75 + vPulse * 0.65) * uPixelRatio * (76.0 / max(4.0, -mv.z)), 1.1, 13.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOpacity;
          uniform vec3 uColA;
          uniform vec3 uColB;
          varying float vPulse;
          varying float vEndFade;
          void main() {
            if (uOpacity <= 0.005) discard;
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            float g = pow(max(0.0, 1.0 - d * 2.0), 2.3);
            vec3 col = mix(uColB, uColA, 0.42 + vPulse * 0.58);
            float alpha = g * (0.18 + vPulse * 0.55) * vEndFade * uOpacity * 0.58;
            gl_FragColor = vec4(col, alpha);
          }
        `
      });

      const pts = new THREE.Points(geo, mat);
      this.streams.push(pts);
      this.group.add(pts);
    }
  }

  public update(dt: number, ambientTime: number, opacity: number): void {
    this.uniforms.uTime.value = ambientTime;
    this.uniforms.uOpacity.value = opacity;
    this.group.visible = opacity > 0.005;
    if (this.group.visible) {
      this.streams[0].rotation.y += dt * 0.16;
      this.streams[1].rotation.y -= dt * 0.11;
    }
  }
}

// ==================== 4. ETHEREAL GOLDEN FIREFLY / STARLIGHT BOKEH ORBS ====================
// Replaces clunky yellow cylinder lanterns & yellow square windows with soft, cinematic Disney-grade rising light orbs!
export class RisingFireflyOrbs {
  public readonly points: THREE.Points;
  public readonly uniforms: Record<string, THREE.IUniform>;

  constructor(count = 140) {
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3); // speed, phase, size
    const rand = mulberry32(654321);

    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = 6.8 + rand() * 26.0;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = -6.0 + rand() * 24.0;
      pos[i * 3 + 2] = Math.sin(a) * r;

      seed[i * 3] = 0.38 + rand() * 0.62;
      seed[i * 3 + 1] = rand() * Math.PI * 2;
      seed[i * 3 + 2] = 1.6 + rand() * 2.8;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));

    this.uniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
    };

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTwinkle;
        varying float vFade;
        void main() {
          vec3 p = position;
          float speed = aSeed.x;
          float phase = aSeed.y;
          float sz = aSeed.z;

          // Gracefully rise from frozen lake toward aurora sky
          p.y = mod(p.y + uTime * speed + 6.0, 26.0) - 6.0;
          p.x += sin(uTime * 0.55 + phase + p.y * 0.15) * 1.4;
          p.z += cos(uTime * 0.48 + phase * 1.3 + p.y * 0.14) * 1.4;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vTwinkle = 0.55 + 0.45 * sin(uTime * 2.4 + phase * 2.1);
          vFade = smoothstep(-6.0, -2.5, p.y) * smoothstep(20.0, 14.5, p.y);
          gl_PointSize = clamp(sz * uPixelRatio * (108.0 / max(4.0, -mv.z)), 2.0, 28.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying float vTwinkle;
        varying float vFade;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;

          // Delicate 4-point star glint + silky circular golden bokeh halo (never a hard block!)
          float core = exp(-d * d * 42.0);
          float starH = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 6.5) * 0.45;
          float starV = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 6.5) * 0.45;
          float bokeh = pow(max(0.0, 1.0 - d * 2.0), 2.1) * 0.42;

          vec3 warmGold = vec3(1.0, 0.78, 0.34);
          vec3 champagne = vec3(1.0, 0.95, 0.80);
          vec3 col = mix(warmGold, champagne, clamp(core + starH + starV, 0.0, 1.0));
          float alpha = (core * 0.9 + starH + starV + bokeh) * vTwinkle * vFade * uOpacity * 0.82;
          gl_FragColor = vec4(col, alpha);
        }
      `
    });

    this.points = new THREE.Points(geo, mat);
  }

  public update(ambientTime: number, opacity: number): void {
    this.uniforms.uTime.value = ambientTime;
    this.uniforms.uOpacity.value = opacity;
    this.points.visible = opacity > 0.005;
  }
}

// ==================== 5. STARDUST FILIGREE CRYSTAL GIFTS (ZERO PLASTIC BOXES!) ====================
export function createStardustGifts(): { group: THREE.Group; uniforms: Record<string, THREE.IUniform> } {
  const group = new THREE.Group();
  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
  };

  const configs = [
    { x: -3.0, z: 2.4, s: 1.15, rot: 0.36 },
    { x: 2.7, z: 2.7, s: 1.28, rot: -0.44 },
    { x: -0.9, z: 3.9, s: 0.95, rot: 0.22 },
    { x: 3.8, z: -0.9, s: 1.08, rot: 0.72 },
    { x: -3.6, z: -1.3, s: 1.16, rot: -0.58 },
    { x: 0.9, z: -3.4, s: 1.0, rot: 0.48 }
  ];

  const rand = mulberry32(122577);
  const posList: number[] = [];
  const colList: number[] = [];
  const szList: number[] = [];
  const phList: number[] = [];

  const cEmerald = new THREE.Color(0x10b981);
  const cGold = new THREE.Color(0xf6c963);
  const cChampagne = new THREE.Color(0xfff1c4);

  const pushPt = (x: number, y: number, z: number, col: THREE.Color, size: number) => {
    posList.push(x, y, z);
    colList.push(col.r, col.g, col.b);
    szList.push(size);
    phList.push(rand() * Math.PI * 2);
  };

  for (const cfg of configs) {
    const hs = cfg.s * 0.5;
    const hh = cfg.s * 0.42;
    const cos = Math.cos(cfg.rot);
    const sin = Math.sin(cfg.rot);
    const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
      cfg.x + lx * cos - lz * sin,
      hh + ly,
      cfg.z + lx * sin + lz * cos
    ];

    // 12 crisp glowing emerald-gold wireframe edges of each gift
    const corners: [number, number, number][] = [
      [-hs, -hh, -hs], [hs, -hh, -hs], [hs, -hh, hs], [-hs, -hh, hs],
      [-hs, hh, -hs], [hs, hh, -hs], [hs, hh, hs], [-hs, hh, hs]
    ];
    const edges = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7]
    ];
    for (const [a, b] of edges) {
      const ca = corners[a];
      const cb = corners[b];
      for (let k = 0; k < 18; k++) {
        const t = k / 17;
        const [wx, wy, wz] = toWorld(
          ca[0] + (cb[0] - ca[0]) * t,
          ca[1] + (cb[1] - ca[1]) * t,
          ca[2] + (cb[2] - ca[2]) * t
        );
        pushPt(wx, wy, wz, cEmerald, 0.85 + rand() * 0.45);
      }
    }

    // Luminous golden cross-ribbons wrapping around all 4 sides & top
    for (let k = 0; k < 48; k++) {
      const t = (k / 47) * 2 - 1;
      // Ribbon 1 (X=0 plane)
      const [wx1, wy1, wz1] = toWorld(0, hh + 0.02, t * hs);
      pushPt(wx1, wy1, wz1, cGold, 1.05);
      const [wx2, wy2, wz2] = toWorld(t * hs, hh + 0.02, 0);
      pushPt(wx2, wy2, wz2, cGold, 1.05);
      // Vertical ribbon bands
      const [vx1, vy1, vz1] = toWorld(0, t * hh, hs + 0.01);
      pushPt(vx1, vy1, vz1, cGold, 0.95);
      const [vx2, vy2, vz2] = toWorld(0, t * hh, -hs - 0.01);
      pushPt(vx2, vy2, vz2, cGold, 0.95);
      const [vx3, vy3, vz3] = toWorld(hs + 0.01, t * hh, 0);
      pushPt(vx3, vy3, vz3, cGold, 0.95);
      const [vx4, vy4, vz4] = toWorld(-hs - 0.01, t * hh, 0);
      pushPt(vx4, vy4, vz4, cGold, 0.95);
    }

    // Sparkling double-loop ribbon bow on top
    for (let k = 0; k < 56; k++) {
      const a = (k / 56) * Math.PI * 2;
      const r = cfg.s * 0.24 * Math.abs(Math.sin(a * 2));
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r * 0.55;
      const ly = hh + 0.08 + Math.abs(Math.sin(a * 2)) * cfg.s * 0.16;
      const [wx, wy, wz] = toWorld(lx, ly, lz);
      pushPt(wx, wy, wz, cChampagne, 1.15);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posList, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colList, 3));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(szList, 1));
  geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phList, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = color;
        vTwinkle = 0.65 + 0.35 * sin(uTime * 3.0 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (74.0 / max(4.0, -mv.z)), 1.2, 14.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        if (uOpacity <= 0.01) discard;
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float g = pow(max(0.0, 1.0 - d * 2.0), 2.2);
        gl_FragColor = vec4(vColor, g * vTwinkle * uOpacity * 0.72);
      }
    `
  });

  group.add(new THREE.Points(geo, mat));
  group.position.y = -6.18;
  group.scale.setScalar(0.001);
  group.visible = false;
  return { group, uniforms };
}

// ==================== 6. DETERMINISTIC MULTI-TRAIL WEEPING-WILLOW FIREWORKS ====================
// 100% analytical kinematics from filmTime `t` -> works identically during live playback AND timeline scrubbing!
// Each burst fires 108 lush golden/emerald-gold weeping-willow trails with 10-segment gravity-drooping curves + sparkling tips!
interface ScheduledBurst {
  triggerTime: number;
  origin: THREE.Vector3;
  emeraldAccent: boolean;
  scale: number;
  seed: number;
}

interface AnalyticalBurst {
  spec: ScheduledBurst;
  group: THREE.Group;
  rocketLine: THREE.Line;
  lines: THREE.LineSegments;
  tips: THREE.Points;
  flash: THREE.Mesh;
  sparkCount: number;
  trailSteps: number;
  vel: Float32Array;
  baseColors: Float32Array;
  life: number;
}

export class WillowFireworkSystem {
  public readonly group = new THREE.Group();
  private bursts: AnalyticalBurst[] = [];
  private tipPixelRatioUniform = { value: Math.min(window.devicePixelRatio, 2) };

  constructor() {
    const schedule: ScheduledBurst[] = [
      { triggerTime: 22.0, origin: new THREE.Vector3(-12.2, 10.6, -9.0), emeraldAccent: false, scale: 1.35, seed: 7101 },
      { triggerTime: 23.2, origin: new THREE.Vector3(11.4, 11.8, -10.5), emeraldAccent: true, scale: 1.45, seed: 7202 },
      { triggerTime: 24.4, origin: new THREE.Vector3(-6.2, 12.6, -12.0), emeraldAccent: true, scale: 1.50, seed: 7303 },
      { triggerTime: 25.6, origin: new THREE.Vector3(13.0, 9.8, -8.0), emeraldAccent: false, scale: 1.32, seed: 7404 },
      { triggerTime: 26.8, origin: new THREE.Vector3(-1.4, 13.0, -13.0), emeraldAccent: true, scale: 1.55, seed: 7505 },
      { triggerTime: 28.0, origin: new THREE.Vector3(8.2, 11.2, -11.0), emeraldAccent: false, scale: 1.38, seed: 7606 },
      { triggerTime: 29.2, origin: new THREE.Vector3(-9.5, 11.4, -11.5), emeraldAccent: true, scale: 1.42, seed: 7707 }
    ];

    const sparkCount = 108;
    const trailSteps = 10; // 9 curving segments per weeping-willow streamer!

    const cGold = new THREE.Color('#f7c95c');
    const cAmber = new THREE.Color('#e08a19');
    const cChampagne = new THREE.Color('#fff2c4');
    const cEmerald = new THREE.Color('#34d399');

    for (const spec of schedule) {
      const rand = mulberry32(spec.seed);
      const bGroup = new THREE.Group();
      const segCount = sparkCount * (trailSteps - 1);
      const linePos = new Float32Array(segCount * 2 * 3);
      const lineCol = new Float32Array(segCount * 2 * 3);

      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
      lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
      const lineMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const lines = new THREE.LineSegments(lineGeo, lineMat);

      const tipPos = new Float32Array(sparkCount * 3);
      const tipCol = new Float32Array(sparkCount * 3);
      const tipSz = new Float32Array(sparkCount);
      const vel = new Float32Array(sparkCount * 3);
      const baseColors = new Float32Array(sparkCount * 3);

      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < sparkCount; i++) {
        const yNorm = 1 - (i / (sparkCount - 1)) * 2;
        const rSlice = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
        const theta = goldenAngle * i + (rand() - 0.5) * 0.22;

        const isInner = i % 4 === 0;
        const speed = (isInner ? 5.6 : 11.2) * spec.scale * (0.86 + rand() * 0.28);
        vel[i * 3] = Math.cos(theta) * rSlice * speed;
        vel[i * 3 + 1] = yNorm * speed + 1.8;
        vel[i * 3 + 2] = Math.sin(theta) * rSlice * speed;

        const c = spec.emeraldAccent && isInner ? cEmerald : i % 3 === 0 ? cChampagne : i % 2 === 0 ? cGold : cAmber;
        baseColors[i * 3] = c.r;
        baseColors[i * 3 + 1] = c.g;
        baseColors[i * 3 + 2] = c.b;
        tipCol[i * 3] = c.r;
        tipCol[i * 3 + 1] = c.g;
        tipCol[i * 3 + 2] = c.b;
        tipSz[i] = isInner ? 1.8 : 2.5 + rand() * 1.3;
      }

      const tipGeo = new THREE.BufferGeometry();
      tipGeo.setAttribute('position', new THREE.BufferAttribute(tipPos, 3));
      tipGeo.setAttribute('color', new THREE.BufferAttribute(tipCol, 3));
      tipGeo.setAttribute('aSize', new THREE.BufferAttribute(tipSz, 1));

      const tipMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexColors: true,
        uniforms: {
          uOpacity: { value: 1.0 },
          uPixelRatio: this.tipPixelRatioUniform
        },
        vertexShader: /* glsl */ `
          attribute float aSize;
          uniform float uPixelRatio;
          varying vec3 vColor;
          void main() {
            vColor = color;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(aSize * uPixelRatio * (155.0 / max(5.0, -mv.z)), 1.8, 18.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOpacity;
          varying vec3 vColor;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            float core = exp(-d * d * 30.0);
            float halo = pow(max(0.0, 1.0 - d * 2.0), 2.2) * 0.55;
            gl_FragColor = vec4(vColor, (core + halo) * uOpacity);
          }
        `
      });
      const tips = new THREE.Points(tipGeo, tipMat);

      const flashMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uPower: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            mv.xy += position.xy;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uPower;
          varying vec2 vUv;
          void main() {
            if (uPower <= 0.005) discard;
            float d = length((vUv - 0.5) * 2.0);
            if (d >= 1.0) discard;
            float g = exp(-d * 4.2) * smoothstep(1.0, 0.15, d);
            gl_FragColor = vec4(vec3(1.0, 0.88, 0.52), g * uPower);
          }
        `
      });
      const flash = new THREE.Mesh(new THREE.PlaneGeometry(13.0, 13.0), flashMat);
      flash.position.copy(spec.origin);

      // Ascending golden launch rocket streak (0.75s prior to detonation)
      const rocketGeo = new THREE.BufferGeometry();
      rocketGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      rocketGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1.0, 0.94, 0.72, 0.65, 0.36, 0.06]), 3));
      const rocketLine = new THREE.Line(
        rocketGeo,
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      rocketLine.visible = false;

      bGroup.add(rocketLine, lines, tips, flash);
      bGroup.visible = false;
      this.group.add(bGroup);

      this.bursts.push({
        spec,
        group: bGroup,
        rocketLine,
        lines,
        tips,
        flash,
        sparkCount,
        trailSteps,
        vel,
        baseColors,
        life: 3.4
      });
    }
  }

  public setPixelRatio(pr: number): void {
    this.tipPixelRatioUniform.value = pr;
  }

  public update(filmTime: number): void {
    const drag = 1.18;
    const gravity = 3.25;
    const trailSpan = 0.65;
    const launchDur = 0.78;

    for (const b of this.bursts) {
      const age = filmTime - b.spec.triggerTime;
      if (age < -launchDur || age >= b.life) {
        b.group.visible = false;
        continue;
      }
      b.group.visible = true;

      const ox = b.spec.origin.x;
      const oy = b.spec.origin.y;
      const oz = b.spec.origin.z;

      // Phase 1: Graceful ascending launch comet rising from behind the pine horizon
      if (age < 0) {
        const p = 1.0 + age / launchDur; // 0 -> 1
        const easeY = 1.0 - Math.pow(1.0 - p, 2.2);
        const startY = -5.5;
        const headY = startY + (oy - startY) * easeY;
        const tailP = Math.max(0, p - 0.18);
        const tailY = startY + (oy - startY) * (1.0 - Math.pow(1.0 - tailP, 2.2));
        const curveX = Math.sin(p * Math.PI) * 0.45 * (b.spec.seed % 2 === 0 ? 1 : -1);
        const tailX = Math.sin(tailP * Math.PI) * 0.45 * (b.spec.seed % 2 === 0 ? 1 : -1);

        const attr = b.rocketLine.geometry.attributes.position as THREE.BufferAttribute;
        attr.setXYZ(0, ox + curveX, headY, oz);
        attr.setXYZ(1, ox + tailX, tailY, oz);
        attr.needsUpdate = true;
        b.rocketLine.visible = true;
        (b.rocketLine.material as THREE.LineBasicMaterial).opacity = Math.sin(p * Math.PI) * 0.92;
        b.lines.visible = false;
        b.tips.visible = false;
        b.flash.visible = false;
        continue;
      }

      // Phase 2: Grand Weeping-Willow Detonation + Crackling Champagne Strobe!
      b.rocketLine.visible = false;
      b.lines.visible = true;
      b.tips.visible = true;
      b.flash.visible = true;

      const lifeT = age / b.life;
      const fade = Math.pow(1.0 - lifeT, 1.25);

      const tipPos = b.tips.geometry.attributes.position as THREE.BufferAttribute;
      const linePos = b.lines.geometry.attributes.position as THREE.BufferAttribute;
      const lineCol = b.lines.geometry.attributes.color as THREE.BufferAttribute;

      const eFactors: number[] = [];
      const gravDrops: number[] = [];
      for (let s = 0; s < b.trailSteps; s++) {
        const tau = Math.max(0, age - (s / (b.trailSteps - 1)) * trailSpan);
        const ef = (1.0 - Math.exp(-drag * tau)) / drag;
        eFactors.push(ef);
        gravDrops.push((gravity / drag) * (ef - tau));
      }

      let segPtr = 0;
      for (let i = 0; i < b.sparkCount; i++) {
        const vx = b.vel[i * 3];
        const vy = b.vel[i * 3 + 1];
        const vz = b.vel[i * 3 + 2];

        const hx = ox + vx * eFactors[0];
        const hy = oy + vy * eFactors[0] + gravDrops[0];
        const hz = oz + vz * eFactors[0];
        tipPos.setXYZ(i, hx, hy, hz);

        // Delicate crackling strobe boost on late-stage falling tips
        const strobe = lifeT > 0.48
          ? 0.65 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(age * 28.0 + i * 3.7), 4.0)
          : 1.0;

        const cr = b.baseColors[i * 3] * strobe;
        const cg = b.baseColors[i * 3 + 1] * strobe;
        const cb = b.baseColors[i * 3 + 2] * strobe;

        for (let s = 0; s < b.trailSteps - 1; s++) {
          const xA = ox + vx * eFactors[s];
          const yA = oy + vy * eFactors[s] + gravDrops[s];
          const zA = oz + vz * eFactors[s];

          const xB = ox + vx * eFactors[s + 1];
          const yB = oy + vy * eFactors[s + 1] + gravDrops[s + 1];
          const zB = oz + vz * eFactors[s + 1];

          const wA = Math.pow(1.0 - s / b.trailSteps, 1.1) * fade;
          const wB = Math.pow(1.0 - (s + 1) / b.trailSteps, 1.1) * fade;

          linePos.setXYZ(segPtr, xA, yA, zA);
          lineCol.setXYZ(segPtr, cr * wA, cg * wA, cb * wA);
          segPtr++;

          linePos.setXYZ(segPtr, xB, yB, zB);
          lineCol.setXYZ(segPtr, cr * wB, cg * wB, cb * wB);
          segPtr++;
        }
      }

      tipPos.needsUpdate = true;
      linePos.needsUpdate = true;
      lineCol.needsUpdate = true;

      const twinkle = 0.84 + 0.16 * Math.sin(age * 22.0);
      (b.tips.material as THREE.ShaderMaterial).uniforms.uOpacity.value = fade * twinkle * 0.98;
      (b.lines.material as THREE.LineBasicMaterial).opacity = fade * 0.94;
      (b.flash.material as THREE.ShaderMaterial).uniforms.uPower.value = Math.exp(-age * 7.2) * 0.80;
    }
  }
}
