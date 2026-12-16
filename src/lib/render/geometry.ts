/**
 * Pure helpers that turn graph data into flat vertex buffers for three.js.
 * Kept free of three.js / DOM so they can be unit tested.
 */

/** Projects positions of arbitrary dimension to 3D (x, y, z). 1D tori are drawn as a circle. */
export function to3D(positions: Float32Array, n: number, dimension: number, circle1D: boolean): Float32Array {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    if (dimension === 1 && circle1D) {
      const phi = 2 * Math.PI * positions[i];
      out[3 * i] = Math.cos(phi);
      out[3 * i + 1] = Math.sin(phi);
    } else {
      for (let a = 0; a < Math.min(3, dimension); a++) out[3 * i + a] = positions[i * dimension + a];
    }
  }
  return out;
}

/** Plain line segments for all edges. */
export function edgeSegments(pos3: Float32Array, edges: Uint32Array): Float32Array {
  const out = new Float32Array(edges.length * 3);
  for (let e = 0; e < edges.length; e++) {
    const v = edges[e];
    out[3 * e] = pos3[3 * v];
    out[3 * e + 1] = pos3[3 * v + 1];
    out[3 * e + 2] = pos3[3 * v + 2];
  }
  return out;
}

/**
 * Line segments on the torus `[0,1)^dims`: an edge whose shortest connection
 * wraps around the boundary is drawn as two pieces, each clipped at the box.
 */
export function torusEdgeSegments(pos3: Float32Array, edges: Uint32Array, dims: number): Float32Array {
  const m = edges.length / 2;
  const offset = (u: number, v: number, a: number) => {
    const d = pos3[3 * v + a] - pos3[3 * u + a];
    return d > 0.5 ? -1 : d < -0.5 ? 1 : 0;
  };
  let wrapped = 0;
  for (let e = 0; e < m; e++) {
    const u = edges[2 * e];
    const v = edges[2 * e + 1];
    for (let a = 0; a < dims; a++) {
      if (offset(u, v, a) !== 0) {
        wrapped++;
        break;
      }
    }
  }

  const out = new Float32Array((m + wrapped) * 6);
  let p = 0;
  const pa = [0, 0, 0];
  const pb = [0, 0, 0];
  const off = [0, 0, 0];
  const q = [0, 0, 0];
  const push = (x: number[], y: number[]) => {
    out[p++] = x[0]; out[p++] = x[1]; out[p++] = x[2];
    out[p++] = y[0]; out[p++] = y[1]; out[p++] = y[2];
  };
  /** Moves from inside point `from` towards `to` and stops at the box boundary. */
  const clip = (from: number[], to: number[], res: number[]) => {
    let t = 1;
    for (let a = 0; a < dims; a++) {
      const d = to[a] - from[a];
      if (to[a] > 1) t = Math.min(t, (1 - from[a]) / d);
      else if (to[a] < 0) t = Math.min(t, -from[a] / d);
    }
    for (let a = 0; a < 3; a++) res[a] = from[a] + t * (to[a] - from[a]);
  };

  for (let e = 0; e < m; e++) {
    const u = edges[2 * e];
    const v = edges[2 * e + 1];
    let wraps = false;
    for (let a = 0; a < 3; a++) {
      pa[a] = pos3[3 * u + a];
      pb[a] = pos3[3 * v + a];
      off[a] = a < dims ? offset(u, v, a) : 0;
      if (off[a] !== 0) wraps = true;
    }
    if (!wraps) {
      push(pa, pb);
      continue;
    }
    // u → (v shifted next to u), clipped at the boundary
    for (let a = 0; a < 3; a++) q[a] = pb[a] + off[a];
    const end = [0, 0, 0];
    clip(pa, q, end);
    push(pa, end);
    // (u shifted next to v) → v, clipped at the boundary
    for (let a = 0; a < 3; a++) q[a] = pa[a] - off[a];
    const start = [0, 0, 0];
    clip(pb, q, start);
    push(start, pb);
  }
  return out;
}

const STOPS: [number, number, number][] = [
  [0.29, 0.45, 0.96], // blue  – low degree
  [0.24, 0.81, 0.56], // green
  [0.96, 0.71, 0.27], // amber
  [1.0, 0.38, 0.38], //  red   – hubs
];

/** Vertex colours by degree on a logarithmic scale. */
export function degreeColors(n: number, edges: Uint32Array): Float32Array {
  const deg = new Uint32Array(n);
  for (let i = 0; i < edges.length; i++) deg[edges[i]]++;
  let max = 0;
  for (let i = 0; i < n; i++) if (deg[i] > max) max = deg[i];
  const denom = Math.log1p(max) || 1;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = (Math.log1p(deg[i]) / denom) * (STOPS.length - 1);
    const k = Math.min(STOPS.length - 2, Math.floor(t));
    const f = t - k;
    for (let c = 0; c < 3; c++) out[3 * i + c] = STOPS[k][c] * (1 - f) + STOPS[k + 1][c] * f;
  }
  return out;
}
