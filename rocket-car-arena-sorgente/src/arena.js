export const field = { x: 50, z: 74, height: 26, corner: 12, ramp: 8, goalWidth: 16, goalHeight: 12, goalDepth: 12 };
export const ballRadius = 2.1;

export function makePads() {
  return [-1, 1].flatMap(sign => [
    ...[-38, 0, 38].map(z => ({ x: sign * 36, z: z * 1.30, big: true, cooldown: 0 })),
    ...[[0,41],[12,35],[-12,35],[0,28],[22,25],[-22,25],[10,18],[-10,18],
      [0,10],[25,10],[-25,10],[16,5],[-16,5],[0,2]].map(([x, z]) =>
      ({ x: x * 1.29, z: z * sign * 1.33, big: false, cooldown: 0 })),
  ]);
}

const { x, z, height, corner, ramp, goalWidth, goalHeight, goalDepth } = field;

// Each vertex on the perimeter carries the direction of its inward offset.
function perimeter() {
  const edges = [];
  for (let quadrant = 0; quadrant < 4; quadrant++) {
    const arc = Array.from({ length: 17 }, (_, i) => {
      const angle = (quadrant + i / 16) * Math.PI / 2;
      const nx = Math.cos(angle), nz = Math.sin(angle);
      const cx = quadrant < 1 || quadrant > 2 ? x - corner : corner - x;
      const cz = quadrant < 2 ? z - corner : corner - z;
      return [cx + nx * corner, cz + nz * corner, nx, nz];
    });
    if (edges.length && quadrant % 2 === 1) {
      const sign = quadrant === 1 ? 1 : -1;
      edges.push([sign * goalWidth, sign * z, 0, sign], [-sign * goalWidth, sign * z, 0, sign]);
    }
    edges.push(...arc);
  }
  return edges;
}

export function arenaMesh() {
  const vertices = [], indices = [], surfaces = [];
  const quad = (a, b, c, d, part, inwardX = 0) => {
    if (inwardX) {
      const normalX = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
      if (inwardX * normalX < 0) {
        if (c === d) [a, b] = [b, a];
        else [a, b, c, d] = [b, a, d, c];
      }
    }
    const i = vertices.length / 3;
    vertices.push(...a, ...b, ...c, ...d);
    indices.push(i, i + 1, i + 2);
    surfaces.push(part);
    if (c !== d) {
      indices.push(i, i + 2, i + 3);
      surfaces.push(part);
    }
  };
  const lower = Array.from({ length: 15 }, (_, i) => {
    const a = i * Math.PI / 28;
    return [ramp * (1 - Math.sin(a)), ramp * (1 - Math.cos(a))];
  });
  const upper = lower.slice().reverse().map(([inset, y]) => [inset, height - y]);
  const point = ([px, pz, nx, nz], [d, y]) => [px - nx * d, y, pz - nz * d];
  const ring = perimeter();
  const floorCenter = [0, 0, 0], roofCenter = [0, height, 0];
  for (const [i, a] of ring.entries()) {
    const b = ring[(i + 1) % ring.length];
    const mouth = Math.abs(a[0]) === goalWidth && Math.abs(b[0]) === goalWidth;
    const floorA = point(a, lower[0]), floorB = point(b, lower[0]);
    const roofA = point(a, upper.at(-1)), roofB = point(b, upper.at(-1));
    quad(floorB, floorA, floorCenter, floorCenter, 'floor');
    quad(roofA, roofB, roofCenter, roofCenter, 'roof');

    // The goals replace the lower ramp on the central section of each end.
    const levels = [...(mouth ? [[0, goalHeight]] : lower), ...upper];
    for (let j = 1; j < levels.length; j++) {
      const from = levels[j - 1], to = levels[j];
      const part = to[1] <= ramp ? 'ramp' : to[1] > height - ramp ? 'upper' : 'wall';
      quad(point(a, from), point(b, from), point(b, to), point(a, to), part);
    }
    if (!mouth) continue;

    const end = Math.sign(a[1]) * (z + goalDepth);
    const tunnel = ([px], y) => [px, y, end];
    const entryA = point(a, [0, 0]), entryB = point(b, [0, 0]);
    quad(floorA, floorB, entryB, entryA, 'goalFloor');
    quad(entryA, entryB, tunnel(b, 0), tunnel(a, 0), 'goalFloor');
    quad(tunnel(b, 0), tunnel(b, goalHeight), tunnel(a, goalHeight), tunnel(a, 0), 'net');
    quad(point(b, [0, goalHeight]), point(a, [0, goalHeight]),
      tunnel(a, goalHeight), tunnel(b, goalHeight), 'net');

    for (const edge of [a, b]) {
      const top = point(edge, [0, goalHeight]);
      const base = point(edge, [0, 0]);
      const normal = -Math.sign(edge[0]);
      // Close the side of the ramp with one fan, then continue the net from the post.
      for (let j = 1; j < lower.length; j++) {
        quad(point(edge, lower[j - 1]), point(edge, lower[j]), base, base, 'goalSide', normal);
      }
      const rampTop = point(edge, [0, ramp]);
      const rear = tunnel(edge, 0);
      const rearTop = tunnel(edge, goalHeight);
      quad(base, rear, rearTop, rampTop, 'net', normal);
      quad(rampTop, rearTop, top, top, 'net', normal);
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices), parts: surfaces };
}

export function goalTeam(position) {
  if (Math.abs(position.z) < z + ballRadius || Math.abs(position.x) > goalWidth - ballRadius ||
      position.y < 0 || position.y > goalHeight - ballRadius) return null;
  return position.z > 0 ? 0 : 1;
}
