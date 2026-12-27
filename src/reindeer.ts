import * as THREE from 'three';

const sharedReindeerTimeUniform = { value: 0 };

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

// Create a luminous 3D particle cloud filling an elongated ellipsoid / capsule segment
function createParticleLimb(
  count: number,
  rx: number,
  ry: number,
  rz: number,
  offsetY: number,
  seed: number,
  colorA: number,
  colorB: number,
  pointScale = 1.0
): THREE.Points {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const sz = new Float32Array(count);
  const ph = new Float32Array(count);
  const rand = mulberry32(seed);
  const cA = new THREE.Color(colorA);
  const cB = new THREE.Color(colorB);
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    // Biased toward shell for sharp sculptural 3D silhouette
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const shell = 0.52 + 0.48 * Math.pow(rand(), 0.25);

    pos[i * 3] = Math.sin(phi) * Math.cos(theta) * rx * shell;
    pos[i * 3 + 1] = Math.cos(phi) * ry * shell + offsetY;
    pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * rz * shell;

    tmp.lerpColors(cA, cB, rand());
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
    sz[i] = (0.85 + rand() * 0.95) * pointScale;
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
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: {
      uTime: sharedReindeerTimeUniform,
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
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
        vTwinkle = 0.72 + 0.28 * sin(uTime * 4.2 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * (0.9 + vTwinkle * 0.16) * uPixelRatio * (68.0 / max(4.0, -mv.z)), 1.1, 9.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float core = exp(-d * d * 34.0);
        float halo = pow(max(0.0, 1.0 - d * 2.0), 2.6) * 0.32;
        // Living constellation shimmer with calibrated amber-gold depth (zero nuclear white-out)
        gl_FragColor = vec4(vColor, (core * 0.80 + halo) * vTwinkle * 0.36);
      }
    `
  });

  return new THREE.Points(geo, mat);
}

// Create particle-studded curve (for antlers, sleigh runners, glowing reins)
function createParticleCurve(
  points: THREE.Vector3[],
  count: number,
  radius: number,
  seed: number,
  colorHex: number,
  pointScale = 1.0
): THREE.Points {
  const curve = new THREE.CatmullRomCurve3(points);
  const pos = new Float32Array(count * 3);
  const sz = new Float32Array(count);
  const rand = mulberry32(seed);
  const pt = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    curve.getPoint(rand(), pt);
    pos[i * 3] = pt.x + (rand() - 0.5) * radius;
    pos[i * 3 + 1] = pt.y + (rand() - 0.5) * radius;
    pos[i * 3 + 2] = pt.z + (rand() - 0.5) * radius;
    sz[i] = (0.85 + rand() * 0.9) * pointScale;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uPixelRatio;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (68.0 / max(4.0, -mv.z)), 1.1, 10.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float g = pow(max(0.0, 1.0 - d * 2.0), 2.4);
        gl_FragColor = vec4(uColor, g * 0.44);
      }
    `
  });

  return new THREE.Points(geo, mat);
}

interface LegRig {
  hip: THREE.Group;
  knee: THREE.Group;
  phaseOffset: number;
  isFront: boolean;
}

class ArticulatedReindeer {
  public readonly root = new THREE.Group();
  private bodyPivot = new THREE.Group();
  private neckPivot = new THREE.Group();
  private tailPivot = new THREE.Group();
  private legs: LegRig[] = [];
  private hoofAnchors: THREE.Object3D[] = [];
  private strideOffset: number;

  constructor(seed: number, strideOffset: number, isLeader: boolean) {
    this.strideOffset = strideOffset;
    this.root.add(this.bodyPivot);

    // Facing +Z forward!
    // 1. Sculpted athletic torso (burnished bronze-amber interior, antique gold rim — sculptural & non-clipped!)
    const torso = createParticleLimb(480, 0.50, 0.54, 1.34, 0, seed + 1, 0xd8962c, 0x9c6212, 0.96);
    const chest = createParticleLimb(220, 0.48, 0.50, 0.56, 0.08, seed + 2, 0xf2c258, 0xc7841e, 0.96);
    chest.position.z = 0.72;
    const rump = createParticleLimb(190, 0.44, 0.46, 0.54, 0.04, seed + 3, 0xc7841e, 0x8f5610, 0.92);
    rump.position.z = -0.82;
    this.bodyPivot.add(torso, chest, rump);

    // Luminous festive collar harness around chest
    const collarPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      collarPts.push(new THREE.Vector3(Math.cos(a) * 0.52, Math.sin(a) * 0.56 + 0.16, 0.82 + Math.sin(a) * 0.14));
    }
    this.bodyPivot.add(createParticleCurve(collarPts, 110, 0.08, seed + 4, 0xfff3c4, 1.15));

