import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ballRadius } from './arena.js';

export const metal = (color, roughness = .36, metalness = .65) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });
export const light = (color, intensity = 1.7) =>
  new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: .34 });
export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const part = new T.Mesh(geometry, material);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}
export function box(parent, width, height, depth, material, x = 0, y = 0, z = 0, radius = .06) {
  const geometry = radius ? new RoundedBoxGeometry(width, height, depth, 2, radius) :
    new T.BoxGeometry(width, height, depth);
  return mesh(parent, geometry, material, x, y, z);
}

// Join static detail with the same material. Each wheel stays independently animated.
function combineDetails(group) {
  const batches = new Map();
  for (const piece of group.children) {
    if (!piece.isMesh) continue;
    if (!batches.has(piece.material)) batches.set(piece.material, []);
    batches.get(piece.material).push(piece);
  }
  for (const [material, pieces] of batches) {
    if (pieces.length < 2) continue;
    const geometries = pieces.map(piece => {
      piece.updateMatrix();
      const geometry = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry.clone();
      geometry.applyMatrix4(piece.matrix);
      for (const name of Object.keys(geometry.attributes)) {
        if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
      }
      return geometry;
    });
    const combined = mesh(group, mergeGeometries(geometries), material);
    combined.castShadow = pieces.some(piece => piece.castShadow);
    combined.receiveShadow = pieces.some(piece => piece.receiveShadow);
    group.remove(...pieces);
    geometries.forEach(geometry => geometry.dispose());
  }
}

function loft(parent, sections, material) {
  const vertices = [], indices = [];
  for (const [z, w, low, high, top] of sections) {
    vertices.push(-w * .68, low, z, w * .68, low, z, w, low + (high - low) * .32, z,
      w * .94, high - (high - low) * .13, z, w * top, high, z, -w * top, high, z,
      -w * .94, high - (high - low) * .13, z, -w, low + (high - low) * .32, z);
  }
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < 8; j++) {
      const a = i * 8 + j, b = i * 8 + (j + 1) % 8;
      indices.push(a, b, b + 8, a, b + 8, a + 8);
    }
  }
  const last = (sections.length - 1) * 8;
  for (let j = 1; j < 7; j++) indices.push(0, j + 1, j, last, last + j, last + j + 1);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const part = mesh(parent, geometry, material);
  part.castShadow = true;
  return part;
}

function thunderNose(root, paint, carbon, graphite, silver, headlight) {
  // The intake and lights sit ahead of the low bodywork, inside its outer width.
  box(root, 2.58, .12, .48, carbon, 0, -.54, 2.43);
  box(root, 2.08, .27, .12, graphite, 0, -.33, 2.66, .05);
  box(root, 1.94, .19, .035, carbon, 0, -.33, 2.728, .014);
  for (const y of [-.375, -.29]) {
    box(root, 1.81, .019, .025, silver, 0, y, 2.751, .008);
  }
  for (const side of [-1, 1]) {
    const lamp = new T.Group();
    root.add(lamp);
    lamp.position.set(side * .99, -.069, 2.59);
    lamp.rotation.y = side * .24;
    const housing = mesh(lamp, new T.CylinderGeometry(.243, .256, .19, 32), carbon);
    housing.rotation.x = Math.PI / 2;
    mesh(lamp, new T.TorusGeometry(.221, .017, 8, 36), silver, 0, 0, .103);
    const lens = mesh(lamp, new T.SphereGeometry(.203, 32, 16), headlight, 0, 0, .102);
    lens.scale.z = .56;
    box(root, .49, .19, .38, paint, side * 1.12, -.44, 2.45).rotation.y = side * .27;

    box(root, .25, .040, .41, graphite, side * .61, .236, 1.66, .017).rotation.x = .18;
    for (const z of [1.53, 1.65, 1.77]) {
      box(root, .18, .017, .026, silver, side * .61, .266 - (z - 1.53) * .18, z, .006);
    }
  }
}

