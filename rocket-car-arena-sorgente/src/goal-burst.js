import * as T from 'three';
import { field } from './arena.js';

const duration = 1.24;
const particleCount = 128;
const tau = Math.PI * 2;

function glowMaterial(color) {
  return new T.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false,
    side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false });
}

export class GoalBurst {
  constructor(scene) {
    this.root = new T.Group();
    scene.add(this.root);
    this.rings = Array.from({ length: 3 }, (_, i) => {
      const ring = new T.Mesh(new T.RingGeometry(.94 - .019 * i, 1, 72), glowMaterial(0xffffff));
      this.root.add(ring);
      return ring;
    });
    this.digitalRing = new T.RingGeometry(.925, 1, 8);
    this.roundRing = this.rings[0].geometry;
    this.cloud = new T.Mesh(new T.PlaneGeometry(22, 18), new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      uniforms: { progress: { value: 0 }, opacity: { value: 0 }, tint: { value: new T.Color() },
        inner: { value: new T.Color() }, whirl: { value: 0 } },
      vertexShader: `
        varying vec2 uvCloud;
        void main() {
          uvCloud = uv * 2. - 1.;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec2 uvCloud;
        uniform float progress, opacity, whirl;
        uniform vec3 tint, inner;
        void main() {
          vec2 pos = uvCloud;
          float r = length(pos);
          float angle = atan(pos.y, pos.x);
          float ripple = sin(angle * 3. - r * 21. + progress * 8.) * .62
            + sin(angle * 7. + r * 14. - progress * 3.) * .28;
          float threads = pow(.5 + .5 * sin(r * 37. + ripple * 2. + sin(angle * 5.) - progress * 8.), 4.);
          float outer = 1. - smoothstep(.5 + progress * .38, .92 + progress * .07, r);
          float innerMask = mix(1. - .44 * smoothstep(.08, .5, r), smoothstep(.15,.43,r), whirl);
          vec3 color = mix(inner, tint, smoothstep(.14,.74,r + ripple * .14));
          gl_FragColor = vec4(color, opacity * outer * innerMask * (.12 + threads * .39));
          #include <colorspace_fragment>
        }`,
    }));
    this.cloud.position.z = .14;
    this.root.add(this.cloud);
    this.core = new T.Mesh(new T.SphereGeometry(1, 32, 20), new T.MeshBasicMaterial({
      color: 0x0b021b, transparent: true, depthWrite: false, toneMapped: false,
    }));
    this.root.add(this.core);
    const geometry = new T.BufferGeometry();
    this.positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    this.positionAttribute = new T.BufferAttribute(this.positions, 3).setUsage(T.DynamicDrawUsage);
    this.colorAttribute = new T.BufferAttribute(colors, 3);
    geometry.setAttribute('position', this.positionAttribute);
    geometry.setAttribute('color', this.colorAttribute);
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { opacity: { value: 0 }, square: { value: 0 }, size: { value: 138 } },
      vertexShader: `
        attribute vec3 color;
        varying vec3 tint;
        uniform float size;
        void main() {
          tint = color;
          vec4 view = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp(size / max(1., -view.z), 1.6, 22.);
        }`,
      fragmentShader: `
        varying vec3 tint;
        uniform float opacity;
        uniform float square;
        void main() {
          vec2 uv = abs(gl_PointCoord - .5) * 2.;
          float r = mix(length(uv), max(uv.x, uv.y), square);
          float alpha = 1. - smoothstep(.18, 1., r);
          gl_FragColor = vec4(tint, alpha * opacity);
          #include <colorspace_fragment>
        }`,
    });
    this.dust = new T.Points(geometry, material);
    this.dust.frustumCulled = false;
    this.root.add(this.dust);
    this.seeds = Array.from({ length: particleCount }, (_, i) => ({
      angle: i * 2.39996323,
      amplitude: .34 + .66 * ((i * 43) % 127) / 126,
      spread: ((i * 29) % 119) / 118,
      lift: ((i * 61) % 113) / 112,
    }));
    this.stop();
  }

  get active() {
    return this.root.visible;
  }

  stop() {
    this.root.visible = false;
  }

  start(effect, team = 0) {
    this.effect = effect.id;
    this.age = 0;
    const sign = team === 0 ? 1 : -1;
    this.root.position.set(0, 5.2, sign * (field.z + 1));
    this.root.rotation.y = sign > 0 ? Math.PI : 0;
    this.root.visible = true;
    const palette = effect.colors.map(value => new T.Color(value));
    this.rings.forEach((ring, i) => ring.material.color.copy(palette[i]));
    this.rings[0].geometry = this.effect === 'digital' ? this.digitalRing : this.roundRing;
    this.cloud.visible = ['nebula', 'singularity', 'solar'].includes(this.effect);
    this.cloud.material.uniforms.tint.value.copy(palette[1]);
    this.cloud.material.uniforms.inner.value.copy(palette[0]);
    this.cloud.material.uniforms.whirl.value = this.effect === 'singularity' ? 1 : 0;
    this.core.visible = this.effect === 'singularity';
    this.dust.material.uniforms.square.value = this.effect === 'digital' ? 1 : 0;
    this.dust.material.uniforms.size.value = this.effect === 'digital' ? 220 : this.effect === 'abyss' ? 177 : 148;
    for (let i = 0; i < particleCount; i++) {
      const color = palette[i % palette.length];
      this.colorAttribute.setXYZ(i, color.r, color.g, color.b);
    }
    this.colorAttribute.needsUpdate = true;
    this.update(0);
  }

  update(dt) {
    if (!this.active) return;
    this.age += dt;
    if (this.age >= duration) {
      this.stop();
      return;
    }
    const p = this.age / duration;
    const growth = 1 - (1 - p) ** 2.6;
    const fade = (1 - p) ** 1.1;
    const rise = Math.min(1, p * 13);
    const singularity = this.effect === 'singularity';
    const water = this.effect === 'abyss';
    const solar = this.effect === 'solar';
    const digital = this.effect === 'digital';
    const pulse = rise * fade;

    this.rings.forEach((ring, i) => {
      const radius = singularity ? (4.8 + i * .8) * (1 - p * .55) :
        (1.1 + (8.5 + i * 1.4) * growth) * (1 - .13 * i);
      ring.material.opacity = pulse * (water ? .43 : .86) * (1 - i * .24);
      ring.position.set(0, water ? -3.1 + i * 2.1 : i * .14, i * .62);
      ring.scale.set(radius, radius * (water ? .22 : singularity ? .53 : .76), 1);
      ring.rotation.set(water ? -.9 : singularity ? -.51 + i * .19 : i * .24,
        solar ? p * .75 : 0, digital ? Math.PI / 8 + p * i : singularity ? -.45 + p * 1.5 : p * i * .56);
    });
    this.cloud.material.uniforms.progress.value = p;
    this.cloud.material.uniforms.opacity.value = pulse * (solar ? .50 : .84);
    this.cloud.scale.setScalar(singularity ? 1 - .41 * p : .32 + .68 * growth);
    this.core.scale.setScalar((1.6 + rise * 2.15) * (1 - p * .77));
    this.core.material.opacity = pulse;
    this.dust.material.uniforms.opacity.value = pulse * .94;
    const spread = singularity ? (1 - p) * 9.5 : 1 + growth * 11;
    for (const [i, seed] of this.seeds.entries()) {
      const angle = seed.angle + (singularity ? p * (3 + seed.amplitude * 3) : p * seed.lift * .65);
      const radius = spread * seed.amplitude;
      const x = Math.cos(angle) * radius;
      const radialY = Math.sin(angle) * radius;
      const y = water ? -4.4 + (4 + 9 * seed.lift) * Math.sin(p * 2.5) + radialY * .30 :
        Math.max(-4.8, radialY * (singularity ? .63 : .75) - p * p * 2.3);
      const z = (seed.spread - .35) * (2 + 6.4 * growth);
      this.positionAttribute.setXYZ(i, x, y, z);
    }
    this.positionAttribute.needsUpdate = true;
  }
}
