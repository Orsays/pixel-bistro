// Pipeline pixel : scène -> RT basse résolution -> post (palette + Bayer + outline + grain statique + vignette) -> canvas basse résolution.
// Le canvas est agrandi par CSS en nearest (image-rendering: pixelated).
import * as THREE from "three";
import { PALETTE_RGB } from "./palette";

THREE.ColorManagement.enabled = false;

const VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 uRes; uniform float uNear; uniform float uFar;
uniform vec3 uPal[32]; uniform int uPalN;
uniform float uDither; uniform float uOutline; uniform float uGrain; uniform float uVig; uniform float uTime;
uniform vec3 uLine;
const float BAYER[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
float lin(float d){ float z = d*2.0-1.0; return 2.0*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main(){
  vec2 px = 1.0 / uRes;
  vec3 c = texture2D(tColor, vUv).rgb;
  vec2 frag = floor(vUv * uRes);
  // Outline 1 px sur le pixel le plus lointain d'une discontinuité de profondeur.
  // 1/profondeur est affine à l'écran sur un plan : son laplacien est ~0 sur une surface plane, même rasante,
  // et ne devient grand qu'aux vraies arêtes (pas de contours parasites sur sols/murs vus de biais).
  float d0 = lin(texture2D(tDepth, vUv).r);
  float dl = lin(texture2D(tDepth, vUv - vec2(px.x,0.)).r), dr = lin(texture2D(tDepth, vUv + vec2(px.x,0.)).r);
  float dd = lin(texture2D(tDepth, vUv - vec2(0.,px.y)).r), du = lin(texture2D(tDepth, vUv + vec2(0.,px.y)).r);
  float i0 = 1.0 / d0;
  float lap = max(abs(1.0/dl + 1.0/dr - 2.0*i0), abs(1.0/dd + 1.0/du - 2.0*i0)) / i0;
  float near = min(min(dl, dr), min(dd, du));
  float edge = step(d0 * 0.05 + 0.04, d0 - near) * step(0.08, lap);
  // Vignette (réglable, avant quantification)
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * uVig;
  // Grain STATIQUE (lié au pixel écran, jamais au temps) : aucun scintillement
  float g = hash(frag) - 0.5;
  c += g * uGrain * 0.08;
  // Dithering Bayer 4x4
  int ix = int(mod(frag.x, 4.0)); int iy = int(mod(frag.y, 4.0));
  float b = (BAYER[ix + iy * 4] + 0.5) / 16.0 - 0.5;
  c += b * uDither * 0.13;
  // Contour : assombrit la couleur locale proportionnellement à l'intensité (pas une couleur fixe quasi noire)
  if (edge > 0.0) c = mix(c, c * uLine, uOutline);
  // Quantification : couleur de palette la plus proche
  float best = 1e9; vec3 pick = uPal[0];
  for (int i = 0; i < 32; i++) {
    if (i >= uPalN) break;
    vec3 dv = c - uPal[i];
    float dist = dot(dv * vec3(0.9, 1.2, 0.8), dv);
    if (dist < best) { best = dist; pick = uPal[i]; }
  }
  gl_FragColor = vec4(pick, 1.0);
}`;

export interface PixelOptions { height: number; dither: number; outline: number; grain: number; vignette: number }
/** Valeurs de rendu par défaut (douces) — reprises par les réglages joueur. */
export const PIXEL_DEFAULTS = { dither: 0.15, grain: 0, vignette: 0.1, outline: 0.6 } as const;

export class PixelPipeline {
  renderer: THREE.WebGLRenderer;
  rt!: THREE.WebGLRenderTarget;
  width = 480;
  height = 270;
  private postScene = new THREE.Scene();
  private postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  opts: PixelOptions = { height: 270, ...PIXEL_DEFAULTS };

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x27304a, 1);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(480, 270) },
        uNear: { value: 0.05 }, uFar: { value: 80 },
        uPal: { value: PALETTE_RGB.map((c) => new THREE.Vector3(...c)) }, uPalN: { value: PALETTE_RGB.length },
        uDither: { value: PIXEL_DEFAULTS.dither }, uOutline: { value: PIXEL_DEFAULTS.outline }, uGrain: { value: PIXEL_DEFAULTS.grain }, uVig: { value: PIXEL_DEFAULTS.vignette }, uTime: { value: 0 },
        // Multiplicateur chaud appliqué à la couleur locale sur les arêtes (trait brun doux, pas aubergine quasi noir)
        uLine: { value: new THREE.Vector3(0.62, 0.5, 0.52) },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.postScene.add(quad);
    // Les uniform arrays de vec3 doivent avoir exactement 32 entrées
    while ((this.mat.uniforms.uPal.value as THREE.Vector3[]).length < 32) (this.mat.uniforms.uPal.value as THREE.Vector3[]).push(new THREE.Vector3());
    this.resize();
  }

  setOptions(o: Partial<PixelOptions>) {
    Object.assign(this.opts, o);
    const u = this.mat.uniforms;
    u.uDither.value = this.opts.dither; u.uOutline.value = this.opts.outline;
    u.uGrain.value = this.opts.grain; u.uVig.value = this.opts.vignette;
    if (o.height !== undefined) this.resize();
  }

  /** Recalcule la taille interne selon le ratio de la fenêtre. */
  resize() {
    const cw = this.canvas.clientWidth || window.innerWidth;
    const ch = this.canvas.clientHeight || window.innerHeight;
    const aspect = Math.max(1, cw) / Math.max(1, ch);
    this.height = this.opts.height;
    this.width = Math.max(64, Math.round(this.height * Math.min(2.4, Math.max(1.2, aspect))));
    this.renderer.setSize(this.width, this.height, false);
    this.rt?.dispose();
    const depth = new THREE.DepthTexture(this.width, this.height);
    this.rt = new THREE.WebGLRenderTarget(this.width, this.height, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: depth, samples: 0,
    });
    this.mat.uniforms.tColor.value = this.rt.texture;
    this.mat.uniforms.tDepth.value = depth;
    this.mat.uniforms.uRes.value.set(this.width, this.height);
  }

  get aspect() { return this.width / this.height; }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number) {
    this.mat.uniforms.uNear.value = camera.near;
    this.mat.uniforms.uFar.value = camera.far;
    this.mat.uniforms.uTime.value = time;
    this.renderer.setRenderTarget(this.rt);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }

  dispose() { this.rt.dispose(); this.mat.dispose(); this.renderer.dispose(); }
}
