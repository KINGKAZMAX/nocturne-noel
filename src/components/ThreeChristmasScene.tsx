import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  MemoryPhoto,
  THEME_PRESETS,
  ThemeId,
  TreeMorphMode,
  WishOrnament,
} from '../types';

export interface ThreeSceneProps {
  themeId: ThemeId;
  morphMode: TreeMorphMode;
  midnightGlow: boolean;
  snowGlobe: boolean;
  particleDensity: number; // 0.45..1.25
  ornaments: WishOrnament[];
  photos: MemoryPhoto[];
  fireworkTrigger: number;
  shakeTrigger: number;
  onSelectOrnament: (o: WishOrnament) => void;
  onSelectPhoto: (p: MemoryPhoto) => void;
  onHoldScatterChange?: (holding: boolean) => void;
  canvasRefOut?: React.MutableRefObject<HTMLCanvasElement | null>;
}

const MAX_PARTICLES = 9600;
const SNOW_COUNT = 1300;
const FIREWORK_BURST_COUNT = 240;

/** Generates a soft radial glow sprite texture on an offscreen canvas */
function createGlowSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.24, 'rgba(255,248,232,0.9)');
  grad.addColorStop(0.55, 'rgba(255,220,170,0.28)');
  grad.addColorStop(1, 'rgba(255,200,140,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Generates a Polaroid-framed CanvasTexture for floating 3D memory frames */
function createPolaroidTexture(photo: MemoryPhoto): THREE.CanvasTexture {
  const w = 320;
  const h = 380;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const drawFrame = (img?: HTMLImageElement) => {
    // Warm cream polaroid backing
    ctx.fillStyle = '#faf5ea';
    ctx.fillRect(0, 0, w, h);

    // Subtle paper edge shade
    ctx.strokeStyle = 'rgba(218, 186, 128, 0.72)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    // Inner photo area
    const px = 22;
    const py = 24;
    const pw = w - 44;
    const ph = 266;
    ctx.fillStyle = '#1b2638';
    ctx.fillRect(px, py, pw, ph);

    if (img) {
      const ia = img.width / img.height;
      const ba = pw / ph;
      let sw = img.width;
      let sh = img.height;
      let sx = 0;
      let sy = 0;
      if (ia > ba) {
        sw = img.height * ba;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / ba;
        sy = (img.height - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, px, py, pw, ph);
    }

    // Soft caption underneath
    ctx.fillStyle = '#5c4330';
    ctx.font = 'italic 20px "Cormorant Garamond", "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText(photo.titleZh.slice(0, 14), w / 2, 330);
    ctx.fillStyle = '#997d60';
    ctx.font = '13px Inter, sans-serif';
    ctx.fillText(photo.date, w / 2, 356);
    tex.needsUpdate = true;
  };

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  drawFrame();

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => drawFrame(img);
  img.src = photo.src;
  return tex;
}

/** Procedural Aurora Borealis sky shader */
const AURORA_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURORA_FRAG = `
  uniform float uTime;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyBottom;
  uniform vec3 uAuroraA;
  uniform vec3 uAuroraB;
  uniform vec3 uAuroraC;
  uniform float uIntensity;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 uv = vUv;
    vec3 col = mix(uSkyBottom, uSkyTop, smoothstep(0.18, 0.92, uv.y));

    // Billowing aurora curtains placed precisely in camera upper sky (uv.y 0.50–0.65)!
    float curtainMask = smoothstep(0.46, 0.52, uv.y) * smoothstep(0.76, 0.56, uv.y);
    float w1 = sin(uv.x * 16.0 + uTime * 0.24 + noise(vec2(uv.x * 7.0, uTime * 0.14)) * 2.2);
    float w2 = cos(uv.x * 22.0 - uTime * 0.19 + noise(vec2(uv.x * 9.0 + 3.0, uTime * 0.11)) * 2.0);
    float ribbon1 = exp(-abs(uv.y - (0.552 + w1 * 0.028)) * 24.0);
    float ribbon2 = exp(-abs(uv.y - (0.596 + w2 * 0.024)) * 26.0);
    float ray = 0.45 + 0.55 * sin(uv.x * 90.0 + uTime * 0.58 + noise(vec2(uv.x * 24.0, 1.0)) * 3.0);

    vec3 a1 = mix(uAuroraA, uAuroraB, 0.5 + 0.5 * sin(uv.x * 12.0 + uTime * 0.1));
    vec3 a2 = mix(uAuroraB, uAuroraC, 0.5 + 0.5 * cos(uv.x * 10.0 - uTime * 0.08));

    col += a1 * ribbon1 * ray * curtainMask * 0.92 * uIntensity;
    col += a2 * ribbon2 * (0.55 + 0.45 * ray) * curtainMask * 0.68 * uIntensity;

    // Gentle distant horizon haze
    float haze = exp(-abs(uv.y - 0.48) * 14.0);
    col += mix(uAuroraA, uAuroraB, 0.5) * haze * 0.16 * uIntensity;

    gl_FragColor = vec4(col, 1.0);
  }
`;

/** GPU Morphing Tree/Nebula/Heart Particle Shader */
const TREE_VERT = `
  attribute vec3 aScatter;
  attribute vec3 aHeart;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aHeightNorm;
  uniform float uTime;
  uniform float uScatter;
  uniform float uHeart;
  uniform float uIntro;
  uniform float uPixelRatio;
  uniform float uGlowBoost;
  uniform float uDensity;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float baseReveal = smoothstep(aHeightNorm * 0.86, aHeightNorm * 0.86 + 0.14, uIntro);
    float swirl = (1.0 - baseReveal) * 3.2;

    vec3 treePos = position;
    float cs = cos(swirl);
    float sn = sin(swirl);
    treePos.xz = mat2(cs, -sn, sn, cs) * treePos.xz;
    treePos.y -= (1.0 - baseReveal) * 0.5;

    // Gentle living shimmer breathe
    treePos.x += sin(uTime * 1.1 + aPhase) * 0.025 * uScatter + sin(uTime * 0.9 + aPhase) * 0.01;
    treePos.y += cos(uTime * 1.3 + aPhase * 1.3) * 0.015;

    vec3 scatterPos = aScatter;
    scatterPos.y += sin(uTime * 0.7 + aPhase) * 0.32;
    scatterPos.x += cos(uTime * 0.55 + aPhase * 1.1) * 0.24;

    vec3 heartPos = aHeart;
    float beat = 1.0 + sin(uTime * 2.1) * 0.032;
    heartPos *= beat;

    vec3 finalPos = mix(treePos, scatterPos, uScatter);
    finalPos = mix(finalPos, heartPos, uHeart);

    vec4 mvPos = modelViewMatrix * vec4(finalPos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float twinkle = 0.68 + 0.32 * sin(uTime * 2.8 + aPhase * 4.0);
    float visibleMask = step(fract(aPhase * 17.31), uDensity);
    float pSize = aSize * (1.0 + 0.35 * uScatter) * twinkle * uPixelRatio * (210.0 / -mvPos.z);
    gl_PointSize = clamp(pSize * baseReveal * visibleMask, 0.0, 28.0);

    vColor = aColor * (0.9 + 0.45 * twinkle * uGlowBoost);
    vAlpha = baseReveal * visibleMask * (0.58 + 0.42 * twinkle);
  }
`;

const TREE_FRAG = `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float core = exp(-d * d * 18.0);
    float halo = pow(max(0.0, 1.0 - d * 2.0), 2.4);
    float alpha = (core * 0.9 + halo * 0.52) * vAlpha;
    gl_FragColor = vec4(vColor * (1.0 + core * 0.65), alpha);
  }
`;

/** Creates a warm rich walnut wood-grain CanvasTexture for the Snow Globe pedestal */
function createWalnutWoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#4f2c1b');
  grad.addColorStop(0.28, '#6e3f27');
  grad.addColorStop(0.55, '#472617');
  grad.addColorStop(0.82, '#693c25');
  grad.addColorStop(1, '#4f2c1b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 42; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(30, 14, 8, 0.28)' : 'rgba(196, 134, 82, 0.14)';
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    const y0 = (i / 42) * 128;
    ctx.moveTo(0, y0);
    for (let x = 0; x <= 512; x += 32) {
      ctx.lineTo(x, y0 + Math.sin(x * 0.025 + i) * 3.5);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Creates a true transparent-alpha crescent moon texture (zero black eclipse cutout!) */
function createCrescentMoonTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Soft outer glow halo
  const halo = ctx.createRadialGradient(128, 128, 30, 128, 128, 120);
  halo.addColorStop(0, 'rgba(255, 244, 206, 0.36)');
  halo.addColorStop(0.55, 'rgba(255, 232, 178, 0.12)');
  halo.addColorStop(1, 'rgba(255, 226, 165, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 256, 256);

  // True destination-out crescent cutout on an offscreen layer
  const m = document.createElement('canvas');
  m.width = 256;
  m.height = 256;
  const mctx = m.getContext('2d')!;
  const moonGrad = mctx.createRadialGradient(112, 114, 6, 128, 128, 56);
  moonGrad.addColorStop(0, '#fffbef');
  moonGrad.addColorStop(1, '#f4d996');
  mctx.fillStyle = moonGrad;
  mctx.beginPath();
  mctx.arc(128, 128, 54, 0, Math.PI * 2);
  mctx.fill();

  mctx.globalCompositeOperation = 'destination-out';
  mctx.beginPath();
  mctx.arc(152, 112, 46, 0, Math.PI * 2);
  mctx.fill();

  ctx.drawImage(m, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Creates a delicate 4-ray star cross flare sprite */
function createStarFlareTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const glow = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  glow.addColorStop(0, 'rgba(255,255,255,0.95)');
  glow.addColorStop(0.22, 'rgba(255,244,205,0.52)');
  glow.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);

  // Horizontal & vertical crisp cross rays
  ctx.save();
  ctx.translate(64, 64);
  for (let i = 0; i < 2; i++) {
    const ray = ctx.createLinearGradient(-62, 0, 62, 0);
    ray.addColorStop(0, 'rgba(255,255,255,0)');
    ray.addColorStop(0.5, 'rgba(255,252,235,0.9)');
    ray.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = ray;
    ctx.fillRect(-62, -1.6, 124, 3.2);
    ctx.rotate(Math.PI / 2);
  }
  ctx.restore();
  return new THREE.CanvasTexture(c);
}

/** Builds a sculpted 3D bevelled 5-point Bethlehem star mesh */
function createFivePointStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const outer = 0.48;
  const inner = 0.2;
  for (let i = 0; i < 10; i++) {
    const ang = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(ang) * r;
    const y = -Math.sin(ang) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/** Creates a soft radial contact shadow disc for gifts */
function createShadowDiscTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.48)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Refractive Glass Dome Shader with crisp Fresnel edge & sleek studio arc highlight */
const GLASS_VERT = `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const GLASS_FRAG = `
  uniform float uOpacity;
  uniform vec3 uRimColor;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 viewDir = normalize(vViewPos);
    float ndv = abs(dot(n, viewDir));
    float fresnel = pow(1.0 - ndv, 3.2);
    // Sleek crisp crescent glass rim reflection on upper left & subtle warm bounce right
    float arc1 = smoothstep(0.955, 0.992, dot(n, normalize(vec3(-0.58, 0.56, 0.59)))) * smoothstep(0.18, 0.45, fresnel);
    float arc2 = smoothstep(0.972, 0.996, dot(n, normalize(vec3(0.64, 0.4, 0.65)))) * 0.65;
    vec3 col = uRimColor * fresnel * 1.1 + vec3(1.0, 0.98, 0.95) * (arc1 * 1.05 + arc2 * 0.72);
    float alpha = (0.03 + fresnel * 0.58 + arc1 * 0.6 + arc2 * 0.35) * uOpacity;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const ThreeChristmasScene: React.FC<ThreeSceneProps> = ({
  themeId,
  morphMode,
  midnightGlow,
  snowGlobe,
  particleDensity,
  ornaments,
  photos,
  fireworkTrigger,
  shakeTrigger,
  onSelectOrnament,
  onSelectPhoto,
  onHoldScatterChange,
  canvasRefOut,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Refs synced with React props so animation loop never restarts
  const propsRef = useRef({
    themeId,
    morphMode,
    midnightGlow,
    snowGlobe,
    particleDensity,
    onSelectOrnament,
    onSelectPhoto,
    onHoldScatterChange,
  });
  propsRef.current = {
    themeId,
    morphMode,
    midnightGlow,
    snowGlobe,
    particleDensity,
    onSelectOrnament,
    onSelectPhoto,
    onHoldScatterChange,
  };

  const ornamentGroupRef = useRef<THREE.Group | null>(null);
  const photoGroupRef = useRef<THREE.Group | null>(null);
  const fireworkRef = useRef<{
    triggerFn?: () => void;
    shakeFn?: () => void;
    rebuildColorsFn?: (id: ThemeId) => void;
  }>({});

  // Trigger fireworks when prop increments
  useEffect(() => {
    if (fireworkTrigger > 0) {
      fireworkRef.current.triggerFn?.();
    }
  }, [fireworkTrigger]);

  // Trigger snow globe shake vortex when prop increments
  useEffect(() => {
    if (shakeTrigger > 0) {
      fireworkRef.current.shakeFn?.();
    }
  }, [shakeTrigger]);

  // Rebuild dynamic palette colors when theme changes
  useEffect(() => {
    fireworkRef.current.rebuildColorsFn?.(themeId);
  }, [themeId]);

  // Main Three.js engine setup
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true, // Needed for PNG poster snapshot export!
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    if (canvasRefOut) canvasRefOut.current = renderer.domElement;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060b16, 0.014);

    const aspect0 = container.clientWidth / Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(44, aspect0, 0.1, 180);
    const defaultDist = aspect0 < 0.85 ? 25.5 : 17.6;
    camera.position.set(0, 2.2, defaultDist);

    const glowTex = createGlowSpriteTexture();
    const moonTex = createCrescentMoonTexture();
    const starFlareTex = createStarFlareTexture();
    const shadowDiscTex = createShadowDiscTexture();
    const walnutTex = createWalnutWoodTexture();

    // --- 1. AURORA SKY DOME ---
    const theme0 = THEME_PRESETS[propsRef.current.themeId];
    const auroraMat = new THREE.ShaderMaterial({
      vertexShader: AURORA_VERT,
      fragmentShader: AURORA_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSkyTop: { value: new THREE.Color(theme0.skyTop) },
        uSkyBottom: { value: new THREE.Color(theme0.skyBottom) },
        uAuroraA: { value: new THREE.Color(theme0.auroraA) },
        uAuroraB: { value: new THREE.Color(theme0.auroraB) },
        uAuroraC: { value: new THREE.Color(theme0.auroraC) },
        uIntensity: { value: 1.0 },
      },
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(72, 48, 32), auroraMat);
    scene.add(skyDome);

    // Distant starry sky field
    const bgStarCount = 650;
    const bgStarPos = new Float32Array(bgStarCount * 3);
    for (let i = 0; i < bgStarCount; i++) {
      const r = 46 + Math.random() * 18;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.15 + Math.random() * 0.85);
      bgStarPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      bgStarPos[i * 3 + 1] = r * Math.cos(phi) + 4;
      bgStarPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const bgStarGeo = new THREE.BufferGeometry();
    bgStarGeo.setAttribute('position', new THREE.BufferAttribute(bgStarPos, 3));
    const bgStars = new THREE.Points(
      bgStarGeo,
      new THREE.PointsMaterial({
        color: 0xfff6e0,
        size: 0.42,
        map: glowTex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    scene.add(bgStars);

    // True Alpha-Masked Crescent Moon (no black disc!)
    const moonSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: moonTex,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
      })
    );
    moonSprite.scale.set(5.4, 5.4, 1);
    moonSprite.position.set(14.0, 10.6, -32);
    scene.add(moonSprite);

    // Soft Layered Rolling Alpine Horizon Silhouette (no sharp black triangles!)
    const mtnGroup = new THREE.Group();
    const buildRidgeLayer = (radius: number, baseH: number, amp: number, color: number, opacity: number, freq: number) => {
      const segs = 96;
      const geo = new THREE.CylinderGeometry(radius, radius, 1, segs, 1, true);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y > 0) {
          const ang = Math.atan2(pos.getZ(i), pos.getX(i));
          const h = baseH + Math.sin(ang * freq) * amp + Math.cos(ang * (freq + 3.0) + 1.1) * (amp * 0.48);
          pos.setY(i, h);
        } else {
          pos.setY(i, -6.5);
        }
      }
      geo.computeVertexNormals();
      return new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color,
          side: THREE.BackSide,
          transparent: true,
          opacity,
          depthWrite: false,
        })
      );
    };
    mtnGroup.add(buildRidgeLayer(42, 0.2, 2.2, 0x13263d, 0.52, 5.0));
    mtnGroup.add(buildRidgeLayer(35, -1.6, 1.3, 0x0c1b2c, 0.72, 7.0));
    scene.add(mtnGroup);

    // --- LIGHTING ---
    const ambient = new THREE.AmbientLight(0xd8e4ff, 0.65);
    scene.add(ambient);
    const warmPoint = new THREE.PointLight(0xffd288, 28, 28, 1.5);
    warmPoint.position.set(0, 4.4, 2.2);
    scene.add(warmPoint);
    const coolRim = new THREE.DirectionalLight(0x88ccff, 0.95);
    coolRim.position.set(-8, 10, -8);
    scene.add(coolRim);

    // --- WORLD ROOT (rotates via drag inertia) ---
    const world = new THREE.Group();
    world.position.y = -0.5;
    scene.add(world);

    // --- 2. FLOOR STARDUST RIPPLE & SOFT SNOW DISC ---
    const floorGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: theme0.particleSecondary,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    floorGlow.scale.set(16, 16, 1);
    floorGlow.position.set(0, -3.55, 0);
    // Flat disc glow instead of camera-facing sprite for floor
    const floorDisc = new THREE.Mesh(
      new THREE.CircleGeometry(7.2, 64),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: theme0.particleSecondary,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = -3.48;
    world.add(floorDisc);
    void floorGlow;

    // Swirling stardust floor ripples
    const rippleCount = 1200;
    const ripplePos = new Float32Array(rippleCount * 3);
    for (let i = 0; i < rippleCount; i++) {
      const r = 1.6 + Math.pow(Math.random(), 0.72) * 8.6;
      const a = Math.random() * Math.PI * 2;
      ripplePos[i * 3] = Math.cos(a) * r;
      ripplePos[i * 3 + 1] = -3.45 + Math.sin(r * 2.5) * 0.04;
      ripplePos[i * 3 + 2] = Math.sin(a) * r;
    }
    const rippleGeo = new THREE.BufferGeometry();
    rippleGeo.setAttribute('position', new THREE.BufferAttribute(ripplePos, 3));
    const rippleMat = new THREE.PointsMaterial({
      size: 0.14,
      color: new THREE.Color(theme0.garlandColor),
      map: glowTex,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ripplePoints = new THREE.Points(rippleGeo, rippleMat);
    world.add(ripplePoints);

    // --- 3. 9,600 GPU MORPHING CHRISTMAS TREE PARTICLES ---
    const treePosArr = new Float32Array(MAX_PARTICLES * 3);
    const scatterArr = new Float32Array(MAX_PARTICLES * 3);
    const heartArr = new Float32Array(MAX_PARTICLES * 3);
    const colorArr = new Float32Array(MAX_PARTICLES * 3);
    const sizeArr = new Float32Array(MAX_PARTICLES);
    const phaseArr = new Float32Array(MAX_PARTICLES);
    const heightNormArr = new Float32Array(MAX_PARTICLES);
    const roleArr = new Uint8Array(MAX_PARTICLES); // 0=foliage, 1=garland, 2=core sparkle

    const treeH = 7.8;
    const treeBaseY = -3.35;
    const baseRadius = 3.25;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const rPick = Math.random();
      let hNorm: number;
      let x = 0;
      let y = 0;
      let z = 0;
      let role = 0;

      if (rPick < 0.2) {
        // Double-helix glowing light garland ribbons!
        role = 1;
        hNorm = Math.random();
        const turns = 5.5;
        const arm = i % 2 === 0 ? 0 : Math.PI;
        const ang = hNorm * Math.PI * 2 * turns + arm + (Math.random() - 0.5) * 0.16;
        const coneR = baseRadius * (1 - hNorm * 0.94) + 0.14;
        x = Math.cos(ang) * coneR;
        z = Math.sin(ang) * coneR;
        y = treeBaseY + hNorm * treeH + (Math.random() - 0.5) * 0.08;
        sizeArr[i] = 0.2 + Math.random() * 0.24;
      } else if (rPick < 0.34) {
        // Sparkling core starlight column
        role = 2;
        hNorm = Math.random();
        const maxR = baseRadius * (1 - hNorm * 0.96) * 0.58;
        const rad = Math.random() * maxR;
        const ang = Math.random() * Math.PI * 2;
        x = Math.cos(ang) * rad;
        z = Math.sin(ang) * rad;
        y = treeBaseY + hNorm * treeH;
        sizeArr[i] = 0.15 + Math.random() * 0.2;
      } else {
        // Realistic tiered spruce branches silhouette!
        role = 0;
        hNorm = Math.pow(Math.random(), 0.92);
        const tierWave = 1.0 + 0.22 * Math.pow(Math.sin(hNorm * Math.PI * 7.5), 2);
        const branchLobes = 1.0 + 0.12 * Math.cos(Math.random() * Math.PI * 2 * 5);
        const coneR = baseRadius * (1 - hNorm * 0.95) * tierWave * branchLobes;
        const radialFill = 0.45 + 0.55 * Math.pow(Math.random(), 0.45);
        const ang = Math.random() * Math.PI * 2;
        x = Math.cos(ang) * coneR * radialFill;
        z = Math.sin(ang) * coneR * radialFill;
        // Slight graceful branch droop toward outer tips
        y = treeBaseY + hNorm * treeH - radialFill * 0.24 * (1 - hNorm);
        sizeArr[i] = 0.11 + Math.random() * 0.16;
      }

      treePosArr[i * 3] = x;
      treePosArr[i * 3 + 1] = y;
      treePosArr[i * 3 + 2] = z;
      heightNormArr[i] = hNorm;
      roleArr[i] = role;
      phaseArr[i] = Math.random() * Math.PI * 2;

      // Scatter nebula position (large swirling sphere galaxy)
      const sRad = 3.2 + Math.pow(Math.random(), 0.65) * 9.8;
      const sTheta = Math.random() * Math.PI * 2;
      const sPhi = Math.acos(2 * Math.random() - 1);
      scatterArr[i * 3] = sRad * Math.sin(sPhi) * Math.cos(sTheta);
      scatterArr[i * 3 + 1] = sRad * Math.cos(sPhi) * 0.72 + 1.0;
      scatterArr[i * 3 + 2] = sRad * Math.sin(sPhi) * Math.sin(sTheta);

      // Volumetric 3D parametric heart shape!
      const tH = Math.random() * Math.PI * 2;
      const fillH = 0.55 + Math.pow(Math.random(), 0.45) * 0.45;
      const hx = 16 * Math.pow(Math.sin(tH), 3);
      const hy = 13 * Math.cos(tH) - 5 * Math.cos(2 * tH) - 2 * Math.cos(3 * tH) - Math.cos(4 * tH);
      const hz = (Math.random() - 0.5) * 6.5 * (1.0 - Math.abs(Math.cos(tH)) * 0.3);
      heartArr[i * 3] = hx * 0.21 * fillH;
      heartArr[i * 3 + 1] = hy * 0.21 * fillH + 0.9;
      heartArr[i * 3 + 2] = hz * 0.32 * fillH;
    }

    const paintParticleColors = (id: ThemeId) => {
      const th = THEME_PRESETS[id];
      const c1 = new THREE.Color(th.particlePrimary);
      const c2 = new THREE.Color(th.particleSecondary);
      const c3 = new THREE.Color(th.particleCore);
      const cMix = new THREE.Color();
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const role = roleArr[i];
        if (role === 1) {
          cMix.copy(c2).lerp(c3, 0.35 + (i % 7) * 0.08);
        } else if (role === 2) {
          cMix.copy(c3).lerp(c2, 0.45);
        } else {
          const tipMix = (i % 13) / 13;
          cMix.copy(c1).lerp(c2, tipMix > 0.78 ? 0.65 : tipMix * 0.22);
        }
        colorArr[i * 3] = cMix.r;
        colorArr[i * 3 + 1] = cMix.g;
        colorArr[i * 3 + 2] = cMix.b;
      }
      if (treeGeo.attributes.aColor) {
        treeGeo.attributes.aColor.needsUpdate = true;
      }
    };

    const treeGeo = new THREE.BufferGeometry();
    treeGeo.setAttribute('position', new THREE.BufferAttribute(treePosArr, 3));
    treeGeo.setAttribute('aScatter', new THREE.BufferAttribute(scatterArr, 3));
    treeGeo.setAttribute('aHeart', new THREE.BufferAttribute(heartArr, 3));
    paintParticleColors(propsRef.current.themeId);
    treeGeo.setAttribute('aColor', new THREE.BufferAttribute(colorArr, 3));
    treeGeo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
    treeGeo.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));
    treeGeo.setAttribute('aHeightNorm', new THREE.BufferAttribute(heightNormArr, 1));

    const treeMat = new THREE.ShaderMaterial({
      vertexShader: TREE_VERT,
      fragmentShader: TREE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uScatter: { value: 0 },
        uHeart: { value: 0 },
        uIntro: { value: 0 },
        uPixelRatio: { value: dpr },
        uGlowBoost: { value: 1.1 },
        uDensity: { value: propsRef.current.particleDensity },
      },
    });
    const treePoints = new THREE.Points(treeGeo, treeMat);
    world.add(treePoints);

    // --- 4. SCULPTED 3D BETHLEHEM STAR TOPPER ---
    const starGroup = new THREE.Group();
    starGroup.position.set(0, treeBaseY + treeH + 0.38, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(theme0.starColor),
      emissive: new THREE.Color(theme0.starColor),
      emissiveIntensity: 1.05,
      metalness: 0.72,
      roughness: 0.16,
    });
    const starMesh = new THREE.Mesh(createFivePointStarGeometry(), starMat);
    const starHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: starFlareTex,
        color: new THREE.Color(theme0.starColor),
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    starHalo.scale.set(2.8, 2.8, 1);
    starGroup.add(starHalo, starMesh);
    world.add(starGroup);

    // --- 5. DECORATIVE 3D BAUBLES ---
    const baubleGroup = new THREE.Group();
    const baubleMeshes: THREE.Mesh[] = [];
    const baubleGeo = new THREE.SphereGeometry(0.145, 20, 20);
    for (let i = 0; i < 64; i++) {
      const hNorm = 0.08 + Math.random() * 0.8;
      const tierWave = 1.0 + 0.16 * Math.pow(Math.sin(hNorm * Math.PI * 7.5), 2);
      const rad = baseRadius * (1 - hNorm * 0.93) * tierWave * 0.88;
      const ang = i * 2.39996 + (Math.random() - 0.5) * 0.2;
      const colHex = theme0.baubleColors[i % theme0.baubleColors.length];
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(colHex),
        metalness: i % 3 === 0 ? 0.85 : 0.35,
        roughness: i % 3 === 0 ? 0.18 : 0.26,
        emissive: new THREE.Color(colHex),
        emissiveIntensity: i % 4 === 0 ? 0.55 : 0.22,
      });
      const m = new THREE.Mesh(baubleGeo, mat);
      const sc = 0.72 + Math.random() * 0.65;
      m.scale.setScalar(sc);
      m.position.set(
        Math.cos(ang) * rad,
        treeBaseY + hNorm * treeH - 0.08,
        Math.sin(ang) * rad
      );
      m.userData = { basePos: m.position.clone() };
      baubleMeshes.push(m);
      baubleGroup.add(m);
    }
    world.add(baubleGroup);

    // --- 6. WRAPPED 3D GIFT BOX RING (snug inside snow globe + soft AO shadows!) ---
    const giftGroup = new THREE.Group();
    const giftMeshes: Array<{ box: THREE.Mesh; ribbonA: THREE.Mesh; ribbonB: THREE.Mesh }> = [];
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowDiscTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const giftCount = 14;
    for (let i = 0; i < giftCount; i++) {
      const ang = (i / giftCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const dist = 1.65 + (i % 3) * 0.62;
      const gw = 0.42 + Math.random() * 0.28;
      const gh = 0.34 + Math.random() * 0.28;
      const gd = 0.42 + Math.random() * 0.28;

      const wrapCol = theme0.giftColors[i % theme0.giftColors.length];
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(gw, gh, gd),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(wrapCol),
          roughness: 0.45,
          metalness: 0.15,
        })
      );
      const ribMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(theme0.ribbonColor),
        roughness: 0.28,
        metalness: 0.72,
      });
      const rA = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.03, gh + 0.025, 0.075), ribMat);
      const rB = new THREE.Mesh(new THREE.BoxGeometry(0.075, gh + 0.025, gd + 0.03), ribMat);
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(gw * 1.9, gd * 1.9), shadowMat);
      ao.rotation.x = -Math.PI / 2;
      ao.position.y = -gh / 2 + 0.015;
      const holder = new THREE.Group();
      holder.add(ao, box, rA, rB);
      holder.position.set(Math.cos(ang) * dist, -3.45 + gh / 2, Math.sin(ang) * dist);
      holder.rotation.y = Math.random() * Math.PI;
      giftGroup.add(holder);
      giftMeshes.push({ box, ribbonA: rA, ribbonB: rB });
    }
    world.add(giftGroup);

    // --- 7. INTERACTIVE WISH ORNAMENTS GROUP (synced dynamically via second effect) ---
    const wishGroup = new THREE.Group();
    ornamentGroupRef.current = wishGroup;
    world.add(wishGroup);

    // --- 8. FLOATING POLAROID PHOTO FRAMES GROUP (synced dynamically) ---
    const photoGroup = new THREE.Group();
    photoGroupRef.current = photoGroup;
    world.add(photoGroup);

    // --- 9. OPTIONAL SNOW GLOBE DOME + WALNUT PEDESTAL ---
    const globeGroup = new THREE.Group();
    const glassMat = new THREE.ShaderMaterial({
      vertexShader: GLASS_VERT,
      fragmentShader: GLASS_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: {
        uOpacity: { value: 0 },
        uRimColor: { value: new THREE.Color(0xdcf0ff) },
      },
    });
    const glassDome = new THREE.Mesh(new THREE.SphereGeometry(5.65, 48, 36), glassMat);
    glassDome.position.y = 0.65;

    // Snow bed inside dome
    const domeBaseMat = new THREE.MeshStandardMaterial({
      color: 0xeef5fc,
      roughness: 0.9,
      transparent: true,
      opacity: 0,
    });
    const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.9, 0.55, 48), domeBaseMat);
    domeBase.position.y = -3.72;

    // Sculpted walnut wood pedestal with warm grain texture
    const walnutMat = new THREE.MeshStandardMaterial({
      map: walnutTex,
      color: 0xa6704c,
      emissive: 0x261209,
      emissiveIntensity: 0.45,
      roughness: 0.42,
      metalness: 0.18,
      transparent: true,
      opacity: 0,
    });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 1.35, 48), walnutMat);
    pedestal.position.y = -4.65;

    // Brass trim ring
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xdca952,
      roughness: 0.25,
      metalness: 0.88,
      transparent: true,
      opacity: 0,
    });
    const brassRing = new THREE.Mesh(new THREE.TorusGeometry(4.92, 0.09, 16, 64), brassMat);
    brassRing.rotation.x = Math.PI / 2;
    brassRing.position.y = -4.02;

    globeGroup.add(glassDome, domeBase, pedestal, brassRing);
    globeGroup.visible = false;
    world.add(globeGroup);

    // --- 10. FALLING BOKEH SNOW ---
    const snowPos = new Float32Array(SNOW_COUNT * 3);
    const snowVel = new Float32Array(SNOW_COUNT);
    for (let i = 0; i < SNOW_COUNT; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 34;
      snowPos[i * 3 + 1] = Math.random() * 22 - 5;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 34;
      snowVel[i] = 0.7 + Math.random() * 1.4;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      size: 0.22,
      map: glowTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    scene.add(snowPoints);

    // --- 11. FIREWORK STARBURST SYSTEM ---
    const fwPos = new Float32Array(FIREWORK_BURST_COUNT * 3);
    const fwVel = new Float32Array(FIREWORK_BURST_COUNT * 3);
    const fwCol = new Float32Array(FIREWORK_BURST_COUNT * 3);
    const fwGeo = new THREE.BufferGeometry();
    fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPos, 3));
    fwGeo.setAttribute('color', new THREE.BufferAttribute(fwCol, 3));
    const fwMat = new THREE.PointsMaterial({
      size: 0.34,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fwPoints = new THREE.Points(fwGeo, fwMat);
    scene.add(fwPoints);
    let fwLife = 0;

    const triggerFirework = () => {
      const th = THEME_PRESETS[propsRef.current.themeId];
      const palette = [th.auroraA, th.particleSecondary, '#ff7799', '#fff4cc'].map(
        (hex) => new THREE.Color(hex)
      );
      const cx = (Math.random() - 0.5) * 6;
      const cy = 3.2 + Math.random() * 2.8;
      const cz = -2 + (Math.random() - 0.5) * 3;
      for (let i = 0; i < FIREWORK_BURST_COUNT; i++) {
        fwPos[i * 3] = cx;
        fwPos[i * 3 + 1] = cy;
        fwPos[i * 3 + 2] = cz;
        const speed = 2.8 + Math.random() * 5.2;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        fwVel[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
        fwVel[i * 3 + 1] = Math.cos(phi) * speed;
        fwVel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
        const c = palette[i % palette.length];
        fwCol[i * 3] = c.r;
        fwCol[i * 3 + 1] = c.g;
        fwCol[i * 3 + 2] = c.b;
      }
      fwGeo.attributes.position.needsUpdate = true;
      fwGeo.attributes.color.needsUpdate = true;
      fwLife = 1.0;
    };

    let shakeEnergy = 0;
    const triggerShake = () => {
      shakeEnergy = 1.0;
      triggerFirework();
    };

    const rebuildColors = (id: ThemeId) => {
      const th = THEME_PRESETS[id];
      paintParticleColors(id);
      auroraMat.uniforms.uSkyTop.value.set(th.skyTop);
      auroraMat.uniforms.uSkyBottom.value.set(th.skyBottom);
      auroraMat.uniforms.uAuroraA.value.set(th.auroraA);
      auroraMat.uniforms.uAuroraB.value.set(th.auroraB);
      auroraMat.uniforms.uAuroraC.value.set(th.auroraC);
      (floorDisc.material as THREE.MeshBasicMaterial).color.set(th.particleSecondary);
      rippleMat.color.set(th.garlandColor);
      starMat.color.set(th.starColor);
      starMat.emissive.set(th.starColor);
      (starHalo.material as THREE.SpriteMaterial).color.set(th.starColor);
      baubleMeshes.forEach((m, i) => {
        const hex = th.baubleColors[i % th.baubleColors.length];
        const sm = m.material as THREE.MeshStandardMaterial;
        sm.color.set(hex);
        sm.emissive.set(hex);
      });
      giftMeshes.forEach((g, i) => {
        (g.box.material as THREE.MeshStandardMaterial).color.set(
          th.giftColors[i % th.giftColors.length]
        );
        (g.ribbonA.material as THREE.MeshStandardMaterial).color.set(th.ribbonColor);
      });
    };

    fireworkRef.current = {
      triggerFn: triggerFirework,
      shakeFn: triggerShake,
      rebuildColorsFn: rebuildColors,
    };

    // --- INTERACTION: ORBIT, ZOOM, HOLD-TO-BLOOM, RAYCAST ---
    let targetRotY = 0;
    let currentRotY = 0;
    let targetPitch = 0.08;
    let currentPitch = 0.08;
    let targetDist = defaultDist;
    let currentDist = defaultDist;
    let userZoomOffset = 0;
    let isDragging = false;
    let pointerDownAt = 0;
    let lastX = 0;
    let lastY = 0;
    let holdTimer: number | null = null;
    let isHoldingBloom = false;
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const dom = renderer.domElement;

    const handlePointerDown = (e: PointerEvent) => {
      isDragging = true;
      pointerDownAt = performance.now();
      lastX = e.clientX;
      lastY = e.clientY;
      holdTimer = window.setTimeout(() => {
        if (isDragging) {
          isHoldingBloom = true;
          propsRef.current.onHoldScatterChange?.(true);
        }
      }, 360);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 6 && holdTimer) {
        window.clearTimeout(holdTimer);
        holdTimer = null;
      }
      targetRotY += dx * 0.0068;
      targetPitch = Math.max(-0.22, Math.min(0.62, targetPitch + dy * 0.0042));
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (holdTimer) {
        window.clearTimeout(holdTimer);
        holdTimer = null;
      }
      const clickDur = performance.now() - pointerDownAt;
      if (isHoldingBloom) {
        isHoldingBloom = false;
        propsRef.current.onHoldScatterChange?.(false);
      } else if (clickDur < 260) {
        // Raycast clickable Wish Ornaments & Polaroid Photos
        const rect = dom.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);

        const wishHits = raycaster.intersectObjects(wishGroup.children, true);
        if (wishHits.length > 0) {
          let node: THREE.Object3D | null = wishHits[0].object;
          while (node && !node.userData?.ornament) node = node.parent;
          if (node?.userData?.ornament) {
            propsRef.current.onSelectOrnament(node.userData.ornament as WishOrnament);
            isDragging = false;
            return;
          }
        }

        const photoHits = raycaster.intersectObjects(photoGroup.children, true);
        if (photoHits.length > 0) {
          let node: THREE.Object3D | null = photoHits[0].object;
          while (node && !node.userData?.photo) node = node.parent;
          if (node?.userData?.photo) {
            propsRef.current.onSelectPhoto(node.userData.photo as MemoryPhoto);
            isDragging = false;
            return;
          }
        }
      }
      isDragging = false;
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      userZoomOffset = Math.max(-6, Math.min(10, userZoomOffset + e.deltaY * 0.01));
    };

    const handleDblClick = () => {
      triggerFirework();
    };

    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    dom.addEventListener('wheel', handleWheel, { passive: false });
    dom.addEventListener('dblclick', handleDblClick);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      treeMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
    };
    window.addEventListener('resize', onResize);

    // --- ANIMATION LOOP ---
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let introProgress = 0;
    let scatterCur = 0;
    let heartCur = 0;
    let globeOpacity = 0;

    const animate = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      elapsed += dt;
      const p = propsRef.current;

      // Spiral draw-in entrance
      introProgress = Math.min(1, introProgress + dt * 0.44);

      // Target morph values (Hold-to-Bloom temporarily forces scatter!)
      const wantScatter = isHoldingBloom || p.morphMode === 'scatter' ? 1 : 0;
      const wantHeart = !isHoldingBloom && p.morphMode === 'heart' ? 1 : 0;
      scatterCur += (wantScatter - scatterCur) * Math.min(1, dt * 4.2);
      heartCur += (wantHeart - heartCur) * Math.min(1, dt * 4.2);

      // Responsive base distance — pulls cleanly back on portrait mobile AND in Snow Globe mode!
      const isPortrait = container.clientWidth / Math.max(1, container.clientHeight) < 0.85;
      const baseAutoDist = p.snowGlobe
        ? isPortrait
          ? 29.5
          : 22.2
        : isPortrait
        ? 25.5
        : 17.6;
      targetDist = Math.max(9.5, Math.min(34, baseAutoDist + userZoomOffset));

      // Ambient slow orbit when idle
      if (!isDragging) {
        targetRotY += dt * (scatterCur > 0.5 ? 0.14 : 0.22);
      }
      currentRotY += (targetRotY - currentRotY) * Math.min(1, dt * 6);
      currentPitch += (targetPitch - currentPitch) * Math.min(1, dt * 6);
      currentDist += (targetDist - currentDist) * Math.min(1, dt * 5);

      world.rotation.y = currentRotY;
      world.position.y = isPortrait ? 0.35 : p.snowGlobe ? -0.15 : -0.45;
      const camX = shakeEnergy > 0.01 ? (Math.random() - 0.5) * shakeEnergy * 0.35 : 0;
      const camY = 1.0 + currentPitch * 6.8 + (shakeEnergy > 0.01 ? (Math.random() - 0.5) * shakeEnergy * 0.25 : 0);
      camera.position.set(camX, camY, currentDist);
      camera.lookAt(0, p.snowGlobe ? -0.25 : 0.35, 0);

      // Update shaders & lights (Midnight Glow vs Soft Dusk!)
      const glowTarget = p.midnightGlow ? 1.38 : 0.85;
      treeMat.uniforms.uTime.value = elapsed;
      treeMat.uniforms.uScatter.value = scatterCur;
      treeMat.uniforms.uHeart.value = heartCur;
      treeMat.uniforms.uIntro.value = introProgress;
      treeMat.uniforms.uGlowBoost.value += (glowTarget - treeMat.uniforms.uGlowBoost.value) * dt * 4;
      treeMat.uniforms.uDensity.value = p.particleDensity;

      auroraMat.uniforms.uTime.value = elapsed;
      const aurTarget = p.midnightGlow ? 1.25 : 0.55;
      auroraMat.uniforms.uIntensity.value += (aurTarget - auroraMat.uniforms.uIntensity.value) * dt * 3;
      ambient.intensity += ((p.midnightGlow ? 0.38 : 0.96) - ambient.intensity) * dt * 3;
      warmPoint.intensity += ((p.midnightGlow ? 42 : 20) - warmPoint.intensity) * dt * 3;
      (floorDisc.material as THREE.MeshBasicMaterial).opacity = p.midnightGlow ? 0.42 : 0.2;

      // Rotate star topper & gracefully hide in scatter / heart modes!
      starGroup.rotation.y = elapsed * 0.72;
      const starVis = Math.max(0, 1 - scatterCur * 1.4 - heartCur * 1.4);
      const starScale = (1 + Math.sin(elapsed * 2.5) * 0.06) * introProgress * starVis;
      starGroup.scale.setScalar(Math.max(0.001, starScale));
      starGroup.visible = starVis > 0.04;
      starGroup.position.y = treeBaseY + treeH + 0.38;

      // Cleanly hide tree baubles & gifts in scatter / heart modes so zero穿帮!
      const ornamentVis = Math.max(0, 1 - scatterCur * 1.45 - heartCur * 1.45);
      baubleGroup.scale.setScalar(Math.max(0.01, ornamentVis));
      baubleGroup.visible = ornamentVis > 0.04;
      giftGroup.scale.setScalar(Math.max(0.01, 1 - scatterCur * 1.3 - heartCur * 1.3));
      giftGroup.visible = scatterCur < 0.4 && heartCur < 0.4;
      ripplePoints.rotation.y = -elapsed * 0.08;
      // Softly fade mountain horizon behind glass dome
      mtnGroup.visible = globeOpacity < 0.75;

      // Smooth snow globe fade
      const targetGlobe = p.snowGlobe ? 1 : 0;
      globeOpacity += (targetGlobe - globeOpacity) * Math.min(1, dt * 4.5);
      globeGroup.visible = globeOpacity > 0.02;
      glassMat.uniforms.uOpacity.value = globeOpacity;
      domeBaseMat.opacity = globeOpacity * 0.94;
      walnutMat.opacity = globeOpacity * 0.96;
      brassMat.opacity = globeOpacity * 0.95;

      // Floating polaroids glide elegantly OUTSIDE the tree/heart perimeter (zero clipping!)
      photoGroup.children.forEach((child, idx) => {
        const base = child.userData.basePos as THREE.Vector3 | undefined;
        if (base) {
          const expand = p.snowGlobe ? 0.78 : 1 + scatterCur * 0.32 + heartCur * 0.25;
          child.position.set(
            base.x * expand,
            base.y + Math.sin(elapsed * 1.15 + idx * 1.4) * 0.18,
            base.z * expand
          );
          child.rotation.y = -world.rotation.y + Math.sin(elapsed * 0.7 + idx) * 0.05;
        }
      });

      // Wish ornament gentle sway & clean hide in scatter / heart
      wishGroup.children.forEach((child, idx) => {
        child.rotation.z = Math.sin(elapsed * 1.6 + idx) * 0.08;
      });
      wishGroup.visible = heartCur < 0.35 && scatterCur < 0.35;

      // Snowfall + globe shake vortex boost!
      shakeEnergy = Math.max(0, shakeEnergy - dt * 0.62);
      const sArr = snowGeo.attributes.position.array as Float32Array;
      const speedMult = 1 + shakeEnergy * 5.2;
      for (let i = 0; i < SNOW_COUNT; i++) {
        const idx = i * 3;
        sArr[idx + 1] -= snowVel[i] * dt * speedMult;
        sArr[idx] += Math.sin(elapsed * 0.7 + i) * 0.015 + shakeEnergy * Math.cos(elapsed * 4 + i) * 0.14;
        if (sArr[idx + 1] < -5.5) {
          sArr[idx + 1] = 16.5;
          sArr[idx] = (Math.random() - 0.5) * 34;
        }
      }
      snowGeo.attributes.position.needsUpdate = true;

      // Firework physics
      if (fwLife > 0) {
        fwLife = Math.max(0, fwLife - dt * 0.55);
        fwMat.opacity = fwLife;
        const fp = fwGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < FIREWORK_BURST_COUNT; i++) {
          fp[i * 3] += fwVel[i * 3] * dt;
          fp[i * 3 + 1] += fwVel[i * 3 + 1] * dt;
          fp[i * 3 + 2] += fwVel[i * 3 + 2] * dt;
          fwVel[i * 3 + 1] -= 3.2 * dt; // gravity
          fwVel[i * 3] *= 0.985;
          fwVel[i * 3 + 2] *= 0.985;
        }
        fwGeo.attributes.position.needsUpdate = true;
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      if (holdTimer) window.clearTimeout(holdTimer);
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      dom.removeEventListener('wheel', handleWheel);
      dom.removeEventListener('dblclick', handleDblClick);
      renderer.dispose();
      glowTex.dispose();
      treeGeo.dispose();
      treeMat.dispose();
      auroraMat.dispose();
      glassMat.dispose();
    };
  }, [canvasRefOut]);

  // Sync interactive Wish Ornaments onto the 3D tree
  useEffect(() => {
    const group = ornamentGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }

    const treeH = 7.8;
    const treeBaseY = -3.35;
    const baseRadius = 3.25;
    const glowTex = createGlowSpriteTexture();

    ornaments.forEach((o) => {
      const y = treeBaseY + o.yNorm * treeH;
      const r = baseRadius * (1 - o.yNorm * 0.92) + 0.34;
      const holder = new THREE.Group();
      holder.position.set(Math.cos(o.angle) * r, y, Math.sin(o.angle) * r);
      holder.userData = { ornament: o };

      let geo: THREE.BufferGeometry;
      if (o.kind === 'star') geo = new THREE.OctahedronGeometry(0.24, 0);
      else if (o.kind === 'heart') geo = new THREE.OctahedronGeometry(0.21, 1);
      else if (o.kind === 'bell') geo = new THREE.ConeGeometry(0.2, 0.3, 12);
      else geo = new THREE.SphereGeometry(0.22, 20, 20);

      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(o.color),
        emissive: new THREE.Color(o.color),
        emissiveIntensity: 0.95,
        metalness: 0.45,
        roughness: 0.18,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: new THREE.Color(o.color),
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(1.05, 1.05, 1);
      holder.add(halo, mesh);
      group.add(holder);
    });
  }, [ornaments]);

  // Sync floating Polaroid Memory Photo Frames
  useEffect(() => {
    const group = photoGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    const cardGeo = new THREE.PlaneGeometry(1.18, 1.4);
    photos.slice(0, 8).forEach((photo, idx) => {
      const ang = (idx / Math.max(1, Math.min(8, photos.length))) * Math.PI * 2 + 0.75;
      const dist = 5.95 + (idx % 2) * 0.55;
      const py = -0.25 + ((idx % 2 === 0 ? 1 : -1) * 0.85);
      const tex = createPolaroidTexture(photo);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(cardGeo, mat);
      const basePos = new THREE.Vector3(Math.cos(ang) * dist, py, Math.sin(ang) * dist);
      mesh.position.copy(basePos);
      mesh.userData = { photo, basePos };
      group.add(mesh);
    });
  }, [photos]);

  if (webglFailed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#081220] px-6 text-center">
        <div className="text-5xl mb-4">🎄</div>
        <h2 className="font-poetic text-2xl text-[#ffe3a3]">Merry Christmas</h2>
        <p className="mt-2 max-w-sm text-sm text-white/70">
          当前设备未启用 WebGL 3D 加速，已为你切换为轻量观赏模式。
        </p>
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />;
};
