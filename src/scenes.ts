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

// ==================== SCENE 1: VOLUMETRIC CELESTIAL NEBULA & CONSTELLATIONS ====================
// True layered FBM volumetric cosmic gas + razor-sharp star pinpoints + authentic star-anchored constellations.
// Core positioned slightly lower-center so the opening title floats cleanly over dark velvet cosmos!
export class CelestialNebulaScene {
  public readonly group = new THREE.Group();
  private nebulaUniforms: Record<string, THREE.IUniform>;
  private starUniforms: Record<string, THREE.IUniform>;
  private coreFlareUniforms: Record<string, THREE.IUniform>;
  private nebulaStars: THREE.Points;
  private coreCenter = new THREE.Vector3(0, -1.8, -10.0);

  constructor() {
    // 1. Volumetric FBM Cosmic Gas Cloud Backdrop (2 layered tilted planes for deep 3D parallax)
    this.nebulaUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 }
    };

    const makeGasLayer = (size: number, z: number, rotZ: number, phase: number, alphaScale: number) => {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: this.nebulaUniforms.uTime,
          uOpacity: this.nebulaUniforms.uOpacity,
          uPhase: { value: phase },
          uAlpha: { value: alphaScale }
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uOpacity;
          uniform float uPhase;
          uniform float uAlpha;
          varying vec2 vUv;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = hash(i);
            float b = hash(i + vec2(1.0, 0.0));
            float c = hash(i + vec2(0.0, 1.0));
            float d = hash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }
          float fbm(vec2 p) {
            float v = 0.0;
            float amp = 0.52;
            mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
            for (int i = 0; i < 5; i++) {
              v += amp * noise(p);
              p = rot * p * 2.05 + vec2(1.7, 9.2);
              amp *= 0.5;
            }
            return v;
          }

          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r >= 1.0) discard;

            // Spiral coordinate warp for cosmic galaxy dust filaments
            float ang = atan(p.y, p.x);
            float spiral = ang + r * 3.8 - uTime * 0.08 + uPhase;
            vec2 sp = vec2(cos(spiral), sin(spiral)) * r * 2.6;

            float f1 = fbm(sp + vec2(uTime * 0.03, -uTime * 0.02));
            float f2 = fbm(sp * 1.9 + vec2(f1 * 1.4) - vec2(uTime * 0.04));

            float armWave = 0.5 + 0.5 * cos(ang * 2.0 + r * 5.2 - uTime * 0.08 + uPhase);
            float density = smoothstep(0.24, 0.88, f1 * 0.55 + f2 * 0.55) * (0.45 + 0.55 * armWave);
            float radialMask = smoothstep(1.0, 0.14, r) * exp(-r * 1.25);

            vec3 deepObsidianTeal = vec3(0.008, 0.12, 0.10);
            vec3 richEmerald = vec3(0.024, 0.34, 0.21);
            vec3 antiqueGold = vec3(0.76, 0.50, 0.12);
            vec3 coreWarmth = vec3(0.96, 0.78, 0.36);

            vec3 col = mix(deepObsidianTeal, richEmerald, smoothstep(0.18, 0.65, f1));
            col = mix(col, antiqueGold, smoothstep(0.45, 0.85, f2) * exp(-r * 1.1));
            col = mix(col, coreWarmth, exp(-r * 4.2) * 0.52);

            float alpha = density * radialMask * uAlpha * uOpacity;
            gl_FragColor = vec4(col, alpha);
          }
        `
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
      mesh.position.set(this.coreCenter.x, this.coreCenter.y, z);
      mesh.rotation.set(-0.42, 0.08, rotZ);
      return mesh;
    };

    this.group.add(makeGasLayer(64, -10.5, 0.2, 0.0, 0.58));
    this.group.add(makeGasLayer(52, -9.2, 1.8, 2.4, 0.44));

    // 2. Crisp Pin-Point Spiral Star Dust (16,000 fine jeweled micro-stars, zero confetti blur!)
    const count = 16000;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    const ph = new Float32Array(count);
    const rand = mulberry32(1002026);

    const cDeepGreen = new THREE.Color(0x0c6b4d);
    const cGold = new THREE.Color(0xeab54f);
    const cChampagne = new THREE.Color(0xfff1c9);
    const tmp = new THREE.Color();

    const arms = 4;
    for (let i = 0; i < count; i++) {
      const arm = i % arms;
      const rNorm = Math.pow(rand(), 0.82);
      const r = 1.4 + rNorm * 27.0;
      const spin = rNorm * 4.1;
      const baseAng = (arm / arms) * Math.PI * 2 + spin;
      const spread = (0.28 + rNorm * 1.35) * (rand() - 0.5 + (rand() - 0.5));
      const ang = baseAng + spread / (r * 0.24 + 0.85);

      const gx = Math.cos(ang) * r;
      const gz = Math.sin(ang) * r;
      const gy = (rand() - 0.5) * (2.6 - rNorm * 1.1);

      const tilt = 0.52;
      pos[i * 3] = gx + this.coreCenter.x;
      pos[i * 3 + 1] = gy * Math.cos(tilt) - gz * Math.sin(tilt) + this.coreCenter.y;
      pos[i * 3 + 2] = gy * Math.sin(tilt) + gz * Math.cos(tilt) + this.coreCenter.z;

      if (rNorm < 0.26) {
        tmp.lerpColors(cChampagne, cGold, rNorm / 0.26);
      } else if (rNorm < 0.65) {
        tmp.lerpColors(cGold, cDeepGreen, (rNorm - 0.26) / 0.39);
      } else {
        tmp.copy(cDeepGreen).multiplyScalar(0.75 + rand() * 0.35);
      }
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;
      // Mostly delicate pinpoints + occasional bright jewel stars
      sz[i] = rand() < 0.08 ? 1.4 + rand() * 1.0 : 0.45 + rand() * 0.72;
      ph[i] = rand() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));

    this.starUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
    };

    const starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: this.starUniforms,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vColor = color;
          vTwinkle = 0.55 + 0.45 * sin(uTime * 2.4 + aPhase);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (88.0 / max(5.0, -mv.z)), 1.0, 11.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float core = exp(-d * d * 42.0);
          float halo = pow(max(0.0, 1.0 - d * 2.0), 2.8) * 0.35;
          gl_FragColor = vec4(vColor, (core * 0.92 + halo) * vTwinkle * 0.65);
        }
      `
    });
    this.nebulaStars = new THREE.Points(geo, starMat);
    this.group.add(this.nebulaStars);

    // 3. Authentic Astronomical Constellations framed cleanly in the upper-left & upper-right open sky (well clear of top bar!)
    const constellationChains: [number, number, number][][] = [
      // Left-sky Winter Crown / Cassiopeia open W-arc
      [[-20.5, 4.4, -15], [-16.8, 6.8, -14.5], [-13.4, 4.6, -15], [-10.2, 7.2, -14], [-7.2, 5.1, -14.5]],
      // Right-sky Northern Swan open constellation
      [[8.4, 5.2, -15], [12.0, 7.1, -14.5], [15.8, 5.0, -15], [19.4, 6.5, -15.5], [15.8, 5.0, -15], [14.6, 1.8, -15.5]]
    ];
    const linePts: number[] = [];
    const anchorPts: number[] = [];
    for (const chain of constellationChains) {
      for (let i = 0; i < chain.length; i++) {
        anchorPts.push(...chain[i]);
        if (i < chain.length - 1) {
          linePts.push(...chain[i], ...chain[i + 1]);
        }
      }
    }
    const cLineGeo = new THREE.BufferGeometry();
    cLineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
    this.group.add(
      new THREE.LineSegments(
        cLineGeo,
        new THREE.LineBasicMaterial({
          color: 0xdab464,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending
        })
      )
    );

    const anchorGeo = new THREE.BufferGeometry();
    anchorGeo.setAttribute('position', new THREE.Float32BufferAttribute(anchorPts, 3));
    const anchorMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: this.nebulaUniforms.uTime,
        uPixelRatio: this.starUniforms.uPixelRatio
      },
      vertexShader: /* glsl */ `
        uniform float uPixelRatio;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(24.0 * uPixelRatio * (18.0 / max(6.0, -mv.z)), 8.0, 32.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float core = exp(-d * d * 55.0);
          float h = exp(-abs(uv.y) * 32.0) * exp(-abs(uv.x) * 5.5) * 0.72;
          float v = exp(-abs(uv.x) * 32.0) * exp(-abs(uv.y) * 5.5) * 0.72;
          float glow = pow(max(0.0, 1.0 - d * 2.0), 2.5) * 0.35;
          float tw = 0.85 + 0.15 * sin(uTime * 2.4);
          gl_FragColor = vec4(vec3(1.0, 0.94, 0.78), (core + h + v + glow) * tw * 0.88);
        }
      `
    });
    this.group.add(new THREE.Points(anchorGeo, anchorMat));

    // 4. Calibrated Radiant Star of Bethlehem at Nebula Core (soft anamorphic gleam, never washes out upper title!)
    this.coreFlareUniforms = {
      uTime: { value: 0 },
      uPower: { value: 0.75 }
    };
    const flareMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.coreFlareUniforms,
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
        uniform float uTime;
        uniform float uPower;
        varying vec2 vUv;
        void main() {
          if (uPower <= 0.01) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float d = length(p);
          if (d >= 1.0) discard;
          float mask = smoothstep(1.0, 0.32, abs(p.x)) * smoothstep(1.0, 0.32, abs(p.y));
          float core = exp(-d * 6.5) * smoothstep(1.0, 0.18, d);
          float h = exp(-abs(p.y) * 34.0) * exp(-abs(p.x) * 2.8) * mask * 0.85;
          float v = exp(-abs(p.x) * 30.0) * exp(-abs(p.y) * 4.2) * mask * 0.50;
          float pulse = 0.88 + 0.12 * sin(uTime * 3.4);
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.48), (core * 0.95 + h + v) * uPower * pulse);
        }
      `
    });
    const flareMesh = new THREE.Mesh(new THREE.PlaneGeometry(14.0, 7.5), flareMat);
    flareMesh.position.copy(this.coreCenter);
    this.group.add(flareMesh);
  }

  public setPixelRatio(pr: number): void {
    this.starUniforms.uPixelRatio.value = pr;
  }

  public update(ambientTime: number, sceneTime: number, visible: boolean): void {
    this.group.visible = visible;
    if (!visible) return;
    this.nebulaUniforms.uTime.value = ambientTime;
    this.starUniforms.uTime.value = ambientTime;
    this.coreFlareUniforms.uTime.value = ambientTime;
    this.nebulaStars.rotation.z = ambientTime * 0.035;

    // Gentle buildup before the Bethlehem comet detaches at t=3.8s
    const launchBoost = Math.exp(-Math.pow((sceneTime - 3.8) / 1.2, 2)) * 0.52;
    const postLaunch = sceneTime > 4.2 ? Math.max(0.22, 1.0 - (sceneTime - 4.2) * 0.28) : 1.0;
    this.coreFlareUniforms.uPower.value = (0.58 + launchBoost) * postLaunch;
  }
}

// ==================== SCENE 2: VOLUMETRIC BILLOWING AURORA CLOUD SEA ====================
// Replaces gravel bokeh with 4 true parallax FBM volumetric cloud sheets lit from above by the golden sleigh +
// sweeping vertical northern lights curtains and high-speed wind-streaked snow!
export class AuroraCloudSeaScene {
  public readonly group = new THREE.Group();
  private cloudUniforms: Record<string, THREE.IUniform>;
  private speedSnowUniforms: Record<string, THREE.IUniform>;
  private auroraUniforms: Record<string, THREE.IUniform>;

  constructor() {
    this.cloudUniforms = {
      uTime: { value: 0 },
      uSleighPos: { value: new THREE.Vector3(0, 1.5, 0) }
    };

    // 1. Four Stacked Parallax Volumetric FBM Cloud Strata below the Reindeer Flight
    const strata = [
      { y: -3.2, speed: 0.34, scale: 1.0, opacity: 0.58, phase: 0.0 },
      { y: -4.6, speed: 0.27, scale: 0.85, opacity: 0.65, phase: 2.3 },
      { y: -6.2, speed: 0.21, scale: 0.72, opacity: 0.72, phase: 4.7 },
      { y: -8.0, speed: 0.16, scale: 0.60, opacity: 0.85, phase: 7.1 }
    ];

    for (const s of strata) {
      const geo = new THREE.PlaneGeometry(165, 165, 48, 48);
      geo.rotateX(-Math.PI / 2);

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: this.cloudUniforms.uTime,
          uSleighPos: this.cloudUniforms.uSleighPos,
          uSpeed: { value: s.speed },
          uScale: { value: s.scale },
          uOpacity: { value: s.opacity },
          uPhase: { value: s.phase }
        },
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform float uSpeed;
          uniform float uPhase;
          varying vec2 vWorldXZ;
          varying float vWave;
          void main() {
            vec3 p = position;
            float w = sin(p.x * 0.08 + uPhase) * 0.9 + cos(p.z * 0.07 + uTime * uSpeed * 3.0) * 0.9;
            p.y += w;
            vWave = w;
            vec4 wp = modelMatrix * vec4(p, 1.0);
            vWorldXZ = wp.xz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uSleighPos;
          uniform float uSpeed;
          uniform float uScale;
          uniform float uOpacity;
          uniform float uPhase;
          varying vec2 vWorldXZ;
          varying float vWave;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = hash(i);
            float b = hash(i + vec2(1.0, 0.0));
            float c = hash(i + vec2(0.0, 1.0));
            float d = hash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }
          float fbm(vec2 p) {
            float v = 0.0;
            float a = 0.54;
            mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
            for (int i = 0; i < 5; i++) {
              v += a * noise(p);
              p = m * p * 2.02 + vec2(3.1, 1.7);
              a *= 0.5;
            }
            return v;
          }

          void main() {
            float dist = length(vWorldXZ) / 82.0;
            if (dist >= 1.0) discard;

            // Scroll clouds rapidly toward -Z to convey exhilarating flight speed
            vec2 uv = vWorldXZ * (0.042 * uScale) + vec2(uPhase, uTime * uSpeed * 2.2);
            float n1 = fbm(uv);
            float n2 = fbm(uv * 1.85 + vec2(n1 * 1.2, -uTime * uSpeed * 0.9));
            // Sculpted volumetric clouds with rich dark-emerald valleys, moonlit silver-teal crests,
            // and a focused warm-gold underglow dancing ONLY on the cloud ridges directly beneath the sleigh!
            float cloud = smoothstep(0.28, 0.80, n1 * 0.58 + n2 * 0.52);
            float ridge = smoothstep(0.50, 0.86, n2);

            float dSleigh = length(vWorldXZ - uSleighPos.xz);
            float sleighGlow = exp(-dSleigh * 0.145) * (0.28 + 0.72 * ridge);

            vec3 valley = vec3(0.004, 0.016, 0.022);
            vec3 billow = vec3(0.022, 0.115, 0.105);
            vec3 moonRim = vec3(0.22, 0.38, 0.34);
            vec3 goldSheen = vec3(0.92, 0.64, 0.18);

            vec3 col = mix(valley, billow, smoothstep(0.30, 0.74, n1));
            col = mix(col, moonRim, ridge * 0.42);
            col = mix(col, goldSheen, clamp(sleighGlow * 0.82, 0.0, 0.76));

            float horizonFade = smoothstep(1.0, 0.24, dist);
            float alpha = cloud * horizonFade * uOpacity * 0.92;
            if (alpha <= 0.004) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = s.y;
      this.group.add(mesh);
    }

    // 2. High-Speed Wind-Streaked Snow & Golden Embers rushing past the camera
    const sCount = 1500;
    const sPos = new Float32Array(sCount * 3);
    const sSeed = new Float32Array(sCount * 2);
    const rand = mulberry32(2002026);
    for (let i = 0; i < sCount; i++) {
      sPos[i * 3] = (rand() - 0.5) * 56.0;
      sPos[i * 3 + 1] = -2.2 + rand() * 20.0;
      sPos[i * 3 + 2] = (rand() - 0.5) * 76.0;
      sSeed[i * 2] = 0.7 + rand() * 1.3;
      sSeed[i * 2 + 1] = rand();
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('aSeed', new THREE.BufferAttribute(sSeed, 2));

    this.speedSnowUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
    };
    const sMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.speedSnowUniforms,
      vertexShader: /* glsl */ `
        attribute vec2 aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vGold;
        void main() {
          vec3 p = position;
          p.z = mod(p.z - uTime * 24.0 + 38.0, 76.0) - 38.0;
          p.y += sin(uTime * 1.4 + p.x) * 0.35;
          vGold = aSeed.y;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(aSeed.x * uPixelRatio * (88.0 / max(3.0, -mv.z)), 1.0, 13.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vGold;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float g = pow(max(0.0, 1.0 - d * 2.0), 2.2);
          vec3 col = vGold > 0.74 ? vec3(0.96, 0.76, 0.34) : vec3(0.94, 0.97, 0.95);
          gl_FragColor = vec4(col, g * 0.72);
        }
      `
    });
    this.group.add(new THREE.Points(sGeo, sMat));

    // 3. Sweeping Cathedral Northern Lights Curtains surrounding the upper sky
    this.auroraUniforms = { uTime: { value: 0 } };
    const curtainConfigs = [
      { r: 52, y: 12.5, h: 16, phase: 0.0, rotY: 0.25 },
      { r: 64, y: 15.5, h: 19, phase: 2.6, rotY: -1.65 }
    ];
    for (const cfg of curtainConfigs) {
      const cGeo = new THREE.PlaneGeometry(1, 1, 128, 18);
      const pos = cGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i) + 0.5;
        const v = pos.getY(i) + 0.5;
        const ang = (u - 0.5) * Math.PI * 1.65;
        const r = cfg.r + Math.sin(u * Math.PI * 3.0 + cfg.phase) * 5.0;
        pos.setXYZ(
          i,
          Math.sin(ang) * r,
          cfg.y + (v - 0.35) * cfg.h + Math.cos(u * Math.PI * 2.0 + cfg.phase) * 2.2,
          -Math.cos(ang) * r
        );
      }
      const cMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: this.auroraUniforms.uTime, uPhase: { value: cfg.phase } },
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform float uPhase;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            p.x += sin(uv.x * 8.0 + uTime * 0.45 + uPhase) * 1.5 * uv.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uPhase;
          varying vec2 vUv;
          float hash(float n) { return fract(sin(n) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float n = i.x + i.y * 57.0;
            return mix(mix(hash(n), hash(n + 1.0), f.x), mix(hash(n + 57.0), hash(n + 58.0), f.x), f.y);
          }
          void main() {
            // Authentic Nordic vertical silk curtain striations + bright undulating lower skirt
            float wave = sin(vUv.x * 11.0 + uTime * 0.24 + uPhase) * 0.10;
            float y = clamp(vUv.y + wave, 0.0, 1.0);
            float curtainFine = noise(vec2(vUv.x * 46.0 + uTime * 0.16 + uPhase, y * 0.85));
            float curtainMicro = noise(vec2(vUv.x * 86.0 - uTime * 0.22 + uPhase * 1.4, y * 1.15));
            float fold = noise(vec2(vUv.x * 12.0 + uTime * 0.08 + uPhase, y * 0.55));
            float rays = pow(clamp(curtainFine * 0.58 + curtainMicro * 0.42, 0.0, 1.0), 1.45) * (0.45 + 0.55 * fold);

            float fadeX = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
            // Crisp glowing lower rim tapering silkily upward into velvet night sky
            float skirt = smoothstep(0.0, 0.18, y) * exp(-max(0.0, y - 0.16) * 2.55);
            float shimmerBand = smoothstep(0.10, 0.28, y) * smoothstep(0.68, 0.22, y);

            vec3 deepEmerald = vec3(0.012, 0.34, 0.19);
            vec3 brightJade = vec3(0.06, 0.56, 0.34);
            vec3 warmGold = vec3(0.92, 0.68, 0.22);
            vec3 col = mix(brightJade, deepEmerald, smoothstep(0.12, 0.72, y));
            col = mix(col, warmGold, smoothstep(0.46, 0.88, curtainMicro) * (0.28 + 0.55 * shimmerBand));

            float alpha = (0.22 + rays * 0.92) * skirt * fadeX * 0.46;
            gl_FragColor = vec4(col, alpha);
          }
        `
      });
      const m = new THREE.Mesh(cGeo, cMat);
      m.rotation.y = cfg.rotY;
      this.group.add(m);
    }

    this.group.visible = false;
  }

  public setPixelRatio(pr: number): void {
    this.speedSnowUniforms.uPixelRatio.value = pr;
  }

  public update(ambientTime: number, visible: boolean, sleighPos?: THREE.Vector3): void {
    this.group.visible = visible;
    if (!visible) return;
    this.cloudUniforms.uTime.value = ambientTime;
    if (sleighPos) {
      this.cloudUniforms.uSleighPos.value.copy(sleighPos);
    }
    this.speedSnowUniforms.uTime.value = ambientTime;
    this.auroraUniforms.uTime.value = ambientTime;
  }
}
