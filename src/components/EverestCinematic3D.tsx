import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface EverestCinematic3DProps {
  className?: string;
  compact?: boolean;
}

const _dummy = new THREE.Object3D();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createEverestEmblemTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;

    // Subtle deep navy radial medallion base
    const grad = ctx.createRadialGradient(cx, cy, 30, cx, cy, 240);
    grad.addColorStop(0, 'rgba(18, 52, 92, 0.55)');
    grad.addColorStop(0.75, 'rgba(8, 28, 52, 0.35)');
    grad.addColorStop(1, 'rgba(5, 19, 36, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 240, 0, Math.PI * 2);
    ctx.fill();

    // Precision architectural compass rings
    ctx.strokeStyle = 'rgba(214, 174, 96, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 224, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(214, 174, 96, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 198, 0, Math.PI * 2);
    ctx.stroke();

    // Degree ticks around perimeter
    ctx.strokeStyle = 'rgba(232, 201, 131, 0.35)';
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const major = i % 6 === 0;
      const r1 = major ? 202 : 212;
      const r2 = 222;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();
    }

    // Twin Everest Mountain Monogram engraved in brushed gold
    ctx.strokeStyle = 'rgba(232, 201, 131, 0.72)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(cx - 125, cy + 72);
    ctx.lineTo(cx - 48, cy - 78);
    ctx.lineTo(cx + 2, cy + 12);
    ctx.lineTo(cx + 52, cy - 88);
    ctx.lineTo(cx + 128, cy + 72);
    ctx.stroke();

    // Horizon gold bar
    ctx.strokeStyle = 'rgba(214, 174, 96, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 140, cy + 88);
    ctx.lineTo(cx + 140, cy + 88);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

