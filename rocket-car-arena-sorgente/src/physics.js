import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3, Quaternion, Matrix4, MathUtils } from 'three';
import { arenaMesh, ballRadius, field, goalTeam, makePads } from './arena.js';

export const stepTime = 1 / 120;
const supportRadius = 1.24;
const up = new Vector3(0, 1, 0);
const vector = ({ x, y, z }) => new Vector3(x, y, z);
const clamp = MathUtils.clamp;
const blankStats = () => ({ pts: 0, goals: 0, saves: 0, shots: 0, touches: 0 });
const levels = [
  { power: .43, steer: 1.0, lead: 0, aim: 0, boost: false, jump: false },
  { power: .60, steer: 1.5, lead: .10, aim: 1, boost: false, jump: false },
  { power: .77, steer: 1.9, lead: .22, aim: 3, boost: true, jump: false },
  { power: .90, steer: 2.4, lead: .33, aim: 4, boost: true, jump: true },
  { power: 1, steer: 2.8, lead: .45, aim: 5, boost: true, jump: true },
];

export async function initializePhysics() {
  await RAPIER.init();
}

export class Match {
  constructor(difficulty, geometry = arenaMesh()) {
    this.difficulty = levels[difficulty] ?? levels[0];
    this.world = new RAPIER.World({ x: 0, y: -21, z: 0 });
    this.world.timestep = stepTime;
    this.world.numSolverIterations = 8;
    this.events = new RAPIER.EventQueue(true);
    this.shell = this.world.createCollider(
      RAPIER.ColliderDesc.trimesh(geometry.vertices, geometry.indices, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
        .setFriction(.18).setRestitution(.46),
    );
    this.cars = [0, 1].map(() => this.createCar());
    this.ball = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setLinearDamping(.11).setAngularDamping(.22),
    );
    this.ballCollider = this.world.createCollider(
      RAPIER.ColliderDesc.ball(ballRadius).setMass(24).setFriction(.5).setRestitution(.72)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      this.ball,
    );
    this.stats = [blankStats(), blankStats()];
    this.score = [0, 0];
    this.pads = makePads();
    this.clock = 300;
    this.ticks = 0;
    this.elapsed = 0;
    this.goalDelay = 0;
    this.notice = '';
    this.kickoff();
  }

