import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { field } from './arena.js';
import { box, light, makeBall, makeCar, mesh, metal } from './models.js';

const v = (x, y, z) => new T.Vector3(x, y, z);
const worldUp = v(0, 1, 0);
const teamColors = [0x389cf6, 0xff794a];
const lineBlue = 0x327db1;

function generator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function sky() {
  const group = new T.Group();
  const random = generator(1575);
  const points = [], colors = [];
  for (let i = 0; i < 1800; i++) {
    const y = random() * 1.99 - .99, angle = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - y * y) * 880;
    points.push(Math.cos(angle) * ring, y * 880, Math.sin(angle) * ring);
    const strength = .22 + random() ** 3 * .70;
    colors.push(strength * .74, strength * .86, strength);
  }
  const stars = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3));
  stars.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  group.add(new T.Points(stars, new T.PointsMaterial({ size: 2.2, vertexColors: true, fog: false, sizeAttenuation: true })));
  const backdrop = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 direction;
      void main() {
        vec3 p = normalize(direction);
        float horizon = exp(-abs(p.y - .06) * 9.);
        float glow = pow(max(0., dot(p, normalize(vec3(-.72,.14,.7)))), 4.);
        gl_FragColor = vec4(vec3(.016,.029,.057) + horizon * vec3(.024,.068,.126) +
          horizon * glow * vec3(.068,.118,.185), 1.);
        #include <colorspace_fragment>
      }`,
  });
  mesh(group, new T.SphereGeometry(1020, 40, 24), backdrop).renderOrder = -10;

  const planet = new T.Group();
  planet.position.set(-153, 85, 235);
  group.add(planet);
  const atmosphere = new T.ShaderMaterial({
    vertexShader: `
      varying vec3 p;
      varying vec3 n;
      void main() {
        p = normalize(position);
        n = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 p;
      varying vec3 n;
      void main() {
        float waves = sin(p.y * 41. + 2.8 * sin(9. * p.x) + 1.3 * cos(15. * p.z));
        float haze = pow(1. - max(0., n.z), 3.4);
        float lit = pow(max(0., dot(p, normalize(vec3(-.76,.7,-.6)))), .65);
        vec3 base = mix(vec3(.031,.088,.182), vec3(.087,.245,.35), .45 + .40 * waves);
        gl_FragColor = vec4(base * (.16 + lit) + haze * vec3(.12,.28,.53), 1.);
        #include <colorspace_fragment>
      }`,
  });
  mesh(planet, new T.SphereGeometry(39, 64, 40), atmosphere);
  for (const [inner, outer, opacity] of [[48, 52, .31], [54, 60, .46], [62, 65, .28], [66, 74, .17]]) {
    const ringMesh = mesh(planet, new T.RingGeometry(inner, outer, 96), new T.MeshBasicMaterial({
      color: 0x7dadd7, side: T.DoubleSide, transparent: true, opacity, depthWrite: false, fog: false,
    }));
    ringMesh.rotation.set(1.2, -.22, -.35);
  }

  const terrain = metal(0x26374a, .94, .08);
  const ground = mesh(group, new T.CircleGeometry(510, 64), metal(0x162439, .97, .04), 0, -6.5, 0);
  ground.rotation.x = -Math.PI / 2;
  const rocks = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), terrain, 100);
  const transform = new T.Object3D();
  for (let i = 0; i < rocks.count; i++) {
    const angle = random() * 6.283, distance = 146 + random() * 210;
    transform.position.set(Math.cos(angle) * distance, -12, Math.sin(angle) * distance);
    transform.scale.set(9 + random() * 35, 8 + random() ** 2 * 51, 9 + random() * 20);
    transform.rotation.set(random(), random() * 6, random());
    transform.updateMatrix();
    rocks.setMatrixAt(i, transform.matrix);
  }
  group.add(rocks);
  return group;
}

function pitchTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1536;
  const g = canvas.getContext('2d');
  g.translate(512, 768);
  g.scale(1024 / (field.x * 2), 1536 / (field.z * 2));
  g.fillStyle = '#172d3a';
  g.fillRect(-44, -64, 88, 128);
  const random = generator(876);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? '#0d273325' : '#76b4c010';
    g.fillRect(-44, i * 8 - 64, 88, 8);
  }
  for (let i = 0; i < 30000; i++) {
    g.fillStyle = i % 3 ? '#9eb6c310' : '#090f2020';
    g.fillRect(random() * 88 - 44, random() * 128 - 64, .095, .18);
  }
  g.strokeStyle = '#bcced9';
  g.lineWidth = .21;
  g.beginPath();
  g.moveTo(-36, 0);
  g.lineTo(36, 0);
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 10.1, 0, 2 * Math.PI);
  g.stroke();
  g.fillStyle = '#bcced9';
  g.beginPath();
  g.arc(0, 0, .52, 0, 2 * Math.PI);
  g.fill();
  for (const sign of [-1, 1]) {
    const tint = sign === 1 ? '#66adf5' : '#ff9874';
    const fade = g.createLinearGradient(0, 39 * sign, 0, 64 * sign);
    fade.addColorStop(0, '#00000000');
    fade.addColorStop(1, tint + '66');
    g.fillStyle = fade;
    g.fillRect(-44, sign > 0 ? 39 : -64, 88, 25);
    g.strokeStyle = tint;
    g.lineWidth = .25;
    g.beginPath();
    g.moveTo(-23, sign * 56);
    g.lineTo(-23, sign * 44);
    g.lineTo(23, sign * 44);
    g.lineTo(23, sign * 56);
    g.stroke();
    g.beginPath();
    g.arc(0, sign * 50, 9, sign === 1 ? Math.PI : 0, sign === 1 ? 2 * Math.PI : Math.PI);
    g.stroke();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function lines(points, color, opacity = 1) {
  const geometry = new T.BufferGeometry().setFromPoints(points);
  return new T.LineSegments(geometry, new T.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
}

function surfaceMeshes(group, geometry) {
  const pitch = pitchTexture();
  const floor = new T.MeshStandardMaterial({ map: pitch, color: 0x9caeba, roughness: .88, side: T.DoubleSide });
  const shaderNet = new T.ShaderMaterial({
    side: T.DoubleSide, depthWrite: false, transparent: true,
    vertexShader: `
      varying vec3 p;
      void main() {
        p = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 p;
      void main() {
        vec3 axis = abs(normalize(cross(dFdx(p), dFdy(p))));
        vec3 q = abs(fract(p * .61 + .5) - .5);
        vec3 line = (1. - smoothstep(vec3(.018), .018 + fwidth(p * .61), q)) * (1. - axis);
        float a = max(max(line.x,line.y),line.z);
        vec3 tint = p.z < 0. ? vec3(.25,.55,1.) : vec3(1.,.34,.16);
        gl_FragColor = vec4(tint, .045 + a * .48);
        #include <colorspace_fragment>
      }`,
  });
  const shell = new T.MeshStandardMaterial({ color: 0x476d91, roughness: .54, metalness: .22,
    side: T.DoubleSide, transparent: true, opacity: .16, depthWrite: false });
  const materials = {
    floor, ramp: floor, goalFloor: new T.MeshStandardMaterial({ color: 0x314759, side: T.DoubleSide, roughness: .9 }),
    goalSide: new T.MeshStandardMaterial({ color: 0x274159, side: T.DoubleSide, roughness: .5 }),
    net: shaderNet, wall: shell, upper: shell,
  };
  const buckets = {};
  for (const [i, part] of geometry.parts.entries()) {
    if (!materials[part]) continue;
    const materialPart = part === 'ramp' ? 'floor' : part === 'upper' ? 'wall' : part;
    const bucket = buckets[materialPart] ??= { positions: [], uv: [] };
    for (let j = 0; j < 3; j++) {
      const index = geometry.indices[i * 3 + j] * 3;
      const [x, y, z] = geometry.vertices.subarray(index, index + 3);
      bucket.positions.push(x, y, z);
      bucket.uv.push((x / field.x + 1) / 2, (z / field.z + 1) / 2);
    }
  }
  for (const [part, data] of Object.entries(buckets)) {
    const surface = new T.BufferGeometry();
    surface.setAttribute('position', new T.Float32BufferAttribute(data.positions, 3));
    surface.setAttribute('uv', new T.Float32BufferAttribute(data.uv, 2));
    surface.computeVertexNormals();
    if (part === 'floor' || part === 'wall') {
      const normal = surface.getAttribute('normal');
      const shared = new Map(), stamps = [];
      for (let i = 0; i < normal.count; i++) {
        const stamp = data.positions.slice(i * 3, i * 3 + 3).map(n => n.toFixed(4)).join(',');
        stamps.push(stamp);
        if (!shared.has(stamp)) shared.set(stamp, v(0, 0, 0));
        shared.get(stamp).add(v(normal.getX(i), normal.getY(i), normal.getZ(i)));
      }
      for (const n of shared.values()) n.normalize();
      for (const [i, stamp] of stamps.entries()) normal.setXYZ(i, ...shared.get(stamp).toArray());
    }
    const object = mesh(group, surface, materials[part]);
    object.receiveShadow = part === 'floor' || part === 'ramp' || part === 'goalFloor';
  }
}

function barriers(group) {
  const { x, z, height, ramp, corner, goalWidth: w, goalHeight: h } = field;
  const blue = light(teamColors[0], 1.5);
  const orange = light(teamColors[1], 1.5);
  const structure = metal(0x25394f, .52, .62);
  const steel = metal(0x5d8295, .47, .55);
  const pole = metal(0x1e2d40, .37, .63);
  const ceiling = [], glazing = [];
  for (let k = -4; k <= 4; k++) {
    const px = k * 8;
    ceiling.push(v(px, height - .06, -z + ramp), v(px, height - .06, z - ramp));
  }
  for (let k = -6; k <= 6; k++) {
    const pz = k * 8;
    ceiling.push(v(-x + ramp, height - .06, pz), v(x - ramp, height - .06, pz));
  }
  group.add(lines(ceiling, lineBlue, .25));
  for (const sign of [-1, 1]) {
    const lamp = sign === -1 ? blue : orange;
    // The goals are framed above the opening and beside each post.
    for (const side of [-1, 1]) {
      box(group, .40, h, .55, steel, side * (w + .28), h / 2, z * sign, .12);
      box(group, .10, h, .12, lamp, side * (w + .12), h / 2, (z - .35) * sign, .04);
      box(group, 1.05, .18, 11.6, steel, side * (w + .31), h + .14, (z + 6) * sign, .075);
    }
    box(group, w * 2 + 1.05, .51, .65, steel, 0, h + .26, z * sign, .12);
    box(group, w * 2, .10, .13, lamp, 0, h + .05, (z - .39) * sign, .045);
    for (const y of [8.14, 11.7, 17.95]) {
      const sideLength = 2 * (z - corner);
      box(group, .13, y === 11.7 ? .72 : .17, sideLength, y === 11.7 ? structure : steel, sign * (x + .06), y, 0, 0);
      if (y >= h) box(group, 2 * (x - corner), .16, .15, y === 17.95 ? steel : structure, 0, y, sign * (z + .06), 0);
      else for (const side of [-1, 1]) {
        const half = x - corner - w;
        box(group, half, .19, .15, lamp, side * (w + half / 2), y, sign * (z + .09), 0);
      }
    }
    for (let row = 0; row < 7; row++) {
      const material = row % 2 ? structure : pole;
      box(group, 3.9, 1.5, 106, material, sign * (49 + row * 3.15), row * 1.28 - 3.5, 0, 0);
      box(group, .11, .13, 105, light(0x396d91, .35), sign * (47.16 + row * 3.15), row * 1.28 - 2.72, 0, 0);
    }
    for (let k = -4; k <= 4; k++) {
      const pz = k * 12.5;
      box(group, .41, 18.5, .45, pole, sign * (x + .58), 12, pz, .06);
      box(group, .62, .42, 3.0, light(0xa6d7f0, 1.5), sign * (x + .44), 21, pz, .07);
      glazing.push(v(sign * x, 8, pz - 6.25), v(sign * x, 18, pz - 6.25));
    }
  }
  // Curved rails echo the physical corners without entering the driving surface.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const material = sz === -1 ? blue : orange;
    for (const y of [8.07, 17.96]) {
      const curve = new T.CurvePath();
      const p = i => v(sx * (x - corner + (corner + .08) * Math.cos(i * Math.PI / 32)), y,
        sz * (z - corner + (corner + .08) * Math.sin(i * Math.PI / 32)));
      for (let i = 0; i < 16; i++) curve.add(new T.LineCurve3(p(i), p(i + 1)));
      mesh(group, new T.TubeGeometry(curve, 32, .073, 5, false), material);
    }
  }
  group.add(lines(glazing, 0x6a9cbb, .35));
}

function makePad(group, pad) {
  const root = new T.Group();
  root.position.set(pad.x, .035, pad.z);
  group.add(root);
  const r = pad.big ? 1.62 : .93;
  mesh(root, new T.CylinderGeometry(r, r, .06, 16), metal(0x272d37, .42));
  mesh(root, new T.TorusGeometry(r * .83, .052, 6, 24), light(0x9a6242, .48), 0, .06, 0).rotation.x = -Math.PI / 2;
  const glow = mesh(root, new T.TorusGeometry(r * .67, .08, 7, 24), light(0xffa644, 2.2), 0, .075, 0);
  glow.rotation.x = -Math.PI / 2;
  const core = mesh(root, new T.OctahedronGeometry(pad.big ? .69 : .30, 0), light(0xff9a35, 1.8), 0, .34, 0);
  return { glow, core };
}

function contactShadow(group, radius) {
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { opacity: { value: .4 } },
    vertexShader: 'varying vec2 p; void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 p; uniform float opacity; void main(){gl_FragColor=vec4(.006,.013,.024,opacity*(1.-smoothstep(.0,.5,length(p-.5))));}',
  });
  const shadow = mesh(group, new T.PlaneGeometry(radius * 2, radius * 2), material);
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}

export class GameView {
  constructor(canvas, geometry, pads, color) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.21;
    const pmrem = new T.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, .05);
    room.dispose();
    pmrem.dispose();

    this.arena = new T.Scene();
    this.arena.environment = environment.texture;
    this.arena.environmentIntensity = .72;
    this.arena.fog = new T.FogExp2(0x263d58, .0030);
    this.arena.add(sky());
    this.arena.add(new T.HemisphereLight(0xb9dbff, 0x426073, 2.15));
    const key = new T.DirectionalLight(0xddedff, 2.5);
    key.position.set(-35, 71, -18);
    this.arena.add(key);
    const fill = new T.DirectionalLight(0x92c9ff, 1);
    fill.position.set(45, 28, 54);
    this.arena.add(fill);
    surfaceMeshes(this.arena, geometry);
    barriers(this.arena);
    this.padMeshes = pads.map(pad => makePad(this.arena, pad));
    this.cars = [makeCar(color), makeCar(0xe65d30, true)];
    this.ball = makeBall();
    this.arena.add(...this.cars.map(car => car.root), this.ball);
    this.shadows = [contactShadow(this.arena, 3.7), contactShadow(this.arena, 3.7), contactShadow(this.arena, 2.8)];
    this.ring = mesh(this.arena, new T.RingGeometry(.92, 1.04, 32), new T.MeshBasicMaterial({
      color: 0xb9e8ff, transparent: true, opacity: .35, side: T.DoubleSide, depthWrite: false,
    }));
    this.ring.rotation.x = -Math.PI / 2;

    this.lobby = new T.Scene();
    this.lobby.environment = environment.texture;
    this.lobby.environmentIntensity = .84;
    this.lobby.fog = new T.FogExp2(0x132339, .011);
    const backdrop = sky();
    backdrop.rotation.y = Math.PI;
    this.lobby.add(backdrop);
    this.lobby.add(new T.HemisphereLight(0xbfdbff, 0x3e4b66, 2.1));
    for (const [color, power, pos] of [[0xdce9ff, 3.1, [-5, 12, 9]], [0x4ab9fc, 4, [-9, 5, -8]], [0xffaf7a, 2.35, [7, 5, -5]]]) {
      const lamp = new T.DirectionalLight(color, power);
      lamp.position.set(...pos);
      this.lobby.add(lamp);
    }
    this.showcase = makeCar(color);
    this.showcase.root.position.y = 1.235;
    this.lobby.add(this.showcase.root);
    const stage = metal(0x233d55, .50, .64);
    mesh(this.lobby, new T.CylinderGeometry(21, 21, .5, 96), stage, 0, -.33, 0);
    mesh(this.lobby, new T.CylinderGeometry(5.3, 5.55, .22, 96), metal(0x223447, .25), 0, -.11, 0);
    for (const [size, c, thickness] of [[5.28, 0x67ccfa, .035], [5.82, 0x486d87, .016], [7.2, 0x355876, .015], [12.4, 0x3d6682, .012]]) {
      mesh(this.lobby, new T.TorusGeometry(size, thickness, 5, 112), light(c, .67), 0, -.012, 0).rotation.x = -Math.PI / 2;
    }
    const displayShadow = contactShadow(this.lobby, 3.35);
    displayShadow.position.y = .016;
    displayShadow.scale.y = 1.24;
    displayShadow.material.uniforms.opacity.value = .88;
    for (let k = 0; k < 24; k++) {
      const a = k * Math.PI / 12;
      box(this.lobby, .028, .009, .23, metal(0x7297aa, .42), Math.sin(a) * 5.56, -.035, Math.cos(a) * 5.56, 0).rotation.y = a;
    }

    this.camera = new T.PerspectiveCamera(57, 1, .14, 1100);
    this.menuCamera = new T.PerspectiveCamera(39, 1, .1, 1100);
    this.camHeading = v(0, 0, 1);
    this.camPosition = v(0, 0, 0);
    this.camLook = v(0, 0, 0);
    this.kickoffCount = 0;
    this.time = 0;
    this.width = 0;
    this.height = 0;
  }

  setPaint(color) {
    this.cars[0].paint.color.set(color);
    this.showcase.paint.color.set(color);
  }

  render(dt, match, ballCam, frozen) {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    const resized = width !== this.width || height !== this.height;
    if (frozen && this.frozen && !resized) return;
    this.frozen = frozen;
    if (frozen) dt = 0;
    if (resized) {
      this.width = width;
      this.height = height;
      this.renderer.setSize(width, height, false);
      for (const camera of [this.camera, this.menuCamera]) {
        camera.aspect = width / Math.max(1, height);
        camera.updateProjectionMatrix();
      }
    }
    this.time += dt;
    if (!match) {
      const angle = .62 + Math.sin(this.time * .26) * .17;
      this.menuCamera.position.set(Math.sin(angle) * 13.9, 5.15, Math.cos(angle) * 13.9);
      this.menuCamera.lookAt(0, .88, 0);
      const short = width <= 650;
      this.menuCamera.setViewOffset(width, height, width * (short ? 0 : -.205), short ? height * .21 : .08 * height, width, height);
      this.renderer.render(this.lobby, this.menuCamera);
      this.kickoffCount = 0;
      return;
    }
    match.cars.forEach((car, i) => {
      const model = this.cars[i];
      model.root.position.copy(car.body.translation());
      model.root.quaternion.copy(car.rotation);
      model.animate(dt, car.speed, car.steer, car.boosting, this.time);
    });
    this.ball.position.copy(match.ball.translation());
    this.ball.quaternion.copy(match.ball.rotation());
    const bodies = [...this.cars.map(car => car.root), this.ball];
    this.shadows.forEach((shadow, i) => {
      const p = bodies[i].position;
      shadow.visible = Math.abs(p.x) < 35.8 && Math.abs(p.z) < 55.8;
      shadow.position.set(p.x, .03, p.z);
      shadow.material.uniforms.opacity.value = .65 / (1 + p.y * .32);
    });
    this.ring.position.set(this.ball.position.x, .045, this.ball.position.z);
    this.ring.visible = Math.abs(this.ball.position.x) < 35.5 && Math.abs(this.ball.position.z) < 55.5;
    this.padMeshes.forEach(({ glow, core }, i) => {
      glow.visible = core.visible = !match.pads[i].cooldown;
      core.rotation.y = this.time * 2;
      if (match.pads[i].big) core.position.y = .77 + Math.sin(this.time * 3 + i) * .17;
    });
    this.updateCamera(dt, match, ballCam);
    this.renderer.render(this.arena, this.camera);
  }

  updateCamera(dt, match, ballCam) {
    const car = match.cars[0];
    const p = this.cars[0].root.position;
    const snap = this.kickoffCount !== match.kickoffCount;
    this.kickoffCount = match.kickoffCount;
    const horizontal = car.forward.clone().setY(0);
    const toBall = this.ball.position.clone().sub(p);
    if (ballCam && toBall.clone().setY(0).lengthSq() > 5) horizontal.copy(toBall).setY(0);
    if (horizontal.lengthSq() > .028) {
      const a = Math.atan2(this.camHeading.x, this.camHeading.z);
      const b = Math.atan2(horizontal.x, horizontal.z);
      const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
      const angle = a + delta * (snap ? 1 : 1 - Math.exp(-dt * (ballCam ? 4.3 : 7)));
      this.camHeading.set(Math.sin(angle), 0, Math.cos(angle));
    }

    const anchor = p.clone().addScaledVector(car.up, .24);
    const desired = anchor.clone().addScaledVector(this.camHeading, -12.4 - Math.max(0, car.speed - 27) * .035)
      .addScaledVector(worldUp, 5.15);
    const look = anchor.clone().addScaledVector(this.camHeading, 7.4).addScaledVector(worldUp, 1.05);
    if (ballCam) look.y += T.MathUtils.clamp(toBall.y * .46, -3.2, 6.2);
    if (snap) {
      this.camPosition.copy(desired);
      this.camLook.copy(look);
    }
    this.camPosition.lerp(desired, 1 - Math.exp(-dt * 9.5));
    this.camLook.lerp(look, 1 - Math.exp(-dt * 8.5));

    const offset = this.camPosition.clone().sub(anchor);
    const distance = offset.length();
    const direction = offset.normalize();
    // Clip the smoothed path. Extra radial probes keep the near plane inside the field.
    let allowed = distance;
    const right = v(0, 0, 0).crossVectors(direction, worldUp).normalize();
    const vertical = v(0, 0, 0).crossVectors(right, direction).normalize();
    for (const origin of [anchor, anchor.clone().addScaledVector(right, .24),
      anchor.clone().addScaledVector(right, -.24), anchor.clone().addScaledVector(vertical, .22),
      anchor.clone().addScaledVector(vertical, -.22)]) {
      const hit = match.ray(origin, direction, distance + .35);
      if (hit) allowed = Math.min(allowed, Math.max(.22, hit.timeOfImpact - .38));
    }
    if (allowed < distance) this.camPosition.copy(anchor).addScaledVector(direction, allowed);
    this.camera.position.copy(this.camPosition);
    this.camera.lookAt(this.camLook);
    const fov = 57 + (car.boosting ? 3.5 : 0);
    this.camera.fov = T.MathUtils.lerp(this.camera.fov, fov, 1 - Math.exp(-dt * 6));
    this.camera.updateProjectionMatrix();
  }
}
