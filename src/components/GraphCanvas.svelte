<script lang="ts">
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
  import { degreeColors, edgeSegments, to3D, torusEdgeSegments } from '../lib/render/geometry';
  import type { GraphData, GraphMeta } from '../lib/types';

  export interface DisplaySettings {
    nodeSize: number;
    showEdges: boolean;
    edgeOpacity: number;
    colorByDegree: boolean;
    showBounds: boolean;
  }

  interface Props {
    meta: GraphMeta;
    data: GraphData;
    settings: DisplaySettings;
  }
  let { meta, data, settings }: Props = $props();

  let container: HTMLDivElement;
  let renderer: THREE.WebGLRenderer | null = null;
  let camera: THREE.OrthographicCamera | THREE.PerspectiveCamera | null = null;
  let controls: OrbitControls | null = null;
  const scene = new THREE.Scene();
  const group = new THREE.Group();
  scene.add(group);

  let points: THREE.Points | null = null;
  let lines: THREE.LineSegments | null = null;
  let bounds: THREE.Object3D | null = null;
  let is3D = false;
  let frame = 0;
  let ready = $state(false);

  /** Round point sprite so nodes are discs rather than squares. */
  const discTexture = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const pointMaterial = new THREE.PointsMaterial({
    size: 4, sizeAttenuation: false, map: discTexture, alphaTest: 0.5, vertexColors: true, transparent: false,
  });
  const lineMaterial = new THREE.LineBasicMaterial({ color: 0x7c9bd6, transparent: true, opacity: 0.35, depthWrite: false });
  const boundsMaterial = new THREE.LineBasicMaterial({ color: 0x3b5a8f, transparent: true, opacity: 0.8 });

  function requestRender() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (renderer && camera) renderer.render(scene, camera);
    });
  }

  function disposeObject(o: THREE.Object3D | null) {
    if (!o) return;
    group.remove(o);
    o.traverse((x) => {
      if ((x as THREE.Mesh).geometry) (x as THREE.Mesh).geometry.dispose();
    });
  }

  function makeBounds(): THREE.Object3D | null {
    if (meta.hyperbolic) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 256; i++) {
        const a = (i / 256) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
      }
      return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), boundsMaterial);
    }
    if (meta.dimension === 1 && meta.torus) {
      return makeCircle();
    }
    if (meta.torus || meta.model === 'RGG') {
      const size = meta.dimension >= 3 ? 1 : 0;
      const box = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, meta.dimension >= 2 ? 1 : 0, size));
      if (meta.dimension >= 3) return new THREE.Box3Helper(box, 0x3b5a8f);
      const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(1, 1, 0), new THREE.Vector3(0, 1, 0)];
      if (meta.dimension === 1) pts.splice(2, 2);
      return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), boundsMaterial);
    }
    return null;
  }

  function makeCircle() {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 256; i++) {
      const a = (i / 256) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
    }
    return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), boundsMaterial);
  }

  function build() {
    if (!renderer) return;
    disposeObject(points);
    disposeObject(lines);
    disposeObject(bounds);

    const n = meta.n;
    const d = meta.dimension;
    const circle1D = d === 1 && meta.torus;
    const pos3 = to3D(data.positions, n, d, circle1D);
    const drawDims = circle1D ? 2 : Math.min(3, d);
    is3D = drawDims === 3;

    // Nodes
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos3, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(colors(), 3));
    points = new THREE.Points(pg, pointMaterial);
    points.renderOrder = 2;
    group.add(points);

    // Edges
    const seg = meta.torus && !circle1D ? torusEdgeSegments(pos3, data.edges, drawDims) : edgeSegments(pos3, data.edges);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(seg, 3));
    lines = new THREE.LineSegments(lg, lineMaterial);
    lines.renderOrder = 1;
    group.add(lines);

    bounds = makeBounds();
    if (bounds) group.add(bounds);

    // Normalise the drawing to roughly [-1, 1]^3 around the origin.
    pg.computeBoundingBox();
    const box = pg.boundingBox!.clone();
    if (bounds) box.union(new THREE.Box3().setFromObject(bounds));
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const extent = Math.max(size.x, size.y, size.z) || 1;
    const s = 2 / extent;
    group.scale.setScalar(s);
    group.position.copy(center.multiplyScalar(-s));

    setupCamera();
    applySettings();
  }

  function colors(): Float32Array {
    if (settings.colorByDegree) return degreeColors(meta.n, data.edges);
    const c = new Float32Array(meta.n * 3);
    for (let i = 0; i < c.length; i += 3) {
      c[i] = 0.83;
      c[i + 1] = 0.89;
      c[i + 2] = 1;
    }
    return c;
  }

  function setupCamera() {
    if (!renderer) return;
    controls?.dispose();
    const { clientWidth: w, clientHeight: h } = container;
    const aspect = w / Math.max(1, h);
    if (is3D) {
      camera = new THREE.PerspectiveCamera(45, aspect, 0.01, 100);
      camera.position.set(1.8, 1.4, 2.6);
    } else {
      const half = 1.15;
      camera = new THREE.OrthographicCamera(-half * aspect, half * aspect, half, -half, -10, 10);
      camera.position.set(0, 0, 5);
    }
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    controls.screenSpacePanning = true;
    if (!is3D) {
      controls.enableRotate = false;
      controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
      controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    }
    controls.zoomToCursor = true;
    controls.addEventListener('change', requestRender);
    requestRender();
  }

  function resize() {
    if (!renderer || !camera) return;
    const { clientWidth: w, clientHeight: h } = container;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.aspect = aspect;
    } else {
      const half = (camera.top - camera.bottom) / 2;
      camera.left = -half * aspect;
      camera.right = half * aspect;
    }
    camera.updateProjectionMatrix();
    requestRender();
  }

  function applySettings() {
    pointMaterial.size = settings.nodeSize * Math.min(2, window.devicePixelRatio);
    lineMaterial.opacity = settings.edgeOpacity;
    if (lines) lines.visible = settings.showEdges;
    if (bounds) bounds.visible = settings.showBounds;
    requestRender();
  }

  /** Resets zoom and pan. */
  export function resetView() {
    setupCamera();
    resize();
  }

  /** Returns a PNG data URL of the current view. */
  export function screenshot(): string | null {
    if (!renderer || !camera) return null;
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  }

  onMount(() => {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setClearColor(0x050d1c, 1);
    container.appendChild(renderer.domElement);
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    ready = true;
    return () => {
      ro.disconnect();
      if (frame) cancelAnimationFrame(frame);
      controls?.dispose();
      disposeObject(points);
      disposeObject(lines);
      disposeObject(bounds);
      pointMaterial.dispose();
      lineMaterial.dispose();
      boundsMaterial.dispose();
      discTexture.dispose();
      renderer?.dispose();
      renderer?.domElement.remove();
      renderer = null;
    };
  });

  // Rebuild geometry when the graph changes; only update materials when display settings change.
  let builtFor: GraphData | null = null;
  $effect(() => {
    const d = data;
    void meta;
    if (!ready || !renderer || d === builtFor) return;
    builtFor = d;
    build();
    resize();
  });

  let lastColorMode: boolean | null = null;
  $effect(() => {
    const { nodeSize, edgeOpacity, showEdges, showBounds, colorByDegree } = settings;
    void [nodeSize, edgeOpacity, showEdges, showBounds];
    if (points && lastColorMode !== null && colorByDegree !== lastColorMode) {
      points.geometry.setAttribute('color', new THREE.BufferAttribute(colors(), 3));
    }
    lastColorMode = colorByDegree;
    applySettings();
  });
</script>

<div class="canvas" bind:this={container}></div>

<style>
  .canvas {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }

  .canvas :global(canvas) {
    display: block;
    width: 100% !important;
    height: 100% !important;
    cursor: grab;
  }

  .canvas :global(canvas:active) {
    cursor: grabbing;
  }
</style>
