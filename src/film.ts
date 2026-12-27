import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CinemaScore } from './score';
import { FilmExporter } from './recorder';
import { ReindeerSleighRig } from './reindeer';
import {
  createCrescentMoon,
  createStardustGifts,
  CrystallineSnowflakeSystem,
  RisingFireflyOrbs,
  SilkLightRibbons,
  WillowFireworkSystem
} from './elements';
import { AuroraCloudSeaScene, CelestialNebulaScene } from './scenes';

export const FILM_DURATION = 36.0;

export type SceneId = 1 | 2 | 3 | 4;

export interface FilmState {
  time: number;
  duration: number;
  playing: boolean;
  ended: boolean;
  soundOn: boolean;
  exporting: boolean;
  sceneLabel: string;
}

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

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(0.0001, e1 - e0));
  return t * t * (3 - 2 * t);
}

// ==================== CINEMA 35MM FILM GRADING & OPTICAL LENS PASS ====================
const CinemaGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.42 },
    uChromatic: { value: 0.0012 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uChromatic;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Subtle anamorphic edge chromatic aberration (0 at center, delicate fringe at outer edges)
      vec2 dir = centered * dist * uChromatic;
      float r = texture2D(tDiffuse, vUv + dir).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir).b;
      vec3 col = vec3(r, g, b);

      // Rich cinema contrast S-curve without crushing emerald shadows
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.16);

      // Delicate cinematic vignette framing the 16:9 widescreen
      float vig = 1.0 - smoothstep(0.36, 0.94, dist) * uVignette;
      col *= vig;

      // Ultra-fine organic 35mm film grain (prevents dark sky banding)
      float grain = (hash(vUv * 920.0 + fract(uTime * 17.3)) - 0.5) * 0.018;
      col += grain;

      gl_FragColor = vec4(max(vec3(0.0), col), 1.0);
    }
  `
};

// ==================== 4 INDEPENDENT SCENE CAMERA SPLINES ====================
interface SceneCameraRig {
  posCurve: THREE.CatmullRomCurve3;
  lookCurve: THREE.CatmullRomCurve3;
  fovStart: number;
  fovMid: number;
  fovEnd: number;
}

function buildSceneRigs(): Record<SceneId, SceneCameraRig> {
  return {
    // Scene 1 (0.0 - 7.5s): Deep-space volumetric nebula glide -> diving smoothly alongside the Bethlehem comet
    1: {
      posCurve: new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-11.0, 4.2, 28.0),
          new THREE.Vector3(-3.8, 2.4, 18.8),
          new THREE.Vector3(2.8, 0.8, 12.2),
          new THREE.Vector3(5.6, -1.8, 8.6),
          new THREE.Vector3(4.2, -5.8, 7.2)
        ],
        false,
        'centripetal',
        0.5
      ),
      lookCurve: new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(0.0, -0.6, -10.0),
          new THREE.Vector3(0.0, -1.2, -10.0),
          new THREE.Vector3(0.4, -2.0, -8.5),
          new THREE.Vector3(0.8, -4.6, -4.5),
          new THREE.Vector3(0.6, -7.8, -1.0)
        ],
        false,
        'centripetal',
        0.5
      ),
      fovStart: 46,
      fovMid: 45,
      fovEnd: 53
    },

    // Scene 2 (7.5 - 13.0s): Regal, silky 5.5s aerial crane tracking broadside -> heroic front-3/4 above Volumetric Cloud Sea!
    2: {
      posCurve: new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(19.6, 1.4, -2.4),  // Grand broadside framing full 4-stag royal tandem + baroque sleigh & billowing cloak
          new THREE.Vector3(17.6, 2.2, 5.8),   // Smooth forward acceleration alongside gilded antlers & dynamic reins
          new THREE.Vector3(13.8, 3.5, 12.6),  // Heroic front-right 3/4 profile with generous sky headroom
          new THREE.Vector3(7.8, 4.9, 16.0)    // Graceful elevated sweep watching the team bank into the cloud dive
        ],
        false,
        'centripetal',
        0.5
      ),
      lookCurve: new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(0.0, 0.7, 1.6),
          new THREE.Vector3(0.0, 0.9, 2.1),
          new THREE.Vector3(0.0, 0.9, 2.4),
          new THREE.Vector3(0.0, -0.3, 2.8)
        ],
        false,
        'centripetal',
        0.5
      ),
      fovStart: 46,
      fovMid: 47,
      fovEnd: 50
    },

    // Scene 3 (13.0 - 21.0s): Frozen Mirror Sanctuary -> Exterior 210° Helical Ascent (never clips boughs!) up to Radiant Filigree Star!
    3: {
      posCurve: new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-11.0, -2.4, 17.5),
          new THREE.Vector3(4.5, -2.6, 16.5),
          new THREE.Vector3(15.4, 0.8, 8.2),
          new THREE.Vector3(14.0, 5.4, -4.2),
          new THREE.Vector3(7.6, 8.4, 8.6),
          new THREE.Vector3(1.8, 8.8, 10.4)
        ],
        false,
        'centripetal',
        0.5
      ),
      lookCurve: new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(0.0, -3.5, 0.0),
          new THREE.Vector3(0.0, -1.5, 0.0),
          new THREE.Vector3(0.0, 1.8, 0.0),
          new THREE.Vector3(0.0, 5.4, 0.0),
          new THREE.Vector3(0.0, 7.9, 0.0),
          new THREE.Vector3(0.0, 8.4, 0.0)
        ],
        false,
        'centripetal',
        0.5
      ),
      fovStart: 48,
      fovMid: 46,
      fovEnd: 39
    },

    // Scene 4 (29.0 - 44.0s): Grand Widescreen Finale -> Orbiting Reindeer + Weeping-Willow Fireworks -> Museum Poster Title!
    4: {
      posCurve: new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-15.0, 2.8, 24.5), // Wide sweeping left-front establishing frame
          new THREE.Vector3(-4.0, 2.4, 29.2),  // Grand center vista capturing willow fireworks + broadside orbiting reindeer
          new THREE.Vector3(9.5, 3.0, 27.6),   // Gentle right sweep as reindeer soar upward into aurora
          new THREE.Vector3(4.8, 2.2, 31.2),   // Smooth glide settling into golden-ratio balance
          new THREE.Vector3(1.6, 2.0, 33.4)    // Lingering 16:9 poster frame (tree left-third, crisp typography right-third)
        ],
        false,
        'centripetal',
        0.5
      ),
      lookCurve: new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(0.0, 2.2, 0.0),
          new THREE.Vector3(0.0, 2.6, 0.0),
          new THREE.Vector3(1.2, 2.8, 0.0),
          new THREE.Vector3(4.6, 1.9, 0.0),
          new THREE.Vector3(6.4, 1.8, 0.0)
        ],
        false,
        'centripetal',
        0.5
      ),
      fovStart: 47,
      fovMid: 46,
      fovEnd: 40
    }
  };
}

interface Meteor {
  line: THREE.Line;
  head: THREE.Mesh;
  start: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  length: number;
  active: boolean;
}

function createTitleTexture(
  primary: string,
  secondary: string,
  eyebrow: string,
  align: 'center' | 'left',
  darkBackdropGlow = false
): THREE.CanvasTexture {
  const w = 1400;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Subtle dark radial velvet scrim so typography pops crisply over nebulae, fireworks, or snow
  if (darkBackdropGlow) {
    const cx = align === 'center' ? w / 2 : w * 0.40;
    const radius = align === 'center' ? w * 0.44 : w * 0.48;
    const bg = ctx.createRadialGradient(cx, h * 0.50, 36, cx, h * 0.50, radius);
    bg.addColorStop(0, align === 'center' ? 'rgba(2, 6, 8, 0.56)' : 'rgba(2, 6, 8, 0.46)');
    bg.addColorStop(0.62, align === 'center' ? 'rgba(2, 6, 8, 0.22)' : 'rgba(2, 6, 8, 0.16)');
    bg.addColorStop(1, 'rgba(2, 6, 8, 0.0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  const x = align === 'center' ? w / 2 : 56;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';

  ctx.shadowColor = 'rgba(2, 6, 8, 0.85)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = 'rgba(238, 208, 144, 0.94)';
  ctx.font = '500 24px -apple-system, "SF Pro Text", "PingFang SC", sans-serif';
  ctx.fillText(eyebrow, x, h * 0.22);

  ctx.shadowColor = 'rgba(245, 184, 72, 0.55)';
  ctx.shadowBlur = 24;
  const grad = ctx.createLinearGradient(0, h * 0.30, 0, h * 0.64);
  grad.addColorStop(0, '#fff9e6');
  grad.addColorStop(0.45, '#f6cf7e');
  grad.addColorStop(1, '#c88b26');
  ctx.fillStyle = grad;
  ctx.font = '400 116px "Great Vibes", "Snell Roundhand", "Apple Chancery", "New York", Georgia, serif';
  ctx.fillText(primary, x, h * 0.46);

  ctx.shadowBlur = 10;
  ctx.strokeStyle = 'rgba(246, 208, 131, 0.58)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (align === 'center') {
    ctx.moveTo(w / 2 - 150, h * 0.66);
    ctx.lineTo(w / 2 + 150, h * 0.66);
  } else {
    ctx.moveTo(x, h * 0.66);
    ctx.lineTo(x + 280, h * 0.66);
  }
  ctx.stroke();

  ctx.shadowColor = 'rgba(2, 6, 8, 0.85)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = 'rgba(248, 240, 220, 0.94)';
  ctx.font = '400 34px "Songti SC", "STSong", "PingFang SC", Georgia, serif';
  ctx.fillText(secondary, x, h * 0.80);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Smooth circular volumetric glow billboard (guarantees ZERO square bloom box artifacts!)
function createSoftOrbMesh(size: number, colorHex: number): { mesh: THREE.Mesh; opacityUniform: THREE.IUniform } {
  const opacityUniform: THREE.IUniform = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: opacityUniform
    },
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
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        if (uOpacity <= 0.005) discard;
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(p);
        if (d >= 1.0) discard;
        float mask = smoothstep(1.0, 0.25, d);
        float core = exp(-d * d * 18.0);
        float halo = exp(-d * 3.8) * 0.55 * mask;
        vec3 col = mix(uColor, vec3(1.0, 0.97, 0.88), core * 0.72);
        gl_FragColor = vec4(col, (core + halo) * uOpacity);
      }
    `
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  return { mesh, opacityUniform };
}