    // 2. Graceful arched Neck + Head + Majestic Branching Antlers
    this.neckPivot.position.set(0, 0.34, 0.92);
    this.bodyPivot.add(this.neckPivot);

    const neck = createParticleLimb(240, 0.28, 0.68, 0.32, 0.48, seed + 5, 0xf8cf70, 0xe29f30, 1.0);
    neck.rotation.x = 0.36;
    this.neckPivot.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.04, 0.34);
    this.neckPivot.add(headGroup);

    const skull = createParticleLimb(170, 0.24, 0.24, 0.46, 0, seed + 6, 0xffe49c, 0xebb144, 0.98);
    skull.position.set(0, 0.04, 0.16);
    skull.rotation.x = 0.14;
    const muzzle = createParticleLimb(95, 0.15, 0.15, 0.30, 0, seed + 7, 0xfff0be, 0xf2bf58, 0.9);
    muzzle.position.set(0, -0.04, 0.50);
    headGroup.add(skull, muzzle);

    // Leader's warm radiant golden-amber beacon at nose tip
    if (isLeader) {
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xffd27d })
      );
      beacon.position.set(0, -0.03, 0.72);
      headGroup.add(beacon);
    }

    // Ears
    for (const side of [-1, 1]) {
      const ear = createParticleLimb(36, 0.08, 0.20, 0.10, 0.12, seed + 8 + side, 0xffe8a6, 0xd9992e, 0.85);
      ear.position.set(side * 0.22, 0.18, -0.02);
      ear.rotation.z = -side * 0.52;
      ear.rotation.x = -0.25;
      headGroup.add(ear);
    }

    // Majestic 3D branching antlers sweeping upward & back
    for (const side of [-1, 1]) {
      const s = side;
      const mainBeam = createParticleCurve(
        [
          new THREE.Vector3(s * 0.12, 0.22, 0.05),
          new THREE.Vector3(s * 0.38, 0.68, -0.14),
          new THREE.Vector3(s * 0.72, 1.18, -0.34),
          new THREE.Vector3(s * 0.88, 1.56, -0.10)
        ],
        130,
        0.09,
        seed + 20 + side,
        0xfff2c2,
        1.1
      );
      const browTine = createParticleCurve(
        [
          new THREE.Vector3(s * 0.24, 0.44, -0.02),
          new THREE.Vector3(s * 0.32, 0.62, 0.36),
          new THREE.Vector3(s * 0.28, 0.76, 0.56)
        ],
        55,
        0.06,
        seed + 24 + side,
        0xffe49c,
        0.95
      );
      const midTine = createParticleCurve(
        [
          new THREE.Vector3(s * 0.56, 0.94, -0.25),
          new THREE.Vector3(s * 0.52, 1.32, 0.06)
        ],
        45,
        0.06,
        seed + 28 + side,
        0xffe49c,
        0.95
      );
      const backTine = createParticleCurve(
        [
          new THREE.Vector3(s * 0.72, 1.18, -0.34),
          new THREE.Vector3(s * 0.96, 1.48, -0.56)
        ],
        45,
        0.06,
        seed + 32 + side,
        0xffe49c,
        0.95
      );
      headGroup.add(mainBeam, browTine, midTine, backTine);
    }

    // 3. Tail
    this.tailPivot.position.set(0, 0.24, -1.25);
    const tail = createParticleLimb(55, 0.12, 0.28, 0.16, 0.14, seed + 40, 0xfff2c2, 0xe8ad42, 0.95);
    tail.rotation.x = -0.6;
    this.tailPivot.add(tail);
    this.bodyPivot.add(this.tailPivot);

    // 4. Four Articulated Two-Segment Galloping Legs (Hip -> Upper Leg -> Knee -> Lower Leg + Glowing Hoof)
    const legSpecs = [
      { x: -0.34, y: -0.22, z: 0.84, phase: 0.0, isFront: true },
      { x: 0.34, y: -0.22, z: 0.84, phase: 0.75, isFront: true },
      { x: -0.34, y: -0.20, z: -0.84, phase: Math.PI, isFront: false },
      { x: 0.34, y: -0.20, z: -0.84, phase: Math.PI + 0.75, isFront: false }
    ];

    legSpecs.forEach((spec, idx) => {
      const hip = new THREE.Group();
      hip.position.set(spec.x, spec.y, spec.z);
      this.bodyPivot.add(hip);

      const upper = createParticleLimb(95, 0.14, 0.44, 0.16, -0.38, seed + 50 + idx * 4, 0xf6c963, 0xd18f22, 0.92);
      hip.add(upper);

      const knee = new THREE.Group();
      knee.position.set(0, -0.74, 0);
      hip.add(knee);

      const lower = createParticleLimb(85, 0.095, 0.44, 0.105, -0.38, seed + 52 + idx * 4, 0xffe6a0, 0xe5a535, 0.88);
      knee.add(lower);

      const hoof = new THREE.Object3D();
      hoof.position.set(0, -0.82, 0);
      knee.add(hoof);
      this.hoofAnchors.push(hoof);

      this.legs.push({
        hip,
        knee,
        phaseOffset: spec.phase,
        isFront: spec.isFront
      });
    });
  }

  public updateGallop(time: number): void {
    // Energetic airborne reindeer gallop (~2.35 strides/sec)
    const cycle = time * 10.5 + this.strideOffset;

    // Torso vertical bounce & dynamic galloping pitch
    this.bodyPivot.position.y = Math.sin(cycle) * 0.24;
    this.bodyPivot.rotation.x = Math.cos(cycle) * 0.15;

    // Neck counter-nods naturally to keep head proud and poised
    this.neckPivot.rotation.x = -Math.cos(cycle) * 0.12 + 0.05 * Math.sin(cycle * 0.5);
    this.tailPivot.rotation.x = -0.3 + Math.sin(cycle + 1.1) * 0.24;

    // Articulated 2-joint leg kinematics (front legs reach & tuck, hind legs thrust powerfully backward)
    for (const leg of this.legs) {
      const p = cycle + leg.phaseOffset;
      if (leg.isFront) {
        // Negative X rotation swings leg forward (+Z), positive swings backward (-Z)
        leg.hip.rotation.x = Math.sin(p) * 0.82 - 0.14;
        // Front knee bends backward (+X) on retraction, extends cleanly forward on reach
        const bend = Math.max(0, Math.cos(p - 0.35));
        leg.knee.rotation.x = bend * 1.15 + 0.12;
      } else {
        leg.hip.rotation.x = Math.sin(p) * 0.88 + 0.18;
        // Hind hock flexes forward (-X) on gathering, kicks strongly back on extension
        const bend = Math.max(0, -Math.cos(p + 0.2));
        leg.knee.rotation.x = -bend * 0.92 - 0.12;
      }
    }
  }

  public getHoofWorldPosition(index: number, out: THREE.Vector3): THREE.Vector3 {
    const anchor = this.hoofAnchors[index % this.hoofAnchors.length];
    return anchor.getWorldPosition(out);
  }
}

