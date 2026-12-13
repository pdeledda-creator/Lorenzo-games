import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3, Quaternion, Matrix4, MathUtils } from 'three';
import { arenaMesh, ballRadius, field, goalTeam, makePads } from './arena.js';

export const stepTime = 1 / 120;
export const regulationSeconds = 180;
const supportRadius = 1.24;
const up = new Vector3(0, 1, 0);
const localRight = new Vector3(1, 0, 0);
const localForward = new Vector3(0, 0, 1);
const vector = ({ x, y, z }) => new Vector3(x, y, z);
const clamp = MathUtils.clamp;
const blankStats = () => ({ pts: 0, goals: 0, saves: 0, shots: 0, touches: 0 });
const forwardAcceleration = 36;
const boostAcceleration = 50;
const maxCarSpeed = 68;
const levels = [
  { power: .65, steer: 1.35, lead: .04, aim: .5, burst: .17, recovery: .90, jumpHeight: 6.5, jumpReach: 3.8 },
  { power: .74, steer: 1.62, lead: .12, aim: 1.5, burst: .24, recovery: .75, jumpHeight: 5.9, jumpReach: 4.8 },
  { defend: true, power: .82, steer: 1.92, lead: .21, aim: 2.5, burst: .31, recovery: .60, jumpHeight: 5.3, jumpReach: 5.8 },
  { power: .91, steer: 2.23, lead: .31, aim: 3.75, burst: .39, recovery: .45, jumpHeight: 4.7, jumpReach: 6.9 },
  { power: 1, steer: 2.55, lead: .42, aim: 5, burst: .47, recovery: .32, jumpHeight: 4.1, jumpReach: 8 },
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
    this.previousBallPosition = new Vector3();
    this.previousBallRotation = new Quaternion();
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
    this.clock = regulationSeconds;
    this.overtime = false;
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
      rotation: new Quaternion(), previousPosition: new Vector3(), previousRotation: new Quaternion(), boost: 33 };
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
      car.previousPosition.copy(car.body.translation());
      car.previousRotation.copy(car.rotation);
      Object.assign(car, { boost: 33, boosting: false, jumps: 0, airborne: 0,
        grounded: true, detach: 0, ceiling: 0, flip: null, roll: 0, pitch: 0, driftBlend: 0, speed: 0, steer: 0 });
    });
    this.ball.setTranslation({ x: 0, y: ballRadius + .04, z: 0 }, true);
    this.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.ball.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.ball.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    this.previousBallPosition.copy(this.ball.translation());
    this.previousBallRotation.copy(this.ball.rotation());
    this.botBoostUntil = 0;
    this.botBoostReadyAt = this.elapsed;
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
      car.pitch = 0;
    } else {
      car.up.lerp(up, 1 - Math.exp(-dt * 1.6)).normalize();
      // Recover safely if the old ceiling frame was exactly upside down.
      if (car.up.y < -.99) car.up.addScaledVector(car.forward, .025).normalize();
    }

    const requestedSteer = controls.steer ?? 0;
    const steer = MathUtils.lerp(car.steer, requestedSteer, 1 - Math.exp(-dt * 16));
    const throttle = controls.throttle ?? 0;
    const forwardVelocity = velocity.dot(car.forward);
    const reverse = forwardVelocity < -1.5 ? -1 : 1;
    const drifting = controls.drift && car.grounded && car.up.y > .65 && Math.abs(forwardVelocity) > 5;
    car.driftBlend = car.grounded ? MathUtils.lerp(car.driftBlend, Number(Boolean(drifting)), 1 - Math.exp(-dt * 13)) : 0;
    const turnRate = car.grounded ? MathUtils.lerp(1.92, 2.60, car.driftBlend) * reverse : .93;
    car.forward.applyAxisAngle(car.up, steer * turnRate * dt);
    const heading = car.forward.clone().addScaledVector(car.up, -car.forward.dot(car.up));
    if (heading.lengthSq() < 1e-5) heading.copy(vector(car.body.linvel()).projectOnPlane(car.up));
    if (heading.lengthSq() < 1e-5) heading.set(0, 0, 1).projectOnPlane(car.up);
    if (heading.lengthSq() < 1e-5) heading.set(1, 0, 0);
    car.forward.copy(heading.normalize());
    const right = new Vector3().crossVectors(car.up, car.forward).normalize();

    if (car.grounded) {
      velocity.addScaledVector(right, -velocity.dot(right) * (1 - Math.exp(-dt * MathUtils.lerp(11, 2.6, car.driftBlend))));
      const gap = Math.max(0, (base?.timeOfImpact ?? supportRadius) - supportRadius);
      velocity.addScaledVector(car.up, -velocity.dot(car.up) - .42 - gap * 12);
      const elevation = vector(this.world.gravity).dot(car.up);
      velocity.addScaledVector(car.up, -elevation * dt);
      const forwardSpeed = velocity.dot(car.forward);
      const acceleration = throttle * forwardSpeed < 0 ? 41 : forwardAcceleration;
      velocity.addScaledVector(car.forward, throttle * acceleration * dt);
      velocity.addScaledVector(car.forward, -forwardSpeed * (1 - Math.exp(-dt * (throttle ? .82 : 1.9))));
    }

    if (controls.jump && (car.grounded || (car.jumps === 1 && car.airborne < 1.45))) {
      if (car.grounded) {
        velocity.addScaledVector(car.up, 12 - velocity.dot(car.up));
        car.jumps = 1;
      } else {
        const input = controls.flipDirection ?? { steer: requestedSteer, throttle };
        const direction = right.clone().multiplyScalar(input.steer).addScaledVector(car.forward, input.throttle);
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
    if (!car.grounded) {
      const targetPitch = Math.abs(throttle) > .15 ? throttle * 1.04 : car.boosting ? .62 : 0;
      car.pitch = MathUtils.lerp(car.pitch, targetPitch, 1 - Math.exp(-dt * 9));
    }
    car.steer = steer;
    if (!car.grounded && controls.roll) car.roll += dt * 5.2;
    if (car.flip) {
      car.flip.age += dt;
      if (car.flip.age >= .52) car.flip = null;
    }
    car.rotation.setFromRotationMatrix(new Matrix4().makeBasis(right, car.up, car.forward));
    if (car.pitch) car.rotation.multiply(new Quaternion().setFromAxisAngle(localRight, -car.pitch));
    if (car.flip) car.rotation.premultiply(new Quaternion().setFromAxisAngle(car.flip.axis, car.flip.age / .52 * Math.PI * 2));
    if (car.roll) car.rotation.multiply(new Quaternion().setFromAxisAngle(localForward, car.roll));
    if (car.boosting) {
      car.boost = Math.max(0, car.boost - dt * 30);
      const thrust = car.grounded ? car.forward : localForward.clone().applyQuaternion(car.rotation);
      velocity.addScaledVector(thrust, dt * boostAcceleration);
    }
    velocity.clampLength(0, maxCarSpeed);
    car.speed = velocity.dot(car.forward);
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

  defensiveTarget(position, ball, velocity) {
    const incoming = velocity.z > 3 && ball.z + velocity.z * .65 > 19;
    if (ball.z < 12 && !incoming) return null;

    const goal = new Vector3(0, 0, field.z);
    const predicted = ball.clone().addScaledVector(velocity, incoming ? .23 : .12).setY(0);
    predicted.x = clamp(predicted.x, -field.x + 5, field.x - 5);
    predicted.z = Math.min(predicted.z, field.z - 1);
    const goalSide = goal.clone().sub(predicted).normalize();
    const relative = position.clone().setY(0).sub(ball.clone().setY(0));
    const onGoalSide = relative.dot(goalSide) > 2.8;
    const lateral = new Vector3(goalSide.z, 0, -goalSide.x);
    if (onGoalSide) {
      // Aim through the ball away from goal, and hold the line against an incoming shot.
      const offset = incoming ? .9 : -.55;
      return predicted.addScaledVector(goalSide, offset);
    }

    const target = predicted.addScaledVector(goalSide, 9);
    if (relative.length() < 24 && relative.dot(goalSide) < 1) {
      const alongSide = relative.dot(lateral);
      const side = Math.abs(alongSide) > 1 ? Math.sign(alongSide) : (ball.x > 0 ? 1 : -1);
      target.addScaledVector(lateral, side * 12);
      if (Math.abs(alongSide) < 7) target.z = Math.min(target.z, position.z + 4);
    }
    target.x = clamp(target.x, -field.x + 5, field.x - 5);
    target.z = Math.min(target.z, field.z - 3);
    return target;
  }

  botControls() {
    const bot = this.cars[1], level = this.difficulty;
    const position = vector(bot.body.translation());
    const ball = vector(this.ball.translation());
    const velocity = vector(this.ball.linvel());
    const defense = level.defend ? this.defensiveTarget(position, ball, velocity) : null;
    const intercept = defense ?? ball.clone().addScaledVector(velocity, level.lead);
    intercept.x = clamp(intercept.x, -field.x + 5, field.x - 5);
    intercept.z = clamp(intercept.z, -field.z - 4, field.z + 4);
    const distance = position.distanceTo(ball);
    if (!defense && distance > 9) intercept.z += level.aim;
    const error = Math.atan2(intercept.x - position.x, intercept.z - position.z) - Math.atan2(bot.forward.x, bot.forward.z);
    const turn = Math.atan2(Math.sin(error), Math.cos(error));
    const turning = Math.abs(turn);
    const farSide = position.z < ball.z - 2;
    const brakingDistance = Math.max(12, 6 + Math.max(0, bot.speed) ** 2 / 85);
    const unsafeApproach = defense && farSide && distance < brakingDistance && bot.forward.z > .1;
    const canBoost = !defense && bot.grounded && bot.boost > 0 && Math.abs(turn) < .24 &&
      distance > 15 && bot.speed < maxCarSpeed - 4;
    if (canBoost && this.elapsed >= this.botBoostReadyAt) {
      this.botBoostUntil = this.elapsed + level.burst;
      this.botBoostReadyAt = this.botBoostUntil + level.recovery;
    }
    const approach = defense ? clamp(position.distanceTo(intercept) / 9, .18, 1) : 1;
    let throttle = level.power * (turning > 1.25 ? .45 : 1) * approach;
    if (defense && turning > .9) throttle *= .40;
    if (unsafeApproach && bot.speed > 5) throttle = -1;
    return {
      steer: clamp(turn * level.steer, -1, 1),
      throttle,
      boost: canBoost && this.elapsed < this.botBoostUntil,
      jump: !unsafeApproach && bot.grounded && ball.y > level.jumpHeight &&
        Math.hypot(ball.x - position.x, ball.z - position.z) < level.jumpReach,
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

  awardStat(team, kind, points) {
    this.stats[team][kind]++;
    this.stats[team].pts += points;
    if (team === 0) this.playerAward = { kind, points };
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
      const defendedGoalZ = team === 0 ? -field.z : field.z;
      const epic = Math.abs(position.z - defendedGoalZ) <= 14;
      this.awardStat(team, 'saves', epic ? 75 : 50);
      this.shot = null;
    }
    if (this.shot !== team && this.onTarget(team, velocity, position)) {
      stats.shots++;
      stats.pts += 10;
      this.shot = team;
    }
  }

  ballTouchesFloor() {
    let grounded = false;
    const low = this.ball.translation().y <= ballRadius + .002;
    this.world.contactPair(this.ballCollider, this.shell, (manifold, flipped) => {
      if (grounded || Math.abs(manifold.normal().y) < .98) return;
      for (let i = 0; i < manifold.numContacts(); i++) {
        const point = flipped ? manifold.localContactPoint1(i) : manifold.localContactPoint2(i);
        if (point && Math.abs(point.y) < .02 && (low || manifold.contactDist(i) <= 0)) {
          grounded = true;
          return;
        }
      }
    });
    return grounded;
  }

  endRegulation() {
    if (this.score[0] === this.score[1]) this.overtime = true;
    else this.finished = true;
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
    this.clock = Math.max(0, regulationSeconds - this.elapsed);

    for (const pad of this.pads) pad.cooldown = Math.max(0, pad.cooldown - stepTime);
    const before = this.shot !== null && this.onTarget(this.shot, this.ball.linvel(), this.ball.translation());
    for (const car of this.cars) {
      car.previousPosition.copy(car.body.translation());
      car.previousRotation.copy(car.rotation);
    }
    this.drive(this.cars[0], controls);
    this.drive(this.cars[1], this.botControls());
    this.previousBallPosition.copy(this.ball.translation());
    this.previousBallRotation.copy(this.ball.rotation());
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
        this.awardStat(team, 'goals', 100);
      }
      this.notice = team === 0 ? 'GOL!' : 'GOL AVVERSARIO';
      this.goalDelay = 1.65;
      if (this.overtime) this.finished = true;
      else if (this.clock === 0) this.endRegulation();
    } else if (this.clock === 0 && !this.overtime && this.ballTouchesFloor()) {
      this.endRegulation();
    }
  }

  dispose() {
    this.events.free();
    this.world.free();
  }
}