export class NoelCinemaFilm {
  public readonly canvas: HTMLCanvasElement;
  public readonly score = new CinemaScore();
  public readonly exporter = new FilmExporter();

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private gradePass: ShaderPass;

  // Orthographic Cinema Overlay (Letterbox + Titles + Optical Transitions)
  private hudScene: THREE.Scene;
  private hudCamera: THREE.OrthographicCamera;
  private openTitleMat: THREE.MeshBasicMaterial;
  private endTitleMat: THREE.MeshBasicMaterial;
  private fadeVeilMat: THREE.MeshBasicMaterial;
  private transitionFlareMat: THREE.ShaderMaterial;

  // ==================== 4 INDEPENDENT WORLD CONTAINERS ====================
  private nebulaScene: CelestialNebulaScene;
  private cloudSeaScene: AuroraCloudSeaScene;
  private sanctuaryWorld = new THREE.Group();

  // Sanctuary World Actors
  private treeUniforms: Record<string, THREE.IUniform>;
  private treeReflectionUniforms: Record<string, THREE.IUniform>;
  private treeGlintsUniforms: Record<string, THREE.IUniform>;
  private treeGroup = new THREE.Group();

  private forestUniforms: Record<string, THREE.IUniform>;
  private ringsGroup = new THREE.Group();
  private ringsUniforms: Record<string, THREE.IUniform>;
  private moonUniforms: Record<string, THREE.IUniform>;
  private crystalSnowflakes: CrystallineSnowflakeSystem;
  private silkRibbons: SilkLightRibbons;
  private fireflyOrbs: RisingFireflyOrbs;
  private giftsGroup: THREE.Group;
  private giftsUniforms: Record<string, THREE.IUniform>;
  private willowFireworks: WillowFireworkSystem;

  private starTopperGroup = new THREE.Group();
  private starMesh!: THREE.Group;
  private starParticleUniforms!: Record<string, THREE.IUniform>;
  private flareUniforms: Record<string, THREE.IUniform>;

  private cometHead: THREE.Mesh;
  private cometHeadOpacity: THREE.IUniform;
  private cometTrail: THREE.Points;
  private cometPos: Float32Array;
  private cometAlpha: Float32Array;
  private cometCursor = 0;

  private helixHeads: { mesh: THREE.Mesh; opacityUniform: THREE.IUniform }[] = [];
  private helixTrail: THREE.Points;
  private helixPos: Float32Array;
  private helixAlpha: Float32Array;
  private helixCursor = 0;

  private auroraUniforms: Record<string, THREE.IUniform>;
  private snowUniforms: Record<string, THREE.IUniform>;
  private floorUniforms: Record<string, THREE.IUniform>;

  private reindeerRig: ReindeerSleighRig;

  // Camera Splines & Damped State
  private sceneRigs: Record<SceneId, SceneCameraRig>;
  private activeSceneId: SceneId = 1;
  private smoothCamPos = new THREE.Vector3();
  private smoothCamLook = new THREE.Vector3();
  private smoothRoll = 0;
  private desiredCamPos = new THREE.Vector3();
  private desiredCamLook = new THREE.Vector3();
  private reindeerWorldPos = new THREE.Vector3();
  private cameraNeedsSnap = true;

  private meteors: Meteor[] = [];

  // Timeline State
  private filmTime = 0;
  private ambientTime = 0;
  private playing = true;
  private ended = false;
  private pausedByVisibility = false;
  private isExportSizeLocked = false;
  private triggeredEvents = new Set<string>();
  private shockwaveEnergy = 0;

  private rafId = 0;
  private lastTick = performance.now();
  private onState?: (state: FilmState) => void;
  private uiNotifyTimer = 0;

  constructor(container: HTMLElement, onState?: (state: FilmState) => void) {
    this.onState = onState;

    // 1. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.autoClear = false;
    this.canvas = this.renderer.domElement;
    container.appendChild(this.canvas);

    // 2. Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020608);
    this.scene.fog = new THREE.FogExp2(0x020608, 0.0058);

    this.camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 300);

    // Remove clunky solid low-poly lighting; pure emissive luminous particle star matches the ethereal tree!
    this.scene.add(new THREE.AmbientLight(0x1f3a30, 0.75));

    // 3. Composer: RenderPass -> Selective Golden Bloom -> OutputPass -> 35mm Cinema Grade Pass!
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(container.clientWidth, container.clientHeight),
      0.42,
      0.46,
      0.66
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.gradePass = new ShaderPass(CinemaGradeShader);
    this.composer.addPass(this.gradePass);

    // 4. Orthographic Cinema Overlay (Letterbox + Titles + Optical Scene Transitions)
    this.hudScene = new THREE.Scene();
    this.hudCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    this.hudCamera.position.set(0, 0, 5);
    this.hudCamera.lookAt(0, 0, 0);