export class ReindeerSleighRig {
  public readonly root = new THREE.Group();
  public readonly trailPoints: THREE.Points;

  private deerList: ArticulatedReindeer[] = [];
  private runnerAnchors: THREE.Object3D[] = [];
  private sleighPivot = new THREE.Group();

  private trailCount = 720;
  private trailPos: Float32Array;
  private trailCol: Float32Array;
  private trailAlpha: Float32Array;
  private trailVel: Float32Array;
  private trailCursor = 0;
  private tmpVec = new THREE.Vector3();

  // Orbital trajectory parameters around the hero Christmas tree (radius ~10..13, climbing from low front to star topper!)
  private orbitCurve: THREE.CatmullRomCurve3;

  constructor() {
    // 1. Build Royal Staggered 3-Reindeer V-Formation + Ornate Golden Sleigh (clean silhouette separation even in broadside!)
    const leadDeer = new ArticulatedReindeer(101, 0.0, true);
    leadDeer.root.position.set(0, 0.35, 7.2);
    leadDeer.root.scale.setScalar(1.06);

    const leftDeer = new ArticulatedReindeer(202, 1.65, false);
    leftDeer.root.position.set(-1.95, 0.14, 3.05);
    leftDeer.root.scale.setScalar(0.96);

    const rightDeer = new ArticulatedReindeer(303, 2.65, false);
    rightDeer.root.position.set(1.95, 0.04, 1.55);
    rightDeer.root.scale.setScalar(0.96);

    this.deerList = [leadDeer, leftDeer, rightDeer];
    this.root.add(leadDeer.root, leftDeer.root, rightDeer.root);

    // 2. Build Ornate Sculpted Golden Particle Sleigh (positioned cleanly behind at z = -4.0)
    this.buildOrnateSleigh();
    this.sleighPivot.position.set(0, -0.22, -4.0);
    this.root.add(this.sleighPivot);

    // 3. Glowing Golden Reins linking sleigh bow to all 3 reindeer collars
    const reinTargets: [number, number, number][] = [
      [-1.95, 0.30, 3.8],
      [1.95, 0.20, 2.3],
      [0, 0.52, 8.0]
    ];
    reinTargets.forEach(([tx, ty, tz], idx) => {
      const startX = idx === 0 ? -0.78 : idx === 1 ? 0.78 : 0;
      const pts = [
        new THREE.Vector3(startX, 0.38, -2.65),
        new THREE.Vector3((startX + tx) * 0.5, -0.02, (tz - 2.65) * 0.48),
        new THREE.Vector3(tx, ty, tz)
      ];
      this.root.add(createParticleCurve(pts, 105, 0.04, 500 + idx * 17, 0xf2c664, 0.85));
    });

    // 4. Sweeping 3D Helical Flight Path: Swoops in -> Circles the Christmas Tree 1.35 full turns -> Soars past the Star Topper!
    const pathPts: THREE.Vector3[] = [];
    const samples = 26;
    for (let i = 0; i <= samples; i++) {
      const u = i / samples; // 0..1
      // Starts behind-left (angle = -2.35 rad), sweeps prominently across front (+Z, angle = 0),
      // circles completely around the tree back, crosses front a second time higher up, then exits soaring to upper-right sky!
      const angle = -2.35 + u * Math.PI * 2.65; // ~477 degrees (>1.3 full circles around the tree!)
      const entryPull = Math.pow(1 - Math.min(1, u * 4.8), 2) * 18.0;
      const exitRise = Math.pow(Math.max(0, (u - 0.80) / 0.20), 1.8);
      const radius = 11.4 + Math.sin(u * Math.PI * 2.0) * 1.1 + entryPull + exitRise * 19.0;
      const y = -1.6 + u * 10.6 + Math.sin(u * Math.PI * 3.0) * 0.65 + exitRise * 7.2;
      pathPts.push(new THREE.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius));
    }
    this.orbitCurve = new THREE.CatmullRomCurve3(pathPts, false, 'centripetal', 0.5);