function vortexWheelArch(root, material, side, center) {
  const vertices = [];
  for (let i = 0; i <= 16; i++) {
    const angle = -.24 + i * (Math.PI + .48) / 16;
    for (const [radius, width] of [[.735, 1.59], [.86, 1.53]]) {
      vertices.push(side * width, -.53 + Math.sin(angle) * radius, center + Math.cos(angle) * radius);
    }
  }
  const indices = [];
  for (let i = 0; i < 32; i += 2) {
    if (side > 0) indices.push(i, i + 2, i + 1, i + 2, i + 3, i + 1);
    else indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
  const arch = new T.BufferGeometry();
  arch.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  arch.setIndex(indices);
  arch.computeVertexNormals();
  mesh(root, arch, material);
}

function vortexBody(root, { paint, graphite, carbon, silver, glass, headlight, taillight, accent }) {
  loft(root, [
    [-2.49, 1.40, -.52, .34, .89], [-2.29, 1.54, -.55, .48, .88],
    [-1.52, 1.60, -.54, .53, .88], [-.40, 1.41, -.52, .45, .96],
    [.76, 1.43, -.52, .47, .93], [1.50, 1.62, -.54, .49, .85],
    [2.23, 1.53, -.51, .36, .90], [2.46, 1.41, -.48, .23, .92],
  ], paint).receiveShadow = true;
  loft(root, [[-2.12, 1.04, .36, .48, .88], [-1.69, 1.13, .39, 1.05, .93],
    [-.59, 1.15, .38, 1.10, .94], [.28, 1.13, .36, 1.035, .90],
    [.90, 1.07, .35, .50, .90]], glass);
  loft(root, [[-1.79, 1.01, .94, 1.015, .94], [-1.64, 1.13, 1.00, 1.095, .94],
    [-.60, 1.14, 1.041, 1.145, .96], [.20, 1.11, 1.00, 1.075, .94],
    [.36, 1.03, .92, .995, .94]], graphite);

  box(root, 2.45, .20, .36, carbon, 0, -.54, 2.39);
  box(root, 2.19, .27, .12, graphite, 0, -.25, 2.54);
  for (const y of [-.30, -.21]) box(root, 1.48, .025, .04, silver, 0, y, 2.608, .009);
  box(root, .15, .06, .05, accent, 0, -.07, 2.575, .012);
  box(root, 2.62, .28, .42, carbon, 0, -.46, -2.37);
  box(root, 2.70, .12, .45, graphite, 0, .54, -2.38);
  box(root, 1.48, .11, .13, graphite, 0, .139, -2.59);
  for (const side of [-1, 1]) {
    const x = n => side * n;
    for (const center of [-1.52, 1.55]) vortexWheelArch(root, carbon, side, center);
    box(root, .055, .15, .67, carbon, x(1.43), .26, .75, .018);
    box(root, .058, .06, .48, silver, x(1.46), .24, .72, .014);
    box(root, .35, .032, .47, graphite, x(.67), .505, 1.53, .015).rotation.x = .08;
    box(root, .67, .28, .11, graphite, x(.94), .006, 2.517, .06);
    box(root, .56, .055, .05, headlight, x(.94), .079, 2.582, .015);
    box(root, .054, .16, .055, headlight, x(1.194), .028, 2.583, .015);
    box(root, .25, .085, .057, accent, x(.95), -.06, 2.577, .017);
    box(root, .12, .20, .55, graphite, x(1.34), .50, -2.34);
    box(root, .63, .075, .07, taillight, x(.91), .17, -2.603);
    box(root, .43, .033, .075, taillight, x(.99), .067, -2.606);
    box(root, .11, .16, 1.45, graphite, x(1.43), -.31, -.04);
    box(root, .04, .064, 1.28, accent, x(1.493), -.25, -.04, .014);
    box(root, .14, .072, .36, graphite, x(1.32), .47, .12);
  }
}

export function makeCar(color, model = 'thunder') {
  const inferno = model === 'inferno';
  const vortex = model === 'vortex';
  const root = new T.Group();
  const paint = new T.MeshPhysicalMaterial({
    color, metalness: .68, roughness: .24, clearcoat: 1, clearcoatRoughness: .16, envMapIntensity: 1.25,
  });
  const graphite = metal(0x141c26, .47);
  const carbon = metal(0x08131d, .72, .24);
  const silver = metal(0xa6b8c5, .28, .85);
  const chrome = metal(0x536879, .24, .80);
  const rubber = metal(0x141a20, .87, .07);
  const glass = new T.MeshPhysicalMaterial({ color: 0x12374c, roughness: .13, metalness: .82,
    clearcoat: 1, envMapIntensity: 1.65 });
  const headlight = light(0xacffff, 3);
  const taillight = light(0xff3e23, 2.6);
  const accent = light(inferno ? 0xff7535 : vortex ? 0x49ffbf : 0x52d5fa, .9);
  if (vortex) {
    vortexBody(root, { paint, graphite, carbon, silver, glass, headlight, taillight, accent });
  } else {
    const shell = loft(root, [
      [-2.62, 1.11, -.51, .00, .78], [-2.35, 1.40, -.53, .27, .88],
      [-1.57, 1.61, -.52, .47, .77], [-.72, 1.43, -.51, .41, .96],
      [.62, 1.40, -.51, .39, .91],
      ...(inferno ? [[1.50, 1.62, -.55, .28, .72], [2.26, 1.47, -.57, .05, .86],
        [2.63, 1.12, -.46, -.09, .79]] : [[1.34, 1.58, -.53, .32, .76],
        [1.82, 1.60, -.54, .215, .72], [2.30, 1.43, -.52, .055, .80],
        [2.65, 1.13, -.48, -.10, .84]]),
    ], paint);
    shell.receiveShadow = true;

    const roof = inferno ? .85 : .94;
    loft(root, [[-1.53, .93, .26, .40, .78], [-.81, 1.06, .30, roof, .84],
      [.20, .99, .32, roof - .04, .84], [1.20, .90, .28, .37, .88]], glass);
    const roofPanels = inferno ? [
      [-.86, .86, roof - .08, roof + .01, .85],
      [-.72, .91, roof - .06, roof + .07, .90],
      [.10, .87, roof - .09, roof + .05, .91],
      [.28, .81, roof - .10, roof - .02, .87],
    ] : [
      [-.91, .85, roof - .10, roof - .032, .84],
      [-.72, .94, roof - .07, roof + .035, .88],
      [-.24, .93, roof - .055, roof + .050, .92],
      [.10, .88, roof - .080, roof + .018, .89],
      [.31, .82, roof - .13, roof - .070, .87],
    ];
    loft(root, roofPanels, paint);
    if (inferno) {
      box(root, 2.61, .19, .40, carbon, 0, -.54, 2.31);
      box(root, 1.39, .19, .11, graphite, 0, -.34, 2.60);
      for (let j = 0; j < 7; j++) box(root, .035, .13, .045, chrome, (j - 3) * .18, -.35, 2.667, .01);
    } else {
      thunderNose(root, paint, carbon, graphite, silver, headlight);
    }
    box(root, 2.56, .26, .43, carbon, 0, -.43, -2.40);
    box(root, .57, .17, .05, silver, 0, -.25, -2.65);
    const wing = inferno ? .65 : .77;
    box(root, inferno ? 2.92 : 2.77, .12, .48, paint, 0, wing, -2.34);
    box(root, 2.48, .045, .32, carbon, 0, wing + .08, -2.38);
    for (const side of [-1, 1]) {
      box(root, .14, wing - .04, .27, graphite, side * .81, wing * .50, -2.32).rotation.x = -.20;
      box(root, .10, .29, .55, graphite, side * 1.39, wing, -2.34);
      if (inferno) box(root, .64, .16, .10, headlight, side * .86, -.15, 2.51).rotation.y = side * -.22;
      box(root, .53, .12, .08, taillight, side * .80, .02, -2.59);
      box(root, .43, .04, .07, accent, side * .78, -.30, -2.64);
      box(root, .15, .16, 1.46, carbon, side * 1.39, -.36, -.02);
      box(root, .045, .06, 1.23, accent, side * 1.468, -.27, -.04, .015);
      box(root, .31, .15, .38, graphite, side * 1.17, .50, .40);
      for (let j = 0; inferno && j < 3; j++) {
        box(root, .14, .035, .48, carbon, side * (.28 + j * .21), .34 - j * .023, 1.33).rotation.x = .18;
      }
    }

  }

  const wheelGeometry = new T.CylinderGeometry(.695, .695, .47, 32, 1);
  const shoulder = new T.TorusGeometry(.637, .061, 9, 40);
  const groove = new T.TorusGeometry(.691, .012, 5, 40);
  const tread = metal(0x080c10, .94, 0);
  const rimGeometry = new T.CylinderGeometry(.50, .50, .052, 24);
  const wheelPivots = [];
  for (const side of [-1, 1]) {
    for (const z of [-1.52, 1.55]) {
      const pivot = new T.Group(), wheel = new T.Group();
      root.add(pivot);
      pivot.position.set(side * 1.42, -.53, z);
      pivot.add(wheel);
      const tire = mesh(wheel, wheelGeometry, rubber);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      for (const offset of [-.222, .222]) mesh(wheel, shoulder, rubber, offset).rotation.y = Math.PI / 2;
      for (const offset of [-.095, 0, .095]) mesh(wheel, groove, tread, offset).rotation.y = Math.PI / 2;
      mesh(wheel, rimGeometry, graphite, side * .252).rotation.z = Math.PI / 2;
      mesh(wheel, new T.TorusGeometry(.489, .028, 6, 24), silver, side * .281).rotation.y = Math.PI / 2;
      mesh(wheel, new T.CylinderGeometry(.135, .135, .07, 12), chrome, side * .294).rotation.z = Math.PI / 2;
      const spokes = vortex ? 5 : 7;
      for (let j = 0; j < spokes; j++) {
        const a = j * Math.PI * 2 / spokes;
        box(wheel, .049, .075, .38, silver, side * .29, Math.sin(a) * .271, Math.cos(a) * .271, .014).rotation.x = -a;
      }
      combineDetails(wheel);
      wheelPivots.push({ pivot, wheel, front: z > 0 });
    }
  }

  const flames = new T.Group();
  const blast = new T.MeshBasicMaterial({ color: inferno ? 0xff9442 : vortex ? 0x49ffbf : 0x63eaff, transparent: true,
    opacity: .70, blending: T.AdditiveBlending, depthWrite: false });
  for (const x of [-.50, .50]) {
    mesh(root, new T.CylinderGeometry(.18, .18, .22, 12, 1, true), chrome, x, -.29, -2.57).rotation.x = Math.PI / 2;
    mesh(flames, new T.ConeGeometry(.28, 2.4, 12), blast, x, -.29, -3.72).rotation.x = -Math.PI / 2;
    mesh(flames, new T.ConeGeometry(.15, 1.50, 9), light(0xffffff, 3), x, -.29, -3.22).rotation.x = -Math.PI / 2;
  }
  combineDetails(root);
  flames.visible = false;
  root.add(flames);
  return { root, paint, animate(dt, speed, steer, boosting, time) {
    for (const { pivot, wheel, front } of wheelPivots) {
      wheel.rotation.x += speed * dt / .695;
      if (front) pivot.rotation.y = T.MathUtils.lerp(pivot.rotation.y, steer * .30, 1 - Math.exp(-dt * 13));
    }
    flames.visible = boosting;
    flames.scale.z = 1 + .028 * Math.sin(time * 73);
  } };
}

export function makeBall() {
  const root = new T.Group();
  const substrate = metal(0x152330, .52, .41);
  const panels = [metal(0x92a6ae, .40, .52), metal(0x283746, .39, .73), metal(0x557483, .37, .62)];
  const sphere = mesh(root, new T.SphereGeometry(ballRadius * .986, 36, 24), substrate);
  sphere.castShadow = true;

  // Truncating the vertices of an icosahedron produces 12 pentagons and 20 hexagons.
  const ico = new T.IcosahedronGeometry(1, 0);
  const input = ico.getAttribute('position');
  const corners = new Map(), faces = [];
  for (let i = 0; i < input.count; i += 3) {
    const tri = [0, 1, 2].map(j => new T.Vector3().fromBufferAttribute(input, i + j));
    const hex = [];
    for (let j = 0; j < 3; j++) {
      const point = tri[j], next = tri[(j + 1) % 3];
      const key = point.toArray().map(n => n.toFixed(5)).join(',');
      const stamp = next.toArray().map(n => n.toFixed(5)).join(',');
      const inset = point.clone().lerp(next, 1 / 3).normalize();
      if (!corners.has(key)) corners.set(key, { point, ring: new Map() });
      corners.get(key).ring.set(stamp, inset);
      hex.push(inset, next.clone().lerp(point, 1 / 3).normalize());
    }
    faces.push({ ring: hex, style: (i / 3) % 5 === 0 ? 2 : 0 });
  }
  ico.dispose();
  for (const { point, ring } of corners.values()) {
    const x = [...ring.values()][0].clone().projectOnPlane(point).normalize();
    const y = new T.Vector3().crossVectors(point, x);
    faces.push({ ring: [...ring.values()].sort((a, b) => Math.atan2(a.dot(y), a.dot(x)) -
      Math.atan2(b.dot(y), b.dot(x))), style: 1 });
  }
  const buffers = [[], [], []];
  for (const { ring, style } of faces) {
    const center = ring.reduce((sum, p) => sum.add(p), new T.Vector3()).normalize();
    const edge = ring.map(p => p.clone().lerp(center, .048).normalize());
    for (let i = 0; i < edge.length; i++) {
      const a = edge[i], b = edge[(i + 1) % edge.length];
      const cuts = 5;
      const at = (u, v) => center.clone().multiplyScalar(1 - (u + v) / cuts)
        .addScaledVector(a, u / cuts).addScaledVector(b, v / cuts).normalize().multiplyScalar(ballRadius);
      for (let u = 0; u < cuts; u++) {
        for (let v = 0; v < cuts - u; v++) {
          const points = [at(u, v), at(u + 1, v), at(u, v + 1)];
          if (u + v < cuts - 1) points.push(at(u + 1, v), at(u + 1, v + 1), at(u, v + 1));
          for (const p of points) buffers[style].push(...p.toArray());
        }
      }
    }
    if (style === 1) {
      const jewel = mesh(root, new T.CylinderGeometry(.115, .142, .032, 6),
        light(0x91eafa, .9), ...center.clone().multiplyScalar(ballRadius).toArray());
      jewel.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), center);
    }
  }
  for (const [i, points] of buffers.entries()) {
    const geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(points.map(v => v / ballRadius), 3));
    // The pentagon and hexagon rings are generated by independent winding rules.
    panels[i].side = T.DoubleSide;
    mesh(root, geometry, panels[i]);
  }
  return root;
}