  createCar() {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).lockRotations().setCanSleep(false),
    );
    const pieces = [[supportRadius, 0, 0, 90], [.75, .02, 1.47, 14], [.76, .02, -1.42, 16]];
    const colliders = pieces.map(([radius, y, z, mass]) => this.world.createCollider(
      RAPIER.ColliderDesc.ball(radius).setTranslation(0, y, z).setMass(mass)
        .setRestitution(.22).setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),
      body,
    ));
    return { body, handles: colliders.map(c => c.handle), up: up.clone(), forward: new Vector3(),
      rotation: new Quaternion(), boost: 33 };
  }

  kickoff() {
    this.cars.forEach((car, index) => {
      const sign = index === 0 ? 1 : -1;
      car.body.setTranslation({ x: 0, y: supportRadius + .025, z: -(field.z - 21) * sign }, true);
      car.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      car.forward.set(0, 0, sign);
      car.up.copy(up);
      car.rotation.setFromAxisAngle(up, index * Math.PI);
      car.body.setRotation(car.rotation, true);
      Object.assign(car, { boost: 33, boosting: false, jumps: 0, airborne: 0,
        grounded: true, detach: 0, ceiling: 0, flip: null, roll: 0, speed: 0, steer: 0 });
    });
    this.ball.setTranslation({ x: 0, y: ballRadius + .04, z: 0 }, true);
    this.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.ball.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.ball.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    this.lastTouch = null;
    this.lastTouchTime = -Infinity;
    this.shot = null;
    this.kickoffCount = (this.kickoffCount ?? 0) + 1;
  }

  ray(origin, direction, length) {
    return this.shell.castRayAndGetNormal(new RAPIER.Ray(origin, direction), length, false);
  }

  drive(car, controls) {
    const dt = stepTime;
    const position = vector(car.body.translation());
    const velocity = vector(car.body.linvel());
    const wasGrounded = car.grounded;
    car.detach = Math.max(0, car.detach - dt);
    const down = car.up.clone().negate();
    const base = this.ray(position, down, supportRadius + .43);
    car.grounded = !!base && !car.detach && (wasGrounded || velocity.dot(car.up) < 4);
    if (car.grounded) {
      // A forward probe rotates the driving frame before the chassis reaches the next ramp segment.
      const speed = velocity.dot(car.forward);
      const probe = down.clone().addScaledVector(car.forward, Math.sign(speed) * .46).normalize();
      const ahead = Math.abs(speed) > 5 && this.ray(position, probe, supportRadius + .43);
      const target = vector(base.normal);
      if (ahead && target.dot(ahead.normal) > .84) target.lerp(vector(ahead.normal), .72).normalize();
      if (car.up.dot(target) > .58) {
        const previous = car.up.clone();
        car.up.lerp(target, .62).normalize();
        const align = new Quaternion().setFromUnitVectors(previous, car.up);
        car.forward.applyQuaternion(align);
        velocity.applyQuaternion(align);
      } else {
        car.grounded = false;
      }
    }
    if (!car.grounded && !car.detach && velocity.y < 4) {
      const floor = this.ray(position, new Vector3(0, -1, 0), supportRadius + .10);
      if (floor && floor.normal.y > .65) {
        car.grounded = true;
        car.up.copy(vector(floor.normal));
      }
    }

    if (car.grounded && car.up.y < -.65) {
      car.ceiling += dt;
      if (car.ceiling > 1.35 || velocity.length() < 5) {
        car.grounded = false;
        car.detach = .8;
        velocity.addScaledVector(car.up, 4);
      }
    } else {
      car.ceiling = 0;
    }

    car.airborne = car.grounded ? 0 : car.airborne + dt;
    if (car.grounded) {
      car.jumps = 0;
      car.flip = null;
      car.roll = 0;
    } else {
      car.up.lerp(up, 1 - Math.exp(-dt * 1.6)).normalize();
      // Recover safely if the old ceiling frame was exactly upside down.
      if (car.up.y < -.99) car.up.addScaledVector(car.forward, .025).normalize();
    }

    const steer = controls.steer ?? 0;
    const throttle = controls.throttle ?? 0;
    const reverse = velocity.dot(car.forward) < -1.5 ? -1 : 1;
    car.forward.applyAxisAngle(car.up, steer * (car.grounded ? 1.92 * reverse : .93) * dt);
    const heading = car.forward.clone().addScaledVector(car.up, -car.forward.dot(car.up));
    if (heading.lengthSq() < 1e-5) heading.copy(vector(car.body.linvel()).projectOnPlane(car.up));
    if (heading.lengthSq() < 1e-5) heading.set(0, 0, 1).projectOnPlane(car.up);
    if (heading.lengthSq() < 1e-5) heading.set(1, 0, 0);
    car.forward.copy(heading.normalize());
    const right = new Vector3().crossVectors(car.up, car.forward).normalize();

    if (car.grounded) {
      velocity.addScaledVector(right, -velocity.dot(right) * (1 - Math.exp(-dt * 11)));
      const gap = Math.max(0, (base?.timeOfImpact ?? supportRadius) - supportRadius);
      velocity.addScaledVector(car.up, -velocity.dot(car.up) - .42 - gap * 12);
      const elevation = vector(this.world.gravity).dot(car.up);
      velocity.addScaledVector(car.up, -elevation * dt);
      const forwardSpeed = velocity.dot(car.forward);
      const acceleration = throttle * forwardSpeed < 0 ? 41 : 29;
      velocity.addScaledVector(car.forward, throttle * acceleration * dt);
      velocity.addScaledVector(car.forward, -forwardSpeed * (1 - Math.exp(-dt * (throttle ? .82 : 1.9))));
    }

    if (controls.jump && (car.grounded || (car.jumps === 1 && car.airborne < 1.45))) {
      if (car.grounded) {
        velocity.addScaledVector(car.up, 12 - velocity.dot(car.up));
        car.jumps = 1;
      } else {
        const direction = right.clone().multiplyScalar(steer).addScaledVector(car.forward, throttle);
        if (direction.lengthSq() > .01) {
          direction.normalize();
          velocity.addScaledVector(direction, 19);
          velocity.addScaledVector(car.up, Math.max(0, 3.5 - velocity.dot(car.up)));
          car.flip = { axis: new Vector3().crossVectors(car.up, direction).normalize(), age: 0 };
        } else {
          velocity.addScaledVector(car.up, 9.5 - velocity.dot(car.up));
        }
        car.jumps = 2;
      }
      car.grounded = false;
      car.detach = .17;
    }
    car.boosting = !!controls.boost && car.boost > 0;
    if (car.boosting) {
      car.boost = Math.max(0, car.boost - dt * 30);
      velocity.addScaledVector(car.forward, dt * 40);
    }

    velocity.clampLength(0, 56);
    car.speed = velocity.dot(car.forward);
    car.steer = steer;
    if (!car.grounded && controls.roll) car.roll += dt * 5.2;
    if (car.flip) {
      car.flip.age += dt;
      if (car.flip.age >= .52) car.flip = null;
    }
    car.rotation.setFromRotationMatrix(new Matrix4().makeBasis(right, car.up, car.forward));
    if (car.flip) car.rotation.premultiply(new Quaternion().setFromAxisAngle(car.flip.axis, car.flip.age / .52 * Math.PI * 2));
    if (car.roll) car.rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), car.roll));
    car.body.setRotation(car.rotation, true);
    car.body.setLinvel(velocity, true);

    if (wasGrounded || car.grounded) {
      for (const pad of this.pads) {
        if (!pad.cooldown && car.boost < 100 && position.y < 2.75 &&
            Math.hypot(pad.x - position.x, pad.z - position.z) < (pad.big ? 2.5 : 1.7)) {
          car.boost = pad.big ? 100 : Math.min(100, car.boost + 12);
          pad.cooldown = pad.big ? 10 : 4;
        }
      }
    }
  }

  botControls() {
    const bot = this.cars[1], level = this.difficulty;
    const position = vector(bot.body.translation());
    const ball = vector(this.ball.translation());
    const intercept = ball.clone().addScaledVector(vector(this.ball.linvel()), level.lead);
    intercept.x = clamp(intercept.x, -field.x + 5, field.x - 5);
    intercept.z = clamp(intercept.z, -field.z - 4, field.z + 4);
    if (position.distanceTo(ball) > 9) intercept.z += level.aim;
    const error = Math.atan2(intercept.x - position.x, intercept.z - position.z) - Math.atan2(bot.forward.x, bot.forward.z);
    const turn = Math.atan2(Math.sin(error), Math.cos(error));
    return {
      steer: clamp(turn * level.steer, -1, 1),
      throttle: level.power * (Math.abs(turn) > 1.25 ? .45 : 1),
      boost: level.boost && Math.abs(turn) < .20 && position.distanceTo(ball) > 15,
      jump: level.jump && bot.grounded && ball.y > 4 && position.distanceTo(ball) < 8,
    };
  }

  onTarget(team, velocity, position) {
    const sign = team === 0 ? 1 : -1;
    if (velocity.z * sign < 4) return false;
    const t = (field.z * sign - position.z) / velocity.z;
    if (t <= 0 || t > 3.5) return false;
    const x = position.x + velocity.x * t;
    const y = Math.max(ballRadius, position.y + velocity.y * t - 10.5 * t * t);
    return Math.abs(x) < field.goalWidth - ballRadius && y + ballRadius < field.goalHeight;
  }

  recordTouch(team, before) {
    if (this.lastTouch === team && this.elapsed - this.lastTouchTime < .35) return;
    this.lastTouch = team;
    this.lastTouchTime = this.elapsed;
    const stats = this.stats[team];
    stats.touches++;
    stats.pts += 2;
    const velocity = this.ball.linvel(), position = this.ball.translation();
    if (this.shot !== null && this.shot !== team && before && !this.onTarget(this.shot, velocity, position)) {
      stats.saves++;
      stats.pts += 50;
      this.shot = null;
    }
    if (this.shot !== team && this.onTarget(team, velocity, position)) {
      stats.shots++;
      stats.pts += 10;
      this.shot = team;
    }
  }

  step(controls = {}) {
    if (this.finished) return;
    if (this.goalDelay > 0) {
      this.goalDelay -= stepTime;
      if (this.goalDelay <= 0) {
        this.kickoff();
        this.notice = '';
      }
      return;
    }
    this.elapsed = ++this.ticks * stepTime;
    this.clock = Math.max(0, 300 - this.elapsed);
    if (this.clock === 0 && this.score[0] !== this.score[1]) {
      this.finished = true;
      return;
    }
    for (const pad of this.pads) pad.cooldown = Math.max(0, pad.cooldown - stepTime);
    const before = this.shot !== null && this.onTarget(this.shot, this.ball.linvel(), this.ball.translation());
    this.drive(this.cars[0], controls);
    this.drive(this.cars[1], this.botControls());
    this.world.step(this.events);
    this.events.drainCollisionEvents((a, b, started) => {
      if (!started || (a !== this.ballCollider.handle && b !== this.ballCollider.handle)) return;
      const other = a === this.ballCollider.handle ? b : a;
      const team = this.cars.findIndex(car => car.handles.includes(other));
      if (team >= 0) this.recordTouch(team, before);
    });
    const team = goalTeam(this.ball.translation());
    if (team !== null) {
      this.score[team]++;
      this.scoringTeam = team;
      if (this.lastTouch === team) {
        this.stats[team].goals++;
        this.stats[team].pts += 100;
      }
      this.notice = team === 0 ? 'GOL!' : 'GOL AVVERSARIO';
      this.goalDelay = 1.65;
      if (this.clock === 0) this.finished = true;
    }
  }

  dispose() {
    this.events.free();
    this.world.free();
  }
}