    // 5. Lush Golden Stardust & Hoof-Spark Wake Pool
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
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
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
          gl_PointSize = clamp((1.2 + aAlpha * 2.4) * uPixelRatio * (92.0 / max(4.0, -mv.z)), 1.0, 13.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          if (vAlpha <= 0.01) discard;
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float core = exp(-d * d * 28.0);
          float halo = pow(max(0.0, 1.0 - d * 2.0), 2.4) * 0.38;
          // Delicate fairy-dust wake (never a solid white thruster bar!)
          gl_FragColor = vec4(vColor, (core * 0.78 + halo) * vAlpha * 0.44);
        }
      `
    });
    this.trailPoints = new THREE.Points(tGeo, tMat);
    this.root.visible = false;
  }

  private buildOrnateSleigh(): void {
    // Graceful curled runners (left & right)
    for (const side of [-1, 1]) {
      const x = side * 0.92;
      const runnerPts = [
        new THREE.Vector3(x, -0.78, -2.05),
        new THREE.Vector3(x, -0.82, -0.4),
        new THREE.Vector3(x, -0.78, 1.15),
        new THREE.Vector3(x, -0.35, 1.85),
        new THREE.Vector3(x, 0.25, 1.62)
      ];
      this.sleighPivot.add(createParticleCurve(runnerPts, 170, 0.08, 610 + side, 0xffe8a6, 1.1));

      // Ornate curved side walls of the sleigh hull
      const sidePts = [
        new THREE.Vector3(x, 0.92, -1.75),
        new THREE.Vector3(x, 0.25, -0.85),
        new THREE.Vector3(x, 0.15, 0.35),
        new THREE.Vector3(x, 0.58, 1.38)
      ];
      this.sleighPivot.add(createParticleCurve(sidePts, 150, 0.10, 620 + side, 0xf6c963, 1.05));

      // Struts linking hull to runner
      for (const sz of [-1.2, 0.7]) {
        const strut = createParticleCurve(
          [new THREE.Vector3(x, -0.78, sz), new THREE.Vector3(x, -0.05, sz)],
          35,
          0.06,
          630 + side + Math.round(sz * 10),
          0xe2a438,
          0.9
        );
        this.sleighPivot.add(strut);
      }

      // Trail emitter anchor at rear tip of each runner
      const anchor = new THREE.Object3D();
      anchor.position.set(x, -0.78, -2.05);
      this.sleighPivot.add(anchor);
      this.runnerAnchors.push(anchor);
    }

    // Lush particle-filled sleigh body & golden gift sack
    const hull = createParticleLimb(560, 0.88, 0.48, 1.65, 0.05, 650, 0x0f5138, 0xf6c963, 1.05);
    const backRest = createParticleLimb(240, 0.86, 0.62, 0.24, 0.56, 651, 0xf8cf70, 0xd49228, 1.0);
    backRest.position.z = -1.48;
    backRest.rotation.x = -0.24;
    const giftSack = createParticleLimb(260, 0.68, 0.62, 0.68, 0.62, 652, 0xffe296, 0xd89426, 1.05);
    giftSack.position.set(0, 0.05, -0.75);
    this.sleighPivot.add(hull, backRest, giftSack);

    // Subtle golden bow accent spark (non-blobby)
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xecc464 })
    );
    lantern.position.set(0, 0.56, 1.52);
    this.sleighPivot.add(lantern);
  }

  private emitSpark(worldPos: THREE.Vector3, isEmeraldHint: boolean): void {
    const idx = this.trailCursor % this.trailCount;
    this.trailCursor++;
    this.trailPos[idx * 3] = worldPos.x + (Math.random() - 0.5) * 0.55;
    this.trailPos[idx * 3 + 1] = worldPos.y + (Math.random() - 0.5) * 0.48;
    this.trailPos[idx * 3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.55;
    this.trailVel[idx * 3] = (Math.random() - 0.5) * 1.15;
    this.trailVel[idx * 3 + 1] = -0.35 - Math.random() * 0.55;
    this.trailVel[idx * 3 + 2] = (Math.random() - 0.5) * 1.15;

    const c = isEmeraldHint ? new THREE.Color(0x34d399) : Math.random() < 0.45 ? new THREE.Color(0xf6d584) : new THREE.Color(0xd8962c);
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
    // High-speed wind sweeps trail sparks rapidly backward (-Z)
    let dirty = false;
    for (let i = 0; i < this.trailCount; i++) {
      if (this.trailAlpha[i] > 0.004) {
        this.trailAlpha[i] = Math.max(0, this.trailAlpha[i] - dt * 0.58);
        this.trailPos[i * 3] += this.trailVel[i * 3] * dt;
        this.trailPos[i * 3 + 1] += this.trailVel[i * 3 + 1] * dt;
        this.trailPos[i * 3 + 2] += (this.trailVel[i * 3 + 2] - 14.5) * dt;
        dirty = true;
      }
    }

    this.root.visible = true;
    const swayX = Math.sin(progress * Math.PI * 1.8) * 1.9;
    // Lower vertical baseline so the tallest branching antlers ALWAYS have generous headroom below the top letterbox bar!
    const climbY = 0.65 + Math.sin(progress * Math.PI * 1.4) * 1.05 - Math.pow(Math.max(0, (progress - 0.78) / 0.22), 2.0) * 3.6;
    const zOffset = -2.4 + progress * 3.0;

    this.root.position.set(swayX, climbY, zOffset);
    // Face +Z into the rushing northern sky with subtle aerodynamic banking & dive at end of scene
    const bank = -Math.cos(progress * Math.PI * 2.0) * 0.14;
    const pitch = Math.max(0, (progress - 0.75) / 0.25) * 0.34 - Math.cos(progress * Math.PI * 1.5) * 0.08;
    this.root.rotation.set(pitch, 0, bank);

    for (const deer of this.deerList) {
      deer.updateGallop(ambientTime * 1.12);
    }
    this.sleighPivot.rotation.x = Math.sin(ambientTime * 5.0) * 0.045;
    this.sleighPivot.rotation.z = Math.cos(ambientTime * 4.2) * 0.05;

    this.root.updateMatrixWorld(true);

    for (const anchor of this.runnerAnchors) {
      anchor.getWorldPosition(this.tmpVec);
      this.emitSpark(this.tmpVec, false);
      this.emitSpark(this.tmpVec, Math.random() < 0.18);
      dirty = true;
    }
    const hoofDeer = this.deerList[Math.floor(ambientTime * 22) % this.deerList.length];
    hoofDeer.getHoofWorldPosition(Math.floor(ambientTime * 28) % 4, this.tmpVec);
    this.emitSpark(this.tmpVec, false);
    dirty = true;

    if (dirty) {
      this.trailPoints.geometry.attributes.position.needsUpdate = true;
      this.trailPoints.geometry.attributes.color.needsUpdate = true;
      this.trailPoints.geometry.attributes.aAlpha.needsUpdate = true;
    }

    return this.root.position;
  }

  public update(dt: number, ambientTime: number, active: boolean, progress: number): void {
    sharedReindeerTimeUniform.value = ambientTime;
    // Always decay existing stardust wake smoothly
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
      // Orient +Z smoothly along flight tangent and bank gracefully inward toward the Christmas tree!
      const lookTarget = pos.clone().add(tangent);
      this.root.lookAt(lookTarget);
      this.root.rotateZ(-0.22); // Inward aerodynamic banking turn around the tree

      // Update articulated galloping animations for all 3 reindeer + gentle sleigh sway
      for (const deer of this.deerList) {
        deer.updateGallop(ambientTime);
      }
      this.sleighPivot.rotation.x = Math.sin(ambientTime * 4.5) * 0.04;
      this.sleighPivot.rotation.z = Math.cos(ambientTime * 3.8) * 0.05;

      // Ensure world matrices are fresh before sampling runner & hoof sparks
      this.root.updateMatrixWorld(true);

      // Emit twin luminous runner stardust ribbons
      for (const anchor of this.runnerAnchors) {
        anchor.getWorldPosition(this.tmpVec);
        this.emitSpark(this.tmpVec, false);
        this.emitSpark(this.tmpVec, Math.random() < 0.14);
        dirty = true;
      }

      // Emit sparkling hoof magic dust from galloping reindeer hooves
      const hoofDeer = this.deerList[Math.floor(ambientTime * 18) % this.deerList.length];
      hoofDeer.getHoofWorldPosition(Math.floor(ambientTime * 24) % 4, this.tmpVec);
      this.emitSpark(this.tmpVec, false);
      dirty = true;
    }

    if (dirty) {
      this.trailPoints.geometry.attributes.position.needsUpdate = true;
      this.trailPoints.geometry.attributes.color.needsUpdate = true;
      this.trailPoints.geometry.attributes.aAlpha.needsUpdate = true;
    }
  }
}