function buildEverestPeakGroup(emblemTex: THREE.CanvasTexture): {
  root: THREE.Group;
  outerRing: THREE.Mesh;
  midRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  medallion: THREE.Mesh;
} {
  const root = new THREE.Group();

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4a84f,
    metalness: 0.92,
    roughness: 0.2,
    clearcoat: 0.5,
    clearcoatRoughness: 0.22,
  });

  const champagneMat = new THREE.MeshStandardMaterial({
    color: 0xe9cb82,
    metalness: 0.88,
    roughness: 0.28,
  });

  const navySlateMat = new THREE.MeshStandardMaterial({
    color: 0x0b2545,
    metalness: 0.35,
    roughness: 0.62,
  });

  const obsidianFacetMat = new THREE.MeshStandardMaterial({
    color: 0x10355e,
    metalness: 0.5,
    roughness: 0.48,
  });

  // 1. Primary Tall Everest Summit (Extruded Beveled Silhouette)
  const mainPeakShape = new THREE.Shape();
  mainPeakShape.moveTo(-1.35, -0.95);
  mainPeakShape.lineTo(-0.22, 1.32);
  mainPeakShape.lineTo(0.88, -0.95);
  mainPeakShape.closePath();

  const mainPeakGeo = new THREE.ExtrudeGeometry(mainPeakShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  mainPeakGeo.center();
  const mainPeak = new THREE.Mesh(mainPeakGeo, navySlateMat);
  mainPeak.position.set(0.32, 0.15, 0.05);
  root.add(mainPeak);

  // 2. Secondary Twin Everest Peak (Offset Depth)
  const twinPeakShape = new THREE.Shape();
  twinPeakShape.moveTo(-1.1, -0.85);
  twinPeakShape.lineTo(-0.08, 1.05);
  twinPeakShape.lineTo(0.95, -0.85);
  twinPeakShape.closePath();

  const twinPeakGeo = new THREE.ExtrudeGeometry(twinPeakShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  twinPeakGeo.center();
  const twinPeak = new THREE.Mesh(twinPeakGeo, obsidianFacetMat);
  twinPeak.position.set(-0.72, -0.04, 0.24);
  root.add(twinPeak);

  // 3. Sculptural Brushed Gold Summit Chevron (M / Twin Peak Ribbon)
  const chevronShape = new THREE.Shape();
  chevronShape.moveTo(-1.55, -0.92);
  chevronShape.lineTo(-0.62, 0.96);
  chevronShape.lineTo(0.0, -0.05);
  chevronShape.lineTo(0.58, 1.18);
  chevronShape.lineTo(1.55, -0.92);
  chevronShape.lineTo(1.24, -0.92);
  chevronShape.lineTo(0.58, 0.56);
  chevronShape.lineTo(0.0, -0.48);
  chevronShape.lineTo(-0.62, 0.42);
  chevronShape.lineTo(-1.24, -0.92);
  chevronShape.closePath();

  const chevronGeo = new THREE.ExtrudeGeometry(chevronShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  chevronGeo.center();
  const chevronMesh = new THREE.Mesh(chevronGeo, goldMat);
  chevronMesh.position.set(0, 0.08, 0.46);
  root.add(chevronMesh);

  // 4. Precision Gold Foundation Plinth Bar
  const plinthGeo = new THREE.BoxGeometry(3.1, 0.08, 0.22);
  const plinth = new THREE.Mesh(plinthGeo, champagneMat);
  plinth.position.set(0, -1.08, 0.34);
  root.add(plinth);

  // 5. Compass North Star Spire Accent
  const spireGeo = new THREE.OctahedronGeometry(0.18, 0);
  spireGeo.scale(0.42, 1.65, 0.42);
  const spire = new THREE.Mesh(spireGeo, goldMat);
  spire.position.set(0, 1.56, 0.22);
  root.add(spire);

  // 6. Engraved Everest Emblem Medallion Disc behind peaks
  const medallionGeo = new THREE.PlaneGeometry(4.7, 4.7);
  const medallionMat = new THREE.MeshBasicMaterial({
    map: emblemTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const medallion = new THREE.Mesh(medallionGeo, medallionMat);
  medallion.position.set(0, 0.05, -0.45);
  root.add(medallion);

  // 7. Outer Orbital Gold Meridian Ring
  const outerRingGeo = new THREE.TorusGeometry(2.55, 0.035, 16, 96);
  const outerRing = new THREE.Mesh(outerRingGeo, goldMat);
  outerRing.rotation.x = 0.28;
  root.add(outerRing);

  // 8. Mid Tilted Architectural Sapphire-Gold Ring
  const midRingGeo = new THREE.TorusGeometry(2.95, 0.018, 12, 96);
  const midRing = new THREE.Mesh(midRingGeo, champagneMat);
  midRing.rotation.set(1.08, 0.42, 0.2);
  root.add(midRing);

  // 9. Inner Precision Horizon Ring
  const innerRingGeo = new THREE.TorusGeometry(2.18, 0.014, 10, 72);
  const innerRing = new THREE.Mesh(innerRingGeo, champagneMat);
  innerRing.rotation.set(-0.62, 0.55, 0.1);
  root.add(innerRing);

  return { root, outerRing, midRing, innerRing, medallion };
}

export const EverestCinematic3D: React.FC<EverestCinematic3DProps> = ({
  className = '',
  compact = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = false;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x051426, 0.042);

    // Mandatory studio environment map for brushed gold reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.25, compact ? 8.6 : 7.6);

    // 3-Point Warm Gold + Cool Sapphire Lighting Rig
    const hemi = new THREE.HemisphereLight(0xaad0ff, 0x061428, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe7b8, 2.2);
    keyLight.position.set(5, 6, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x4b8fe2, 1.35);
    rimLight.position.set(-6, 3, -5);
    scene.add(rimLight);

    const emblemTex = createEverestEmblemTexture(renderer.capabilities.getMaxAnisotropy());
    const sculpture = buildEverestPeakGroup(emblemTex);
    sculpture.root.position.set(compact ? 0 : -2.25, 0.05, 0);
    sculpture.root.scale.setScalar(compact ? 0.92 : 1.05);
    scene.add(sculpture.root);

    // Secondary Subtle Brand-Infused Repeating Floating Seal Planes in Deep Background
    const bgSeals: THREE.Mesh[] = [];
    const bgSealGeo = new THREE.PlaneGeometry(3.1, 3.1);
    const bgSealMat = new THREE.MeshBasicMaterial({
      map: emblemTex,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const sealCoords: Array<[number, number, number]> = [
      [4.4, 2.1, -4.5],
      [5.2, -2.0, -5.2],
      [-5.4, 2.4, -5.0],
      [-4.8, -2.3, -4.6],
      [0.8, 0.4, -6.4],
    ];
    for (const [sx, sy, sz] of sealCoords) {
      const m = new THREE.Mesh(bgSealGeo, bgSealMat);
      m.position.set(sx, sy, sz);
      scene.add(m);
      bgSeals.push(m);
    }

    // Instanced Luminous Gold Constellation Particles (110 nodes)
    const particleCount = 110;
    const moteGeo = new THREE.OctahedronGeometry(0.045, 0);
    const moteMat = new THREE.MeshStandardMaterial({
      color: 0xe8c983,
      emissive: 0xb68a35,
      emissiveIntensity: 0.55,
      metalness: 0.85,
      roughness: 0.2,
    });
    const motes = new THREE.InstancedMesh(moteGeo, moteMat, particleCount);
    motes.frustumCulled = false;

    const seeds = Array.from({ length: particleCount }, (_, i) => ({
      x: ((i * 73.13) % 16) - 8,
      y: ((i * 41.71) % 9) - 4.5,
      z: -((i * 29.37) % 8) - 0.5,
      speed: 0.18 + ((i * 17) % 10) * 0.035,
      phase: i * 0.57,
      scale: 0.55 + ((i * 13) % 10) * 0.09,
    }));

    for (let i = 0; i < particleCount; i++) {
      const s = seeds[i];
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.scale.setScalar(s.scale);
      _dummy.updateMatrix();
      motes.setMatrixAt(i, _dummy.matrix);
    }
    motes.instanceMatrix.needsUpdate = true;
    motes.computeBoundingSphere();
    scene.add(motes);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Mouse parallax target
    let targetMouseX = 0;
    let targetMouseY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      targetMouseX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      targetMouseY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      // Adjust emblem lateral offset cleanly for narrow viewports
      sculpture.root.position.x = compact || w < 960 ? 0 : -2.35;
      if (prefersReduced) {
        renderer.render(scene, camera);
      }
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let disposed = false;
    let frameId = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    let elapsed = 0;
    const renderFrame = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.08);
      elapsed += delta;

      // Smooth exponential damping for parallax and cinematic orbital drift
      const desiredRotY = Math.sin(elapsed * 0.35) * 0.22 + targetMouseX * 0.18;
      const desiredRotX = Math.cos(elapsed * 0.25) * 0.08 + targetMouseY * 0.1;
      sculpture.root.rotation.y = THREE.MathUtils.damp(sculpture.root.rotation.y, desiredRotY, 3.2, delta);
      sculpture.root.rotation.x = THREE.MathUtils.damp(sculpture.root.rotation.x, desiredRotX, 3.2, delta);
      sculpture.root.position.y = 0.06 + Math.sin(elapsed * 0.8) * 0.12;

      sculpture.outerRing.rotation.z = elapsed * 0.16;
      sculpture.midRing.rotation.y = elapsed * 0.22;
      sculpture.innerRing.rotation.x = -0.62 + elapsed * 0.18;
      sculpture.medallion.rotation.z = -elapsed * 0.05;

      for (let i = 0; i < bgSeals.length; i++) {
        bgSeals[i].rotation.z = (i % 2 === 0 ? 1 : -1) * elapsed * 0.035;
      }

      for (let i = 0; i < particleCount; i++) {
        const s = seeds[i];
        const y = s.y + Math.sin(elapsed * s.speed + s.phase) * 0.35;
        const x = s.x + Math.cos(elapsed * s.speed * 0.7 + s.phase) * 0.2;
        _dummy.position.set(x, y, s.z);
        _dummy.rotation.set(elapsed * 0.5 + s.phase, elapsed * 0.7, 0);
        _dummy.scale.setScalar(s.scale);
        _dummy.updateMatrix();
        motes.setMatrixAt(i, _dummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);

      if (!prefersReduced) {
        if (isSoftwareGl) afterDraw(renderFrame);
        else frameId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      resizeObserver.disconnect();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material?.dispose();
        }
      });
      emblemTex.dispose();
      envRT.dispose();
      renderer.dispose();
    };
  }, [compact]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden ${className}`}
    />
  );
};