    const barMat = new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false });
    const topBar = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.13), barMat);
    topBar.position.set(0, 1 - 0.065, 3);
    const botBar = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.13), barMat);
    botBar.position.set(0, -1 + 0.065, 3);
    this.hudScene.add(topBar, botBar);

    // Opening title placed gracefully in dark velvet upper-center sky (y = 0.28), cleanly ABOVE the nebula core!
    this.openTitleMat = new THREE.MeshBasicMaterial({
      map: createTitleTexture('Winter Eve', '圣 夜 序 曲', 'N O Ë L  ·  2 0 2 6', 'center', true),
      transparent: true,
      opacity: 0,
      depthTest: false
    });
    const openPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.54), this.openTitleMat);
    openPlane.position.set(0, 0.27, 1);
    this.hudScene.add(openPlane);

    // Finale title placed cleanly on right-third (x = 0.51) with subtle dark radial velvet scrim
    this.endTitleMat = new THREE.MeshBasicMaterial({
      map: createTitleTexture('Merry Christmas', '愿 冬 夜 星 光 与 暖 意 常 伴', '2 0 2 6  ·  1 2  ·  2 5', 'left', true),
      transparent: true,
      opacity: 0,
      depthTest: false
    });
    const endPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.57), this.endTitleMat);
    endPlane.position.set(0.51, 0.04, 1);
    this.hudScene.add(endPlane);

    // Re-bake calligraphic titles once webfont ("Great Vibes") finishes loading for identical cross-platform elegance
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        const oldOpen = this.openTitleMat.map;
        const oldEnd = this.endTitleMat.map;
        this.openTitleMat.map = createTitleTexture('Winter Eve', '圣 夜 序 曲', 'N O Ë L  ·  2 0 2 6', 'center', true);
        this.endTitleMat.map = createTitleTexture('Merry Christmas', '愿 冬 夜 星 光 与 暖 意 常 伴', '2 0 2 6  ·  1 2  ·  2 5', 'left', true);
        this.openTitleMat.needsUpdate = true;
        this.endTitleMat.needsUpdate = true;
        oldOpen?.dispose();
        oldEnd?.dispose();
      });
    }

    // Optical Champagne-Gold Mist Scene Transitions
    this.transitionFlareMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      uniforms: {
        uFlash: { value: 0.0 },
        uWarmth: { value: 0.72 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uFlash;
        uniform float uWarmth;
        varying vec2 vUv;
        void main() {
          if (uFlash <= 0.004) discard;
          vec2 p = vUv - 0.5;
          float d = length(p);
          vec3 centerCol = mix(vec3(0.02, 0.07, 0.06), vec3(0.96, 0.84, 0.54), uWarmth);
          vec3 edgeCol = vec3(0.02, 0.05, 0.04);
          vec3 col = mix(centerCol, edgeCol, smoothstep(0.0, 0.95, d));
          float alpha = clamp(uFlash * (1.0 - d * 0.22), 0.0, 0.95);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    const transPlane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.transitionFlareMat);
    transPlane.position.set(0, 0, 2);
    this.hudScene.add(transPlane);

    this.fadeVeilMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 1,
      depthTest: false
    });
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fadeVeilMat);
    veil.position.set(0, 0, 4);
    this.hudScene.add(veil);

    // 5. Persistent Cosmic Background
    this.buildSkyAndStars();

    // 6. Scene 1: Volumetric Celestial Nebula
    this.nebulaScene = new CelestialNebulaScene();
    this.scene.add(this.nebulaScene.group);

    // 7. Scene 2: Volumetric Billowing Aurora Cloud Sea
    this.cloudSeaScene = new AuroraCloudSeaScene();
    this.scene.add(this.cloudSeaScene.group);

    // 8. Scene 3 & 4: Frozen Lake Crystal Sanctuary
    this.auroraUniforms = this.buildEmeraldGoldAurora();
    this.snowUniforms = this.buildSnowfall(2600);
    this.floorUniforms = this.buildFrozenLakeFloor();

    const moon = createCrescentMoon();
    this.moonUniforms = moon.uniforms;
    this.sanctuaryWorld.add(moon.group);

    this.forestUniforms = this.buildLuminousPineForest(26);
    this.crystalSnowflakes = new CrystallineSnowflakeSystem(14);
    this.sanctuaryWorld.add(this.crystalSnowflakes.group);

    this.silkRibbons = new SilkLightRibbons();
    this.sanctuaryWorld.add(this.silkRibbons.group);

    this.fireflyOrbs = new RisingFireflyOrbs(140);
    this.sanctuaryWorld.add(this.fireflyOrbs.points);

    this.ringsUniforms = this.buildStarlightOrbitRings();
    this.sanctuaryWorld.add(this.ringsGroup);

    const gifts = createStardustGifts();
    this.giftsGroup = gifts.group;
    this.giftsUniforms = gifts.uniforms;
    this.sanctuaryWorld.add(this.giftsGroup);

    const treeBuilt = this.buildGrowingEmeraldTree(36000);
    this.treeUniforms = treeBuilt.mainUniforms;
    this.treeReflectionUniforms = treeBuilt.reflUniforms;
    this.treeGlintsUniforms = treeBuilt.glintsUniforms;
    this.sanctuaryWorld.add(this.treeGroup);

    const starBuilt = this.buildRadiantFiligreeStar();
    this.flareUniforms = starBuilt.flareUniforms;
    this.starParticleUniforms = starBuilt.particleUniforms;
    this.sanctuaryWorld.add(this.starTopperGroup);

    // Twin soft radial orb heads + stardust trails (ZERO square sprite artifacts!)
    this.helixPos = new Float32Array(360 * 3);
    this.helixAlpha = new Float32Array(360);
    this.helixTrail = this.buildTrailPoints(this.helixPos, this.helixAlpha, 0xf5b942);
    const h1 = createSoftOrbMesh(1.4, 0xffe49c);
    const h2 = createSoftOrbMesh(1.4, 0xffe49c);
    this.helixHeads = [h1, h2];
    this.sanctuaryWorld.add(h1.mesh, h2.mesh, this.helixTrail);

    // True Deterministic Multi-Trail Weeping-Willow Fireworks!
    this.willowFireworks = new WillowFireworkSystem();
    this.sanctuaryWorld.add(this.willowFireworks.group);

    this.initMeteors(5);

    this.sanctuaryWorld.visible = false;
    this.scene.add(this.sanctuaryWorld);

    // Shared Hero Actors:
    // - Bethlehem Comet Star (soft volumetric orb + lush golden stardust tail)
    this.cometPos = new Float32Array(300 * 3);
    this.cometAlpha = new Float32Array(300);
    const cometOrb = createSoftOrbMesh(2.2, 0xffe8a6);
    this.cometHead = cometOrb.mesh;
    this.cometHeadOpacity = cometOrb.opacityUniform;
    this.cometTrail = this.buildTrailPoints(this.cometPos, this.cometAlpha, 0xf8cf70);
    this.scene.add(this.cometHead, this.cometTrail);

    // - Giant Articulated 3-Reindeer Sleigh Rig
    this.reindeerRig = new ReindeerSleighRig();
    this.scene.add(this.reindeerRig.root, this.reindeerRig.trailPoints);

    // 9. Camera Rigs
    this.sceneRigs = buildSceneRigs();
    this.sceneRigs[1].posCurve.getPoint(0, this.smoothCamPos);
    this.sceneRigs[1].lookCurve.getPoint(0, this.smoothCamLook);

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.handleResize();
    this.animate();
  }

  // ==================== BUILDERS ====================
  private buildSkyAndStars(): void {
    const skyGeo = new THREE.SphereGeometry(185, 32, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          float h = normalize(vPos).y;
          vec3 top = vec3(0.0009, 0.0022, 0.0052);
          vec3 mid = vec3(0.0018, 0.0105, 0.0115);
          vec3 horizon = vec3(0.0065, 0.0135, 0.0105);
          vec3 col = mix(horizon, mid, smoothstep(-0.10, 0.20, h));
          col = mix(col, top, smoothstep(0.16, 0.68, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    const count = 2600;
    const pos = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    const ph = new Float32Array(count);
    const rand = mulberry32(20261225);
    for (let i = 0; i < count; i++) {
      const r = 84 + rand() * 68;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      sz[i] = 0.60 + rand() * 1.8;
      ph[i] = rand() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTwinkle;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vTwinkle = 0.38 + 0.62 * sin(uTime * 1.4 + aPhase);
          gl_PointSize = clamp(aSize * uPixelRatio * (160.0 / max(12.0, -mv.z)), 1.0, 11.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float g = pow(max(0.0, 1.0 - d * 2.0), 2.5);
          gl_FragColor = vec4(vec3(1.0, 0.94, 0.80), g * vTwinkle * 0.68);
        }
      `
    });
    const stars = new THREE.Points(geo, mat);
    stars.userData.starTimeUniform = mat.uniforms.uTime;
    this.scene.add(stars);
    this.scene.userData.starPoints = stars;
  }

  private buildEmeraldGoldAurora(): Record<string, THREE.IUniform> {
    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uIntensity: { value: 0 }
    };

    const ribbons = [
      { r: 62, y: 18, h: 16, phase: 0.0, arc: Math.PI * 1.65, rot: -0.2 },
      { r: 74, y: 23, h: 18, phase: 2.5, arc: Math.PI * 1.5, rot: 0.4 }
    ];

    for (const cfg of ribbons) {
      const geo = new THREE.PlaneGeometry(1, 1, 128, 18);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i) + 0.5;
        const v = pos.getY(i) + 0.5;
        const angle = (u - 0.5) * cfg.arc;
        const r = cfg.r + Math.sin(u * Math.PI * 3.0 + cfg.phase) * 5.2;
        pos.setXYZ(
          i,
          Math.sin(angle) * r,
          cfg.y + (v - 0.35) * cfg.h + Math.cos(u * Math.PI * 2.0 + cfg.phase) * 2.4,
          -Math.cos(angle) * r
        );
      }
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { ...uniforms, uPhase: { value: cfg.phase } },
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform float uPhase;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            p.x += sin(uv.x * 8.0 + uTime * 0.34 + uPhase) * 1.5 * uv.y;
            p.z += cos(uv.x * 6.0 - uTime * 0.26 + uPhase) * 1.3 * uv.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uIntensity;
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
            if (uIntensity <= 0.005) discard;
            // Silky vertical Nordic aurora rays with luminous lower skirt tapering softly upward
            float wave = sin(vUv.x * 10.0 + uTime * 0.18 + uPhase) * 0.09;
            float y = clamp(vUv.y + wave, 0.0, 1.0);
            float rFine = noise(vec2(vUv.x * 44.0 + uTime * 0.11 + uPhase, y * 0.85));
            float rMicro = noise(vec2(vUv.x * 82.0 - uTime * 0.17 + uPhase * 1.3, y * 1.15));
            float rFold = noise(vec2(vUv.x * 11.0 + uTime * 0.06 + uPhase, y * 0.5));
            float curtain = pow(clamp(rFine * 0.58 + rMicro * 0.42, 0.0, 1.0), 1.48) * (0.42 + 0.58 * rFold);

            float fadeX = smoothstep(0.0, 0.20, vUv.x) * smoothstep(1.0, 0.80, vUv.x);
            float skirt = smoothstep(0.0, 0.17, y) * exp(-max(0.0, y - 0.15) * 2.5);
            float goldRibbon = smoothstep(0.10, 0.28, y) * smoothstep(0.65, 0.20, y);

            vec3 deepEmerald = vec3(0.010, 0.26, 0.14);
            vec3 jadeGreen = vec3(0.045, 0.48, 0.28);
            vec3 warmGold = vec3(0.88, 0.62, 0.18);
            vec3 col = mix(jadeGreen, deepEmerald, smoothstep(0.14, 0.72, y));
            col = mix(col, warmGold, smoothstep(0.46, 0.88, rMicro) * (0.24 + 0.52 * goldRibbon));

            float alpha = (0.18 + curtain * 0.92) * skirt * fadeX * uIntensity * 0.34;
            gl_FragColor = vec4(max(vec3(0.0), col), alpha);
          }
        `
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.y = cfg.rot;
      this.sanctuaryWorld.add(mesh);
    }
    return uniforms;
  }

  private buildSnowfall(count: number): Record<string, THREE.IUniform> {
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3);
    const rand = mulberry32(772026);

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 76;
      pos[i * 3 + 1] = rand() * 38 - 8;
      pos[i * 3 + 2] = (rand() - 0.5) * 76;
      const layer = rand();
      seed[i * 3] = 0.55 + layer * 1.45;
      seed[i * 3 + 1] = rand() * Math.PI * 2;
      seed[i * 3 + 2] = layer > 0.91 ? 2.4 + rand() * 2.0 : 0.7 + rand() * 1.3;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));

    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uSwirl: { value: 0.35 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
    };

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uSwirl;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vSoft;
        void main() {
          vec3 p = position;
          float speed = aSeed.x;
          float phase = aSeed.y;
          float sz = aSeed.z;
          p.y = mod(p.y - uTime * speed + 8.0, 38.0) - 8.0;
          p.x += sin(uTime * 0.52 + phase + p.y * 0.14) * (0.9 + uSwirl * 1.2);
          p.z += cos(uTime * 0.44 + phase * 1.2 + p.y * 0.12) * (0.9 + uSwirl * 1.2);

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(sz * uPixelRatio * (96.0 / max(4.0, -mv.z)), 1.0, 22.0);
          gl_Position = projectionMatrix * mv;

          float yFade = smoothstep(-8.0, -5.2, p.y) * smoothstep(30.0, 24.0, p.y);
          vAlpha = yFade * (0.38 + 0.30 * sin(uTime * 1.9 + phase));
          vSoft = sz > 2.1 ? 1.0 : 0.0;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vSoft;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float core = vSoft > 0.5
            ? smoothstep(0.5, 0.06, d) * 0.28
            : pow(max(0.0, 1.0 - d * 2.0), 2.0) * 0.72;
          gl_FragColor = vec4(vec3(0.98, 0.96, 0.90), core * vAlpha);
        }
      `
    });
    this.sanctuaryWorld.add(new THREE.Points(geo, mat));
    return uniforms;
  }

  private buildFrozenLakeFloor(): Record<string, THREE.IUniform> {
    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uShock: { value: 0 },
      uGlow: { value: 0 }
    };

    const geo = new THREE.CircleGeometry(46, 96);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vPos;
        void main() {
          vPos = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uShock;
        uniform float uGlow;
        varying vec2 vPos;

        float hash2(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        void main() {
          float r = length(vPos);
          float nr = r / 46.0;
          if (nr > 1.0) discard;

          float centerPool = exp(-r * 0.20) * (0.08 + uGlow * 0.30);
          float w1 = sin(r * 1.80 - uTime * 1.65);
          float ring1 = pow(max(0.0, w1), 16.0) * exp(-r * 0.095) * (0.06 + uGlow * 0.20);

          float shockRadius = (1.0 - uShock) * 32.0;
          float shock = exp(-abs(r - shockRadius) * 1.3) * uShock * 0.85;

          vec2 grid = vPos * 1.55;
          vec2 id = floor(grid);
          vec2 f = fract(grid) - 0.5;
          float rnd = hash2(id);
          vec2 offset = vec2(hash2(id + 13.7) - 0.5, hash2(id + 29.3) - 0.5) * 0.65;
          float distDot = length(f - offset);
          float sparkle = smoothstep(0.08, 0.0, distDot) * step(0.84, rnd) * (0.35 + 0.65 * sin(uTime * 2.8 + rnd * 24.0));
          float frost = sparkle * exp(-r * 0.065) * (0.18 + uGlow * 0.45);

          // Shimmering vertical water-mirror reflection column + subtle northern-lights emerald sheen on frozen obsidian ice
          float mirrorBeam = exp(-abs(vPos.x) * 0.42) * smoothstep(-2.0, 14.0, vPos.y) * exp(-max(0.0, vPos.y) * 0.09);
          float waterRip = 0.6 + 0.4 * sin(vPos.y * 4.2 - uTime * 2.4 + sin(vPos.x * 1.5));
          float iceReflection = mirrorBeam * waterRip * uGlow * 0.30;
          float auroraSheen = (0.5 + 0.5 * sin(vPos.x * 0.16 + uTime * 0.35)) * exp(-abs(r - 16.0) * 0.12) * uGlow * 0.12;

          float fade = smoothstep(1.0, 0.16, nr);
          vec3 emeraldIce = vec3(0.015, 0.16, 0.10);
          vec3 warmGold = vec3(0.90, 0.62, 0.16);
          vec3 col = mix(emeraldIce, warmGold, clamp(centerPool * 1.8 + shock + ring1 * 2.0 + frost + iceReflection * 2.2, 0.0, 1.0));
          col += vec3(0.02, 0.26, 0.16) * auroraSheen;

          float alpha = (centerPool + ring1 + shock + frost + iceReflection + auroraSheen) * fade * 0.78;
          gl_FragColor = vec4(max(vec3(0.0), col), alpha);
        }
      `
    });
    const floor = new THREE.Mesh(geo, mat);
    floor.position.y = -6.2;
    this.sanctuaryWorld.add(floor);
    return uniforms;
  }

  private buildLuminousPineForest(treeCount: number): Record<string, THREE.IUniform> {
    const ptsPerTree = 340;
    const total = treeCount * ptsPerTree;
    const pos = new Float32Array(total * 3);
    const roles = new Float32Array(total);
    const sz = new Float32Array(total);
    const ph = new Float32Array(total);
    const rand = mulberry32(481516);

    let ptr = 0;
    for (let t = 0; t < treeCount; t++) {
      const angle = (t / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.16;
      const dist = 16.5 + rand() * 20.0;
      const cx = Math.cos(angle) * dist;
      const cz = Math.sin(angle) * dist;
      const h = 4.4 + rand() * 4.8;
      const maxR = h * 0.34;
      const baseY = -6.2;

      for (let i = 0; i < ptsPerTree; i++) {
        const u = Math.pow(rand(), 0.78);
        const hn = 1 - u;
        const r = Math.pow(1 - hn, 0.92) * maxR * (0.35 + 0.65 * Math.pow(rand(), 0.4));
        const a = rand() * Math.PI * 2;
        pos[ptr * 3] = cx + Math.cos(a) * r;
        pos[ptr * 3 + 1] = baseY + hn * h;
        pos[ptr * 3 + 2] = cz + Math.sin(a) * r;
        roles[ptr] = rand() < 0.88 ? rand() * 0.85 : 1.0;
        sz[ptr] = 0.7 + rand() * 0.9;
        ph[ptr] = rand() * Math.PI * 2;
        ptr++;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aRole', new THREE.BufferAttribute(roles, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));

    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uAwaken: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
    };

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms,
      vertexShader: /* glsl */ `
        attribute float aRole;
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uAwaken;
        uniform float uPixelRatio;
        varying float vRole;
        varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vRole = aRole;
          float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + aPhase);
          vAlpha = (0.16 + uAwaken * 0.84) * twinkle;
          gl_PointSize = clamp(aSize * uPixelRatio * (76.0 / max(6.0, -mv.z)), 1.0, 14.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vRole;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float g = pow(max(0.0, 1.0 - d * 2.0), 2.3);
          vec3 emerald = vec3(0.015, 0.30, 0.16);
          vec3 gold = vec3(0.95, 0.68, 0.18);
          vec3 col = vRole > 0.92 ? gold : emerald;
          gl_FragColor = vec4(col, g * vAlpha * (vRole > 0.92 ? 0.52 : 0.32));
        }
      `
    });
    this.sanctuaryWorld.add(new THREE.Points(geo, mat));
    return uniforms;
  }

  private buildStarlightOrbitRings(): Record<string, THREE.IUniform> {
    const count = 2400;
    const pos = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    const ph = new Float32Array(count);
    const rand = mulberry32(314159);

    for (let i = 0; i < count; i++) {
      const ring = i % 2;
      const a = rand() * Math.PI * 2;
      const baseR = ring === 0 ? 7.4 : 8.9;
      const r = baseR + (rand() - 0.5) * 0.72;
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      const ly = (rand() - 0.5) * 0.24;

      const tiltX = ring === 0 ? 0.34 : -0.28;
      const tiltZ = ring === 0 ? 0.18 : -0.22;
      const v = new THREE.Vector3(lx, ly, lz);
      v.applyEuler(new THREE.Euler(tiltX, 0, tiltZ));
      v.y += ring === 0 ? -0.4 : 2.1;

      pos[i * 3] = v.x;
      pos[i * 3 + 1] = v.y;
      pos[i * 3 + 2] = v.z;
      sz[i] = 0.65 + rand() * 1.15;
      ph[i] = rand() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));

    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
    };

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTwinkle;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vTwinkle = 0.45 + 0.55 * sin(uTime * 3.4 + aPhase);
          gl_PointSize = clamp(aSize * uPixelRatio * (86.0 / max(4.0, -mv.z)), 1.0, 14.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying float vTwinkle;
        void main() {
          if (uOpacity <= 0.01) discard;
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float g = pow(max(0.0, 1.0 - d * 2.0), 2.3);
          gl_FragColor = vec4(vec3(0.98, 0.78, 0.30), g * vTwinkle * uOpacity * 0.52);
        }
      `
    });
    this.ringsGroup.add(new THREE.Points(geo, mat));
    return uniforms;
  }

  private buildGrowingEmeraldTree(count: number) {
    const pos = new Float32Array(count * 3);
    const heights = new Float32Array(count);
    const roles = new Float32Array(count);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    const rand = mulberry32(20261225);
    const treeH = 14.0;
    const baseY = -6.0;
    const maxR = 5.55;
    const tiers = 8;

    const foliageEnd = Math.floor(count * 0.70);
    const garlandEnd = Math.floor(count * 0.87);
    const ornamentEnd = Math.floor(count * 0.96);

    for (let i = 0; i < count; i++) {
      let x = 0;
      let y = 0;
      let z = 0;
      let hNorm = 0;
      let role = 0;
      let size = 1.0;

      if (i < foliageEnd) {
        const u = Math.pow(rand(), 0.75);
        hNorm = 1 - u;
        const tierPos = hNorm * tiers;
        const tierFrac = tierPos - Math.floor(tierPos);
        const tierFlare = 1.0 + 0.28 * Math.pow(1.0 - tierFrac, 1.45) * (1.0 - hNorm * 0.40);
        const coneR = Math.pow(1.0 - hNorm, 0.90) * maxR * tierFlare;

        const shell = 0.22 + 0.78 * Math.pow(rand(), 0.34);
        const angle = rand() * Math.PI * 2;
        const lobes = 1.0 + 0.14 * Math.sin(angle * (7 + Math.floor((1 - hNorm) * 4)) + Math.floor(tierPos) * 1.3);
        const r = coneR * shell * lobes;
        const droop = -0.38 * Math.pow(shell, 2.0) * (1.0 - hNorm * 0.55);

        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        y = baseY + hNorm * treeH + droop + (rand() - 0.5) * 0.24;

        role = shell > 0.78 ? 0.55 + rand() * 0.45 : rand() * 0.55;
        size = 0.78 + rand() * 0.95;
      } else if (i < garlandEnd) {
        const idx = i - foliageEnd;
        const total = garlandEnd - foliageEnd;
        const strand = idx % 2;
        hNorm = clamp01(idx / total + (rand() - 0.5) * 0.008);
        const turns = 5.5;
        const angle = hNorm * Math.PI * 2 * turns + strand * Math.PI;
        const r = (Math.pow(1.0 - hNorm, 0.90) * maxR + 0.28 * (1.0 - hNorm)) * (0.98 + rand() * 0.04);

        x = Math.cos(angle) * r + (rand() - 0.5) * 0.11;
        z = Math.sin(angle) * r + (rand() - 0.5) * 0.11;
        y = baseY + hNorm * treeH + (rand() - 0.5) * 0.24;
        role = 1.85 + rand() * 0.45;
        size = 0.95 + rand() * 1.1;
      } else if (i < ornamentEnd) {
        const clusterCount = 54;
        const cIdx = (i - garlandEnd) % clusterCount;
        const cr = mulberry32(4400 + cIdx * 53);
        hNorm = 0.08 + cr() * 0.85;
        const cAngle = cr() * Math.PI * 2;
        const cRadius = Math.pow(1.0 - hNorm, 0.90) * maxR * 0.98;
        const cx = Math.cos(cAngle) * cRadius;
        const cz = Math.sin(cAngle) * cRadius;
        const cy = baseY + hNorm * treeH;

        const theta = rand() * Math.PI * 2;
        const phi = Math.acos(2 * rand() - 1);
        const orbR = 0.18 * Math.cbrt(rand());
        x = cx + orbR * Math.sin(phi) * Math.cos(theta);
        y = cy + orbR * Math.cos(phi);
        z = cz + orbR * Math.sin(phi) * Math.sin(theta);

        role = cIdx % 2 === 0 ? 2.95 : 2.55;
        size = 0.95 + rand() * 0.95;
      } else {
        if (rand() < 0.38) {
          const a = rand() * Math.PI * 2;
          const r = 0.32 + rand() * 0.52;
          x = Math.cos(a) * r;
          z = Math.sin(a) * r;
          y = baseY - 0.1 + rand() * 1.2;
          hNorm = 0.02;
          role = 1.8;
          size = 0.75 + rand() * 0.6;
        } else {
          const a = rand() * Math.PI * 2;
          hNorm = rand();
          const r = Math.pow(1.0 - hNorm, 0.85) * maxR + 0.9 + rand() * 2.4;
          x = Math.cos(a) * r;
          z = Math.sin(a) * r;
          y = baseY + hNorm * (treeH + 1.2);
          role = 2.4;
          size = 0.58 + rand() * 0.95;
        }
      }

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      heights[i] = hNorm;
      roles[i] = role;
      sizes[i] = size;
      phases[i] = rand() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1));
    geo.setAttribute('aRole', new THREE.BufferAttribute(roles, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const makeTreeMaterial = (isReflection: boolean) => {
      const uniforms: Record<string, THREE.IUniform> = {
        uTime: { value: 0 },
        uGrowth: { value: 0 },
        uIgnite: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uOpacityScale: { value: isReflection ? 0.54 : 1.0 },
        uIsReflection: { value: isReflection ? 1.0 : 0.0 }
      };

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms,
        vertexShader: /* glsl */ `
          attribute float aHeight;
          attribute float aRole;
          attribute float aSize;
          attribute float aPhase;

          uniform float uTime;
          uniform float uGrowth;
          uniform float uIgnite;
          uniform float uPixelRatio;
          uniform float uIsReflection;

          varying float vRole;
          varying float vReveal;
          varying float vTwinkle;
          varying float vHeight;

          void main() {
            float reveal = smoothstep(aHeight - 0.10, aHeight + 0.04, uGrowth);

            vec3 p = position;
            float swirl = (1.0 - reveal) * 2.4;
            float cs = cos(swirl);
            float sn = sin(swirl);
            p.xz = mat2(cs, -sn, sn, cs) * (p.xz * (0.18 + 0.82 * reveal));
            p.y -= (1.0 - reveal) * 0.85;

            float shimmer = uIsReflection > 0.5 ? sin(uTime * 2.6 + aHeight * 18.0 + aPhase) * 0.14 : 0.0;
            p.x += sin(uTime * 0.7 + aPhase) * 0.035 + shimmer;
            p.y += cos(uTime * 0.9 + aPhase * 1.2) * 0.035;
            p.z += sin(uTime * 0.65 + aPhase * 0.8) * 0.035;

            vRole = aRole;
            vReveal = reveal;
            vHeight = aHeight;

            float isOrn = smoothstep(2.35, 2.95, aRole);
            float baseTwinkle = 0.72 + 0.28 * sin(uTime * 2.8 + aPhase * 2.3);
            vTwinkle = mix(baseTwinkle, (0.35 + 0.92 * uIgnite) * (0.68 + 0.42 * sin(uTime * 3.8 + aPhase * 2.8)), isOrn);

            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float sz = aSize * (0.45 + 0.55 * reveal) * (1.0 + isOrn * uIgnite * 0.22);
            gl_PointSize = reveal > 0.005
              ? clamp(sz * uPixelRatio * (70.0 / max(4.0, -mv.z)), 1.2, 18.0)
              : 0.0;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOpacityScale;
          uniform float uIsReflection;
          varying float vRole;
          varying float vReveal;
          varying float vTwinkle;
          varying float vHeight;

          void main() {
            if (vReveal <= 0.01) discard;
            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            if (d > 0.5) discard;

            float core = exp(-d * d * 34.0);
            float halo = pow(max(0.0, 1.0 - d * 2.0), 2.6) * 0.42;
            float shape = core * 0.88 + halo;

            vec3 deepEmerald = vec3(0.008, 0.24, 0.14);
            vec3 jadePine = vec3(0.035, 0.48, 0.25);
            vec3 antiqueGold = vec3(0.92, 0.58, 0.08);
            vec3 warmGold = vec3(1.0, 0.84, 0.36);

            vec3 col;
            if (vRole < 1.0) {
              col = mix(deepEmerald, jadePine, vRole);
            } else if (vRole < 2.2) {
              col = mix(jadePine, antiqueGold, smoothstep(1.0, 2.0, vRole));
            } else {
              col = mix(antiqueGold, warmGold, smoothstep(2.2, 2.95, vRole));
            }

            float isLuminous = smoothstep(1.6, 2.8, vRole);
            col = mix(col, vec3(1.0, 0.92, 0.68), core * (0.10 + isLuminous * 0.36));

            float reflFade = uIsReflection > 0.5 ? (1.0 - smoothstep(0.12, 0.88, vHeight)) : 1.0;
            float alpha = shape * vReveal * vTwinkle * mix(0.28, 0.50, isLuminous) * uOpacityScale * reflFade;
            gl_FragColor = vec4(max(vec3(0.0), col), alpha);
          }
        `
      });

      return { mat, uniforms };
    };

    const main = makeTreeMaterial(false);
    this.treeGroup.add(new THREE.Points(geo, main.mat));

    const refl = makeTreeMaterial(true);
    const reflPoints = new THREE.Points(geo, refl.mat);
    reflPoints.scale.set(1.02, -0.72, 1.02);
    reflPoints.position.y = -10.55;
    this.treeGroup.add(reflPoints);

    // 68 Jeweler-Grade 4-Point Star Diffraction Fairy-Light Glints nestled on the outer pine boughs
    // (85% champagne-gold diamond glint, 15% emerald-crystal jewel sparkle)
    const gCount = 68;
    const gPos = new Float32Array(gCount * 3);
    const gH = new Float32Array(gCount);
    const gPh = new Float32Array(gCount);
    const gCol = new Float32Array(gCount * 3);
    const gRand = mulberry32(88992026);
    const cGoldJewel = new THREE.Color(0xffe7a8);
    const cEmeraldJewel = new THREE.Color(0x6ee7b7);

    for (let i = 0; i < gCount; i++) {
      const hn = 0.06 + (i / gCount) * 0.88;
      const a = i * 2.39996 + gRand() * 0.3;
      const r = Math.pow(1.0 - hn, 0.90) * maxR * (0.94 + gRand() * 0.10);
      gPos[i * 3] = Math.cos(a) * r;
      gPos[i * 3 + 1] = baseY + hn * treeH;
      gPos[i * 3 + 2] = Math.sin(a) * r;
      gH[i] = hn;
      gPh[i] = gRand() * Math.PI * 2;
      const c = i % 7 === 0 ? cEmeraldJewel : cGoldJewel;
      gCol[i * 3] = c.r;
      gCol[i * 3 + 1] = c.g;
      gCol[i * 3 + 2] = c.b;
    }

    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
    gGeo.setAttribute('aHeight', new THREE.BufferAttribute(gH, 1));
    gGeo.setAttribute('aPhase', new THREE.BufferAttribute(gPh, 1));
    gGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3));

    const glintsUniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uGrowth: { value: 0 },
      uIgnite: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
    };
    const gMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: glintsUniforms,
      vertexShader: /* glsl */ `
        attribute float aHeight;
        attribute float aPhase;
        uniform float uTime;
        uniform float uGrowth;
        uniform float uIgnite;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vSpark;
        void main() {
          vColor = color;
          float reveal = smoothstep(aHeight - 0.05, aHeight + 0.04, uGrowth);
          // Slow breathing jewel sparkle wave traveling gracefully up the tree
          float wave = pow(0.5 + 0.5 * sin(uTime * 2.6 + aPhase + aHeight * 6.0), 3.0);
          vSpark = reveal * (0.18 + 0.82 * uIgnite) * (0.28 + 0.72 * wave);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = vSpark > 0.02
            ? clamp((13.0 + wave * 11.0) * uPixelRatio * (17.0 / max(5.0, -mv.z)), 4.0, 23.0)
            : 0.0;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vSpark;
        void main() {
          if (vSpark <= 0.02) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          // Razor-crisp haute-joaillerie 4-point diamond starlight (zero muddy gray-white fog blobs!)
          float core = exp(-d * d * 96.0);
          float h = exp(-abs(uv.y) * 44.0) * exp(-abs(uv.x) * 4.8) * 0.84;
          float v = exp(-abs(uv.x) * 44.0) * exp(-abs(uv.y) * 4.8) * 0.84;
          float halo = pow(max(0.0, 1.0 - d * 2.0), 3.4) * 0.12;
          gl_FragColor = vec4(vColor, (core * 0.86 + h + v + halo) * vSpark * 0.74);
        }
      `
    });
    this.treeGroup.add(new THREE.Points(gGeo, gMat));

    return { mainUniforms: main.uniforms, reflUniforms: refl.uniforms, glintsUniforms };
  }

  private buildRadiantFiligreeStar(): {
    flareUniforms: Record<string, THREE.IUniform>;
    particleUniforms: Record<string, THREE.IUniform>;
  } {
    // Graceful luminous crystal-filigree 5-pointed star sitting cleanly at the tree apex (zero clunky low-poly polygons!)
    this.starTopperGroup.position.set(0, 8.52, 0);
    this.starMesh = new THREE.Group();

    const outerR = 1.16;
    const innerR = 0.34; // Slender, noble haute-joaillerie proportions (not stubby!)
    const apexZ = 0.24;

    const ringPts: THREE.Vector3[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 === 0 ? outerR : innerR;
      ringPts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }

    // 1. Delicate 3D golden jewelry wireframe filigree (outer silhouette + inner facet ridges)
    const lineVerts: number[] = [];
    const frontApex = new THREE.Vector3(0, 0, apexZ);
    const backApex = new THREE.Vector3(0, 0, -apexZ);
    for (let i = 0; i < 10; i++) {
      const a = ringPts[i];
      const b = ringPts[(i + 1) % 10];
      // Crisp outer star outline
      lineVerts.push(a.x, a.y, a.z, b.x, b.y, b.z);
      // Graceful ridge rays from tips to jewel apex
      if (i % 2 === 0) {
        lineVerts.push(a.x, a.y, a.z, frontApex.x, frontApex.y, frontApex.z);
        lineVerts.push(a.x, a.y, a.z, backApex.x, backApex.y, backApex.z);
      }
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xffe8a6,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.starMesh.add(new THREE.LineSegments(lineGeo, lineMat));

    // 2. Sculpted Stardust Diamond Lattice (1,520 shimmering champagne-gold particles + delicate crown stem)
    const pCount = 1520;
    const pos = new Float32Array(pCount * 3);
    const col = new Float32Array(pCount * 3);
    const sz = new Float32Array(pCount);
    const ph = new Float32Array(pCount);
    const rand = mulberry32(251299);
    const cCore = new THREE.Color(0xfff8e2);
    const cGold = new THREE.Color(0xf7c95c);
    const cAmber = new THREE.Color(0xd99226);
    const tmp = new THREE.Color();

    for (let i = 0; i < pCount; i++) {
      let px = 0;
      let py = 0;
      let pz = 0;

      if (i >= pCount - 120) {
        // Delicate golden crown collar organically uniting star base with the emerald tree apex
        const u = rand();
        const ang = rand() * Math.PI * 2;
        const r = 0.06 + u * 0.22;
        px = Math.cos(ang) * r;
        pz = Math.sin(ang) * r;
        py = -0.34 - u * 0.46;
        tmp.lerpColors(cAmber, cGold, 1.0 - u);
        sz[i] = 0.75 + rand() * 0.65;
      } else {
        const tri = Math.floor(rand() * 10);
        const a = ringPts[tri];
        const b = ringPts[(tri + 1) % 10];
        const apex = rand() < 0.5 ? frontApex : backApex;

        if (i < (pCount - 120) * 0.55) {
          const edgePick = rand();
          const u = rand();
          if (edgePick < 0.55) {
            px = a.x + (b.x - a.x) * u;
            py = a.y + (b.y - a.y) * u;
            pz = (rand() - 0.5) * 0.06;
          } else {
            const tip = ringPts[Math.floor(rand() * 5) * 2];
            px = tip.x * u;
            py = tip.y * u;
            pz = apex.z * (1 - u);
          }
          tmp.lerpColors(cGold, cCore, rand() * 0.75);
          sz[i] = 0.85 + rand() * 0.9;
        } else {
          let r1 = rand();
          let r2 = rand();
          if (r1 + r2 > 1) {
            r1 = 1 - r1;
            r2 = 1 - r2;
          }
          const r0 = 1 - r1 - r2;
          px = apex.x * r0 + a.x * r1 + b.x * r2;
          py = apex.y * r0 + a.y * r1 + b.y * r2;
          pz = apex.z * r0 + a.z * r1 + b.z * r2;
          tmp.lerpColors(cAmber, cGold, rand());
          sz[i] = 0.65 + rand() * 0.8;
        }
      }

      pos[i * 3] = px + (rand() - 0.5) * 0.025;
      pos[i * 3 + 1] = py + (rand() - 0.5) * 0.025;
      pos[i * 3 + 2] = pz + (rand() - 0.5) * 0.025;
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;
      ph[i] = rand() * Math.PI * 2;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    pGeo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));

    const particleUniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
    };
    const pMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: particleUniforms,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uOpacity;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vColor = color;
          vTwinkle = 0.72 + 0.28 * sin(uTime * 4.5 + aPhase);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = uOpacity > 0.01
            ? clamp(aSize * uPixelRatio * (76.0 / max(4.0, -mv.z)), 1.2, 11.0)
            : 0.0;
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
          float core = exp(-d * d * 36.0);
          float halo = pow(max(0.0, 1.0 - d * 2.0), 2.5) * 0.38;
          gl_FragColor = vec4(vColor, (core * 0.85 + halo) * vTwinkle * uOpacity * 0.44);
        }
      `
    });
    this.starMesh.add(new THREE.Points(pGeo, pMat));
    this.starMesh.userData.wireMat = lineMat;
    this.starTopperGroup.add(this.starMesh);

    // 3. Ethereal Diamond Starburst & Refined Anamorphic Horizontal Gleam (subtle, never blobby!)
    const flareUniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uPower: { value: 0 }
    };
    const flareMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: flareUniforms,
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
        uniform float uPower;
        varying vec2 vUv;
        void main() {
          if (uPower <= 0.01) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float d = length(p);
          if (d >= 1.0) discard;

          float edgeMask = smoothstep(1.0, 0.32, abs(p.x)) * smoothstep(1.0, 0.32, abs(p.y));
          float radialMask = smoothstep(1.0, 0.2, d);

          float coreGlow = exp(-d * 6.8) * radialMask;
          float streakH = exp(-abs(p.y) * 42.0) * exp(-abs(p.x) * 2.8) * edgeMask * 0.88;
          float streakV = exp(-abs(p.x) * 38.0) * exp(-abs(p.y) * 4.8) * edgeMask * 0.44;
          // Delicate 45-degree diamond cross rays
          vec2 p45 = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p;
          float diag1 = exp(-abs(p45.y) * 52.0) * exp(-abs(p45.x) * 5.2) * radialMask * 0.36;
          float diag2 = exp(-abs(p45.x) * 52.0) * exp(-abs(p45.y) * 5.2) * radialMask * 0.36;
          float pulse = 0.88 + 0.12 * sin(uTime * 3.0);

          vec3 col = mix(vec3(1.0, 0.82, 0.40), vec3(1.0, 0.97, 0.88), coreGlow);
          float alpha = (coreGlow * 0.62 + streakH + streakV + diag1 + diag2) * uPower * pulse;
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    this.starTopperGroup.add(new THREE.Mesh(new THREE.PlaneGeometry(11.5, 6.4), flareMat));
    this.starTopperGroup.visible = false;
    this.starTopperGroup.scale.setScalar(0.001);
    return { flareUniforms, particleUniforms };
  }

  private buildTrailPoints(posArr: Float32Array, alphaArr: Float32Array, colorHex: number): THREE.Points {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphaArr, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
      },
      vertexShader: /* glsl */ `
        attribute float aAlpha;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((1.4 + aAlpha * 2.9) * uPixelRatio * (112.0 / max(4.0, -mv.z)), 1.0, 17.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.01) discard;
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float g = pow(max(0.0, 1.0 - d * 2.0), 2.3);
          gl_FragColor = vec4(uColor, g * vAlpha * 0.80);
        }
      `
    });
    return new THREE.Points(geo, mat);
  }

  private initMeteors(poolSize: number): void {
    for (let i = 0; i < poolSize; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 0.92, 0.72, 0.12, 0.34, 0.20]), 3));
      const line = new THREE.Line(
        geo,
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending
        })
      );
      const orb = createSoftOrbMesh(0.75, 0xffe8a8);
      line.visible = false;
      orb.mesh.visible = false;
      this.scene.add(line, orb.mesh);
      this.meteors.push({
        line,
        head: orb.mesh,
        start: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 1.3,
        length: 7.4,
        active: false
      });
      orb.mesh.userData.opacityUniform = orb.opacityUniform;
    }
  }

  private spawnMeteor(fromRight: boolean): void {
    const m = this.meteors.find((x) => !x.active);
    if (!m) return;
    m.start.set(fromRight ? 26 : -26, 15 + Math.random() * 6, -26 - Math.random() * 12);
    m.vel.set(fromRight ? -28 : 28, -9.0, 1.5);
    m.age = 0;
    m.life = 1.25;
    m.length = 7.6;
    m.active = true;
    m.line.visible = true;
    m.head.visible = true;
  }

  private clearTransientFX(): void {
    this.cometAlpha.fill(0);
    this.helixAlpha.fill(0);
    this.cometTrail.geometry.attributes.aAlpha.needsUpdate = true;
    this.helixTrail.geometry.attributes.aAlpha.needsUpdate = true;
    this.reindeerRig.clearTrail();
    this.meteors.forEach((m) => {
      m.active = false;
      m.line.visible = false;
      m.head.visible = false;
    });
  }

  // ==================== PUBLIC PLAYBACK CONTROLS ====================
  public play(): void {
    if (this.ended) {
      this.replay();
      return;
    }
    this.playing = true;
    this.lastTick = performance.now();
    this.score.resume(this.filmTime);
    this.notifyUI();
  }

  public pause(): void {
    this.playing = false;
    this.score.suspend();
    this.notifyUI();
  }

  public togglePlay(): void {
    if (this.playing && !this.ended) this.pause();
    else this.play();
  }

  public replay(): void {
    this.filmTime = 0;
    this.playing = true;
    this.ended = false;
    this.triggeredEvents.clear();
    this.shockwaveEnergy = 0;
    this.cameraNeedsSnap = true;
    this.clearTransientFX();
    this.score.resetTimeline(0);
    this.notifyUI();
  }

  public seek(seconds: number): void {
    this.filmTime = Math.max(0, Math.min(FILM_DURATION, seconds));
    this.ended = this.filmTime >= FILM_DURATION;
    this.triggeredEvents.clear();
    this.cameraNeedsSnap = true;
    this.clearTransientFX();
    this.score.resetTimeline(this.filmTime);

    const cueTimes: Record<string, number> = {
      meteor0: 9.5,
      impact: 13.5,
      ignite: 20.1,
      meteor1: 22.2
    };
    for (const [k, ct] of Object.entries(cueTimes)) {
      if (ct < this.filmTime - 0.15) this.triggeredEvents.add(k);
    }
    this.notifyUI();
  }

  public async toggleSound(): Promise<boolean> {
    if (this.score.isEnabled()) {
      this.score.disable();
      this.notifyUI();
      return false;
    }
    await this.score.enable();
    this.score.resetTimeline(this.filmTime);
    this.notifyUI();
    return true;
  }

  public async exportFullFilm(onDone?: () => void): Promise<boolean> {
    if (this.exporter.isExporting()) {
      this.exporter.stop();
      this.notifyUI();
      return false;
    }
    await this.score.enable();
    // Temporarily lock WebGL backing buffer to crisp 1920x1080 (keeping CSS 16:9 viewport scaling)
    this.isExportSizeLocked = true;
    this.setRenderResolution(1920, 1080, 1);
    this.replay();
    const ok = this.exporter.start(this.canvas, this.score.getAudioStream(), () => {
      this.isExportSizeLocked = false;
      this.handleResize();
      this.notifyUI();
      onDone?.();
    });
    if (!ok) {
      this.isExportSizeLocked = false;
      this.handleResize();
    }
    this.notifyUI();
    return ok;
  }

  private getSceneId(t: number): SceneId {
    if (t < 7.5) return 1;
    if (t < 13.0) return 2;
    if (t < 21.0) return 3;
    return 4;
  }

  private getSceneLabel(): string {
    const t = this.filmTime;
    if (t < 7.5) return '场景一 · 星海之诞';
    if (t < 13.0) return '场景二 · 极光云海驰骋';
    if (t < 21.0) return '场景三 · 冰晶圣域生长';
    return '场景四 · 圣夜礼赞终章';
  }

  private notifyUI(): void {
    this.onState?.({
      time: this.filmTime,
      duration: FILM_DURATION,
      playing: this.playing,
      ended: this.ended,
      soundOn: this.score.isEnabled(),
      exporting: this.exporter.isExporting(),
      sceneLabel: this.getSceneLabel()
    });
  }

  // ==================== PER-SCENE SILKY CAMERA ENGINE ====================
  private updateSceneCamera(
    sceneId: SceneId,
    localProgress: number,
    dt: number,
    trackTarget: THREE.Vector3 | null,
    trackWeight: number
  ): void {
    const rig = this.sceneRigs[sceneId];
    const u = clamp01(localProgress);

    rig.posCurve.getPoint(u, this.desiredCamPos);
    rig.lookCurve.getPoint(u, this.desiredCamLook);

    if (trackTarget && trackWeight > 0.001) {
      this.desiredCamLook.lerp(trackTarget, trackWeight);
    }

    // Seamless camera breath transition into the lingering finale hold (zero jump at t = 36s!)
    const endBlend = smoothstep(FILM_DURATION - 1.5, FILM_DURATION, this.filmTime);
    this.desiredCamPos.x += Math.sin(this.ambientTime * 0.28) * 0.42 * endBlend;
    this.desiredCamPos.y += Math.cos(this.ambientTime * 0.34) * 0.14 * endBlend + Math.sin(this.ambientTime * 0.72) * 0.10 * (1.0 - endBlend);

    const tangent = rig.posCurve.getTangent(u);
    const bankMask = sceneId === 4 ? 1.0 - smoothstep(0.65, 0.92, u) : 1.0;
    const desiredRoll = THREE.MathUtils.clamp(-tangent.x * 0.028, -0.036, 0.036) * bankMask;

    const desiredFov =
      u < 0.5
        ? THREE.MathUtils.lerp(rig.fovStart, rig.fovMid, smoothstep(0, 0.5, u))
        : THREE.MathUtils.lerp(rig.fovMid, rig.fovEnd, smoothstep(0.5, 1.0, u));

    if (this.cameraNeedsSnap) {
      this.smoothCamPos.copy(this.desiredCamPos);
      this.smoothCamLook.copy(this.desiredCamLook);
      this.smoothRoll = desiredRoll;
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
      this.cameraNeedsSnap = false;
    } else {
      const posAlpha = 1.0 - Math.exp(-dt * 4.8);
      const lookAlpha = 1.0 - Math.exp(-dt * 5.6);
      this.smoothCamPos.lerp(this.desiredCamPos, posAlpha);
      this.smoothCamLook.lerp(this.desiredCamLook, lookAlpha);
      this.smoothRoll += (desiredRoll - this.smoothRoll) * (1.0 - Math.exp(-dt * 4.2));
      const nextFov = this.camera.fov + (desiredFov - this.camera.fov) * (1.0 - Math.exp(-dt * 4.6));
      if (Math.abs(this.camera.fov - nextFov) > 0.01) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
    }

    this.camera.position.copy(this.smoothCamPos);
    this.camera.up.set(Math.sin(this.smoothRoll), Math.cos(this.smoothRoll), 0);
    this.camera.lookAt(this.smoothCamLook);
  }

  private fireOnce(id: string, triggerTime: number, fn: () => void): void {
    if (!this.triggeredEvents.has(id) && this.filmTime >= triggerTime && this.filmTime - triggerTime < 0.7) {
      this.triggeredEvents.add(id);
      fn();
    }
  }

  private decayTrail(posArr: Float32Array, alphaArr: Float32Array, dt: number, rate: number, gravity: number): boolean {
    let dirty = false;
    for (let i = 0; i < alphaArr.length; i++) {
      if (alphaArr[i] > 0.004) {
        alphaArr[i] = Math.max(0, alphaArr[i] - dt * rate);
        posArr[i * 3 + 1] -= dt * gravity;
        dirty = true;
      }
    }
    return dirty;
  }

  // ==================== MAIN MULTI-SCENE CINEMA LOOP ====================
  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTick) / 1000);
    this.lastTick = now;
    this.ambientTime += dt;

    if (this.playing && !this.ended) {
      this.filmTime += dt;
      this.score.update(this.filmTime);
      if (this.filmTime >= FILM_DURATION) {
        this.filmTime = FILM_DURATION;
        this.ended = true;
        if (this.exporter.isExporting()) {
          window.setTimeout(() => this.exporter.stop(), 800);
        }
        this.notifyUI();
      }
    }

    const t = this.filmTime;
    const nextSceneId = this.getSceneId(t);

    if (nextSceneId !== this.activeSceneId) {
      this.activeSceneId = nextSceneId;
      this.cameraNeedsSnap = true;
      this.reindeerRig.clearTrail();
      this.cometAlpha.fill(0);
      this.cometTrail.geometry.attributes.aAlpha.needsUpdate = true;
    }

    // 1. Opening fade, Optical Golden-Mist Scene Transitions, & Crisp Titles (Tightened 36s pacing!)
    this.fadeVeilMat.opacity = 1.0 - smoothstep(0.0, 1.1, t);
    this.openTitleMat.opacity = smoothstep(0.5, 1.6, t) * (1.0 - smoothstep(3.4, 4.6, t));
    this.endTitleMat.opacity = smoothstep(29.4, 32.0, t);

    const tr1 = Math.exp(-Math.pow((t - 7.5) / 0.45, 2));  // Nebula -> Volumetric Cloud Sea
    const tr2 = Math.exp(-Math.pow((t - 13.0) / 0.45, 2)); // Cloud Sea (punchy 5.5s!) -> Ice Sanctuary
    const tr3 = Math.exp(-Math.pow((t - 21.0) / 0.42, 2)); // Radiant Star Ignition -> Grand Finale
    this.transitionFlareMat.uniforms.uFlash.value = Math.max(tr1, tr2, tr3);
    this.transitionFlareMat.uniforms.uWarmth.value = tr3 > 0.25 ? 1.0 : 0.72;

    // 2. Scene Visibility
    this.nebulaScene.update(this.ambientTime, t, nextSceneId === 1);
    this.sanctuaryWorld.visible = nextSceneId === 3 || nextSceneId === 4;

    const starPts = this.scene.userData.starPoints as THREE.Points | undefined;
    if (starPts) starPts.userData.starTimeUniform.value = this.ambientTime;

    // 3. Per-Scene Actor Choreography & Dedicated Camera Rigs
    let cometDirty = this.decayTrail(this.cometPos, this.cometAlpha, dt, 0.72, 0.22);
    let cometActive = false;
    let cx = 0;
    let cy = 0;
    let cz = 0;

    if (nextSceneId === 1) {
      this.cloudSeaScene.update(this.ambientTime, false);
      this.reindeerRig.root.visible = false;
      this.reindeerRig.trailPoints.visible = false;

      if (t >= 3.8 && t <= 7.5) {
        cometActive = true;
        const p = clamp01((t - 3.8) / 3.7);
        const ease = Math.pow(p, 1.45);
        cx = Math.sin(p * Math.PI * 1.4) * 4.2;
        cy = -1.8 - ease * 10.2;
        cz = -10.0 + p * 14.0;
      }
      this.updateSceneCamera(1, t / 7.5, dt, cometActive ? new THREE.Vector3(cx, cy, cz) : null, cometActive ? 0.42 : 0);
    } else if (nextSceneId === 2) {
      // Punchy, exhilarating 5.5-second high-altitude reindeer sprint over the clouds!
      const localP = clamp01((t - 7.5) / 5.5);
      this.reindeerRig.trailPoints.visible = true;
      const teamPos = this.reindeerRig.updateSkyFlight(dt, this.ambientTime, localP);
      this.cloudSeaScene.update(this.ambientTime, true, teamPos);
      this.fireOnce('meteor0', 9.5, () => this.spawnMeteor(true));
      this.updateSceneCamera(2, localP, dt, teamPos, 0.58);
    } else if (nextSceneId === 3) {
      this.cloudSeaScene.update(this.ambientTime, false);
      const localP = clamp01((t - 13.0) / 8.0);
      this.reindeerRig.root.visible = false;
      this.reindeerRig.trailPoints.visible = false;

      if (t >= 13.0 && t <= 13.95) {
        cometActive = true;
        const p = clamp01((t - 13.0) / 0.95);
        cx = (1 - p) * 2.2;
        cy = 5.5 * (1 - p) - 6.0 * p;
        cz = (1 - p) * -2.2;
      }
      this.fireOnce('impact', 13.5, () => {
        this.shockwaveEnergy = 1.0;
      });
      this.fireOnce('ignite', 20.1, () => {
        this.shockwaveEnergy = 1.0;
      });

      this.updateSceneCamera(3, localP, dt, null, 0);
    } else {
      this.cloudSeaScene.update(this.ambientTime, false);
      const localP = clamp01((t - 21.0) / 15.0);
      const orbitActive = t >= 21.0 && t <= 31.4;
      const orbitP = clamp01((t - 21.0) / 10.4);
      this.reindeerRig.trailPoints.visible = true;
      this.reindeerRig.update(dt, this.ambientTime, orbitActive, orbitP);

      let trackPtr: THREE.Vector3 | null = null;
      let trackW = 0;
      if (orbitActive) {
        this.reindeerRig.getPositionAt(orbitP, this.reindeerWorldPos);
        trackPtr = this.reindeerWorldPos;
        trackW = Math.sin(orbitP * Math.PI) * 0.22;
      }
      this.updateSceneCamera(4, localP, dt, trackPtr, trackW);
    }

    // Soft radial comet head + analytical streaming golden tail
    if (cometActive) {
      this.cometHead.position.set(cx, cy, cz);
      this.cometHeadOpacity.value = 0.96;
      const tailLen = 90;
      for (let s = 0; s < tailLen; s++) {
        const back = s / tailLen;
        let bx = cx;
        let by = cy;
        let bz = cz;
        if (nextSceneId === 1) {
          const pBack = clamp01((t - 3.8 - back * 1.1) / 3.7);
          bx = Math.sin(pBack * Math.PI * 1.4) * 4.2;
          by = -1.8 - Math.pow(pBack, 1.45) * 10.2;
          bz = -10.0 + pBack * 14.0;
        } else {
          const pBack = clamp01((t - 13.0 - back * 0.45) / 0.95);
          bx = (1 - pBack) * 2.2;
          by = 5.5 * (1 - pBack) - 6.0 * pBack;
          bz = (1 - pBack) * -2.2;
        }
        const spread = back * 0.55;
        this.cometPos[s * 3] = bx + Math.sin(s * 12.7 + this.ambientTime * 6.0) * spread;
        this.cometPos[s * 3 + 1] = by + Math.cos(s * 9.3) * spread;
        this.cometPos[s * 3 + 2] = bz + Math.sin(s * 7.1) * spread;
        this.cometAlpha[s] = Math.pow(1.0 - back, 1.45) * 0.92;
      }
      cometDirty = true;
    } else {
      this.cometHeadOpacity.value = 0;
    }
    if (cometDirty) {
      this.cometTrail.geometry.attributes.position.needsUpdate = true;
      this.cometTrail.geometry.attributes.aAlpha.needsUpdate = true;
    }

    // 4. Update Sanctuary World Layers (Scenes 3 & 4)
    if (this.sanctuaryWorld.visible) {
      const growth = smoothstep(13.6, 19.9, t);
      const ignite = smoothstep(20.0, 21.3, t);

      this.treeUniforms.uTime.value = this.ambientTime;
      this.treeUniforms.uGrowth.value = growth;
      this.treeUniforms.uIgnite.value = ignite;
      this.treeReflectionUniforms.uTime.value = this.ambientTime;
      this.treeReflectionUniforms.uGrowth.value = growth;
      this.treeReflectionUniforms.uIgnite.value = ignite;
      this.treeGlintsUniforms.uTime.value = this.ambientTime;
      this.treeGlintsUniforms.uGrowth.value = growth;
      this.treeGlintsUniforms.uIgnite.value = ignite;
      this.treeGroup.rotation.y = this.ambientTime * 0.14;

      const giftScale = smoothstep(17.6, 20.8, t);
      this.giftsGroup.visible = giftScale > 0.02;
      if (this.giftsGroup.visible) {
        this.giftsGroup.scale.setScalar(0.35 + giftScale * 0.65);
        this.giftsUniforms.uTime.value = this.ambientTime;
        this.giftsUniforms.uOpacity.value = giftScale * giftScale;
      }

      // Twin ascending molten-gold spiral ribbons tapering cleanly to the apex
      let helixDirty = this.decayTrail(this.helixPos, this.helixAlpha, dt, 0.62, 0.25);
      const helixActive = t >= 13.6 && t <= 20.0;
      if (helixActive) {
        const p = clamp01((t - 13.6) / 6.4);
        const turns = 5.5;
        const y = -6.0 + p * 14.1;
        const r = Math.pow(1.0 - p, 0.92) * 5.65 + 0.08;
        const headAlpha = Math.sin(p * Math.PI) * (1.0 - smoothstep(0.86, 1.0, p));

        this.helixHeads.forEach((orb, strand) => {
          const ang = p * Math.PI * 2 * turns + strand * Math.PI + this.treeGroup.rotation.y;
          const hx = Math.cos(ang) * r;
          const hz = Math.sin(ang) * r;
          orb.mesh.position.set(hx, y, hz);
          orb.opacityUniform.value = headAlpha * 0.88;

          for (let e = 0; e < 2; e++) {
            const idx = this.helixCursor % this.helixAlpha.length;
            this.helixCursor++;
            this.helixPos[idx * 3] = hx + (Math.random() - 0.5) * 0.30;
            this.helixPos[idx * 3 + 1] = y + (Math.random() - 0.5) * 0.30;
            this.helixPos[idx * 3 + 2] = hz + (Math.random() - 0.5) * 0.30;
            this.helixAlpha[idx] = 0.90 * (1.0 - smoothstep(0.88, 1.0, p));
            helixDirty = true;
          }
        });
      } else {
        this.helixHeads.forEach((orb) => {
          orb.opacityUniform.value = 0;
        });
      }
      if (helixDirty) {
        this.helixTrail.geometry.attributes.position.needsUpdate = true;
        this.helixTrail.geometry.attributes.aAlpha.needsUpdate = true;
      }

      // Radiant Filigree Stardust Star Topper (strictly hidden before ignition & smoothly opacity-faded — ZERO square particle clump!)
      const topperScale = smoothstep(19.8, 20.7, t);
      this.starTopperGroup.visible = topperScale > 0.015;
      if (this.starTopperGroup.visible) {
        this.starTopperGroup.scale.setScalar(0.45 + topperScale * 0.55);
        const camYaw = Math.atan2(this.camera.position.x, this.camera.position.z);
        this.starMesh.rotation.y = camYaw + Math.sin(this.ambientTime * 0.85) * 0.18;
        this.starParticleUniforms.uTime.value = this.ambientTime;
        this.starParticleUniforms.uOpacity.value = topperScale * topperScale;
        const wireMat = this.starMesh.userData.wireMat as THREE.LineBasicMaterial | undefined;
        if (wireMat) wireMat.opacity = 0.72 * topperScale;

        this.flareUniforms.uTime.value = this.ambientTime;
        const flashBoost = Math.exp(-Math.pow((t - 20.5) * 2.2, 2)) * 0.72;
        this.flareUniforms.uPower.value = topperScale * 0.62 + flashBoost;
      } else {
        this.starParticleUniforms.uOpacity.value = 0;
        this.flareUniforms.uPower.value = 0;
      }

      const worldAwaken = smoothstep(16.8, 21.4, t);
      this.forestUniforms.uTime.value = this.ambientTime;
      this.forestUniforms.uAwaken.value = worldAwaken;
      this.auroraUniforms.uTime.value = this.ambientTime;
      this.auroraUniforms.uIntensity.value = smoothstep(19.2, 22.0, t);
      this.moonUniforms.uTime.value = this.ambientTime;
      this.moonUniforms.uOpacity.value = 0.45 + worldAwaken * 0.55;

      const flakeVis = smoothstep(13.0, 14.5, t) * (1.0 - smoothstep(29.0, 32.0, t) * 0.52);
      this.crystalSnowflakes.update(this.ambientTime, flakeVis);

      const ribbonVis = smoothstep(20.0, 22.4, t) * (1.0 - smoothstep(28.0, 31.5, t) * 0.45);
      this.silkRibbons.update(dt, this.ambientTime, ribbonVis);

      const ringGlow = smoothstep(20.2, 22.4, t) * (1.0 - smoothstep(28.0, 31.5, t) * 0.55);
      this.ringsUniforms.uTime.value = this.ambientTime;
      this.ringsUniforms.uOpacity.value = ringGlow;
      this.ringsGroup.rotation.y += dt * 0.25;

      this.fireflyOrbs.update(this.ambientTime, smoothstep(20.4, 23.2, t));

      this.snowUniforms.uTime.value = this.ambientTime;
      this.snowUniforms.uSwirl.value = 0.38 + smoothstep(21.5, 24.5, t) * (1.0 - smoothstep(29.0, 32.0, t)) * 0.85;

      this.shockwaveEnergy = Math.max(0, this.shockwaveEnergy - dt * 0.52);
      this.floorUniforms.uTime.value = this.ambientTime;
      this.floorUniforms.uShock.value = this.shockwaveEnergy;
      this.floorUniforms.uGlow.value = smoothstep(13.5, 20.6, t);

      // Analytical Deterministic Multi-Trail Weeping-Willow Pyrotechnics (22.0s -> 32.5s)
      this.fireOnce('meteor1', 22.2, () => this.spawnMeteor(true));
      this.willowFireworks.update(t);
    }

    // Update meteors
    for (const m of this.meteors) {
      if (!m.active) continue;
      m.age += dt;
      if (m.age >= m.life) {
        m.active = false;
        m.line.visible = false;
        m.head.visible = false;
        continue;
      }
      const p = m.age / m.life;
      const head = m.start.clone().addScaledVector(m.vel, m.age);
      const dir = m.vel.clone().normalize();
      const tail = head.clone().addScaledVector(dir, -m.length * Math.sin(p * Math.PI));
      const attr = m.line.geometry.attributes.position as THREE.BufferAttribute;
      attr.setXYZ(0, head.x, head.y, head.z);
      attr.setXYZ(1, tail.x, tail.y, tail.z);
      attr.needsUpdate = true;
      m.head.position.copy(head);
      const fade = Math.sin(p * Math.PI);
      (m.line.material as THREE.LineBasicMaterial).opacity = fade * 0.90;
      (m.head.userData.opacityUniform as THREE.IUniform).value = fade;
    }

    // 5. Render 3D World + Bloom + 35mm Cinema Film Grading, then Crisp Orthographic Letterbox & Titles
    this.gradePass.uniforms.uTime.value = this.ambientTime;
    this.renderer.clear();
    this.composer.render();
    this.renderer.clearDepth();
    this.renderer.render(this.hudScene, this.hudCamera);

    this.uiNotifyTimer += dt;
    if (this.uiNotifyTimer >= 0.12) {
      this.uiNotifyTimer = 0;
      this.notifyUI();
    }
  };

  private setRenderResolution(w: number, h: number, pr: number): void {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.nebulaScene.setPixelRatio(pr);
    this.cloudSeaScene.setPixelRatio(pr);
    this.willowFireworks.setPixelRatio(pr);
    this.reindeerRig.setPixelRatio(pr);
    this.treeUniforms.uPixelRatio.value = pr;
    this.treeReflectionUniforms.uPixelRatio.value = pr;
    this.treeGlintsUniforms.uPixelRatio.value = pr;
    this.starParticleUniforms.uPixelRatio.value = pr;
    this.forestUniforms.uPixelRatio.value = pr;
    this.ringsUniforms.uPixelRatio.value = pr;
    this.fireflyOrbs.uniforms.uPixelRatio.value = pr;
    this.giftsUniforms.uPixelRatio.value = pr;
    this.snowUniforms.uPixelRatio.value = pr;
  }

  private handleVisibilityChange = (): void => {
    if (this.exporter.isExporting()) return;
    if (document.hidden) {
      if (this.playing && !this.ended) {
        this.pausedByVisibility = true;
        this.pause();
      }
    } else if (this.pausedByVisibility) {
      this.pausedByVisibility = false;
      this.play();
    }
  };

  private handleResize = (): void => {
    if (this.isExportSizeLocked) return;
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    const pr = Math.min(window.devicePixelRatio, 2);
    this.setRenderResolution(w, h, pr);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.score.disable();
    this.exporter.stop();
    this.renderer.dispose();
  }
}
