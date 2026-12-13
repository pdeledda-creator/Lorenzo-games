import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { field, ballRadius, goalTeam, makePads, arenaMesh } from '../src/arena.js';
import { initializePhysics, Match, stepTime } from '../src/physics.js';

before(initializePhysics);

function withMatch(run, difficulty = 0) {
  const match = new Match(difficulty);
  try { run(match); } finally { match.dispose(); }
}

function advance(match, count, input = {}) {
  for (let i = 0; i < count; i++) match.step(input);
}

test('la mesh contiene raccordi e le ricariche mantengono le posizioni della 0.9', () => {
  const geometry = arenaMesh();
  assert.deepEqual([2 * field.x, 2 * field.z], [108, 160]);
  assert.ok(geometry.parts.includes('ramp'));
  assert.ok(geometry.parts.includes('upper'));
  assert.equal(geometry.parts.length * 3, geometry.indices.length);
  assert.equal(makePads().length, 34);
  assert.equal(makePads().filter(p => p.big).length, 6);
  assert.ok(makePads().some(p => p.x === -36 && p.z === 38 * 1.30));
});

test('macchine e pallone restano sopra il pavimento', () => withMatch(match => {
  match.botControls = () => ({});
  advance(match, 180);
  assert.ok(match.cars.every(car => car.body.translation().y > 1.15));
  assert.ok(Math.abs(match.ball.translation().y - ballRadius) < .06);
}));

test('le auto accelerano, entrano nella porta e restano contenute dalla rete', () => withMatch(match => {
  match.botControls = () => ({});
  const car = match.cars[0];
  car.body.setTranslation({ x: 5, y: 1.25, z: field.z - 17 }, true);
  advance(match, 440, { throttle: 1 });
  const position = car.body.translation();
  assert.ok(position.z > field.z + 4, 'l’auto entra tutta nella porta');
  assert.ok(position.z < field.z + field.goalDepth, 'il fondo della porta ferma l’auto');
  assert.ok(position.y > 1.15, 'il pavimento continua dentro la porta');
}));

test('la carrozzeria passa dal pavimento alla parete e al soffitto, poi si stacca', () => withMatch(match => {
  const car = match.cars[0];
  car.body.setTranslation({ x: field.x - 24, y: 1.26, z: 13 }, true);
  car.body.setLinvel({ x: 29, y: 0, z: 0 }, true);
  car.forward.set(1, 0, 0);
  let rodeWall = false, rodeRoof = false, dropped = false;
  for (let i = 0; i < 360; i++) {
    match.step({ throttle: 1, boost: i < 125 });
    const p = car.body.translation();
    rodeWall ||= car.grounded && p.y > 9 && p.y < 17 && car.up.x < -.88;
    rodeRoof ||= car.grounded && p.y > field.height - 1.6 && car.up.y < -.9;
    dropped ||= rodeRoof && !car.grounded && p.y < field.height - 3;
  }
  assert.ok(rodeWall && rodeRoof && dropped);
}));

test('il pallone risale un raccordo, raggiunge il raccordo superiore e resta contenuto', () => withMatch(match => {
  match.botControls = () => ({});
  match.ball.setTranslation({ x: field.x - 17, y: 2.12, z: 11 }, true);
  match.ball.setLinvel({ x: 53, y: 0, z: 0 }, true);
  let maximum = 0;
  for (let i = 0; i < 450; i++) {
    match.step();
    const p = match.ball.translation();
    maximum = Math.max(maximum, p.y);
    assert.ok(p.x < field.x - ballRadius + .15);
    assert.ok(p.y < field.height - ballRadius + .24 && p.y > ballRadius - .22);
  }
  assert.ok(maximum > field.height - field.ramp + 2);
}));

test('i raggi della telecamera rilevano pareti, curve, soffitto e fondo della porta', () => withMatch(match => {
  const cases = [
    [new Vector3(field.x - 4, 12, 0), new Vector3(1, 0, 0), 4],
    [new Vector3(field.x - 4.2, 2, 0), new Vector3(1, 0, 0), 1.47],
    [new Vector3(0, 20, 0), new Vector3(0, 1, 0), 6],
    [new Vector3(0, 3, field.z - 2), new Vector3(0, 0, 1), 14],
  ];
  for (const [origin, direction, expected] of cases) {
    const hit = match.ray(origin, direction, 25);
    assert.ok(hit && Math.abs(hit.timeOfImpact - expected) < .15);
  }
}));

test('salto, doppio salto, flip laterale e Air Roll', () => withMatch(match => {
  const car = match.cars[0];
  advance(match, 20);
  match.step({ jump: true });
  assert.equal(car.jumps, 1);
  assert.ok(car.body.linvel().y > 10);
  advance(match, 24);
  match.step({ jump: true, steer: 1, roll: true });
  assert.equal(car.jumps, 2);
  assert.ok(car.flip && car.roll > 0 && car.body.linvel().x > 14);
  advance(match, 4);
  match.step({ jump: true });
  assert.equal(car.jumps, 2);
  advance(match, 290);
  assert.equal(car.jumps, 0);
  match.step({ jump: true });
  advance(match, 32);
  const oldVelocity = car.body.linvel().y;
  match.step({ jump: true });
  assert.ok(car.jumps === 2 && car.flip === null && car.body.linvel().y > oldVelocity + 2);
}));

test('il secondo salto sposta l’auto a sinistra e a destra anche se la freccia viene rilasciata', () => withMatch(match => {
  match.botControls = () => ({});
  for (const steer of [1, -1]) {
    match.kickoff();
    const car = match.cars[0];
    advance(match, 20);
    match.step({ jump: true });
    advance(match, 24);
    match.step({ jump: true, flipDirection: { steer, throttle: 0 } });
    assert.ok(car.flip && car.body.linvel().x * steer > 17);
    assert.ok(Math.abs(car.body.linvel().z) < .1);
  }
}));

test('le auto accelerano da 38 senza turbo e possono superare il vecchio limite di 62', () => withMatch(match => {
  match.botControls = () => ({});
  const car = match.cars[0];
  car.body.setTranslation({ x: -18, y: 1.24, z: -35 }, true);
  car.body.setLinvel({ x: 0, y: 0, z: 38 }, true);
  advance(match, 35, { throttle: 1 });
  assert.ok(car.speed > 38.3);
  car.body.setLinvel({ x: 0, y: 0, z: 62 }, true);
  advance(match, 34, { throttle: 1, boost: true });
  assert.ok(car.speed > 67 && car.speed <= 68);
}));

test('tutti i bot usano il turbo al primo ingaggio con una progressione regolare', () => {
  let previousTouch = Infinity, previousBoostTicks = 0;
  for (let difficulty = 0; difficulty < 5; difficulty++) {
    withMatch(match => {
      let ticks = 0, boostTicks = 0;
      while (!match.stats[1].touches && ticks < 320) {
        match.step();
        ticks++;
        if (match.cars[1].boosting) boostTicks++;
      }
      assert.ok(match.stats[1].touches);
      assert.ok(ticks < previousTouch && boostTicks > previousBoostTicks);
      if (Number.isFinite(previousTouch)) assert.ok(previousTouch - ticks < 46);
      previousTouch = ticks;
      previousBoostTicks = boostTicks;
    }, difficulty);
  }
});

test('il turbo si consuma e una ricarica grande riempie il serbatoio', () => withMatch(match => {
  const car = match.cars[0];
  car.body.setTranslation({ x: -8, y: 1.24, z: -35 }, true);
  const initial = car.boost;
  advance(match, 30, { boost: true, throttle: 1 });
  assert.ok(car.boost < initial - 6);
  const pad = match.pads.find(p => p.big && p.z === 0);
  car.body.setTranslation({ x: pad.x, y: 1.25, z: pad.z }, true);
  match.step();
  assert.equal(car.boost, 100);
  assert.ok(pad.cooldown > 9);
}));

test('le auto collidono tra loro e i contatti con il pallone assegnano due punti', () => withMatch(match => {
  match.botControls = () => ({ throttle: 1 });
  const [car, cpu] = match.cars;
  car.body.setTranslation({ x: 7, y: 1.25, z: -6 }, true);
  cpu.body.setTranslation({ x: 7, y: 1.25, z: 6 }, true);
  advance(match, 120, { throttle: 1 });
  assert.ok(car.body.translation().z < cpu.body.translation().z - 2);
  assert.ok(Math.abs(car.body.linvel().z) < 3);
  match.kickoff();
  match.botControls = () => ({});
  car.body.setTranslation({ x: 0, y: 1.25, z: -8 }, true);
  advance(match, 78, { throttle: 1, boost: true });
  assert.ok(match.stats[0].touches >= 1);
  assert.ok(match.stats[0].pts >= 2 && match.ball.linvel().z > 4);
}));

test('dopo tre minuti in parità entra in vigore il golden gol', () => withMatch(match => {
  assert.equal(match.clock, 180);
  advance(match, 20);
  match.ticks = Math.round(180 / stepTime) - 1;
  match.step();
  assert.equal(match.clock, 0);
  assert.ok(!match.finished && match.overtime);
  match.lastTouch = 0;
  match.ball.setTranslation({ x: 0, y: 3, z: field.z + ballRadius + .4 }, true);
  match.step();
  assert.deepEqual(match.score, [1, 0]);
  assert.ok(match.finished);
  assert.equal(match.stats[0].pts, 100);
  assert.equal(match.scoringTeam, 0);
  assert.deepEqual(match.playerAward, { kind: 'goals', points: 100 });
}));

test('la porta ampliata lascia passare il pallone vicino al nuovo palo e sotto la traversa', () => withMatch(match => {
  assert.deepEqual([2 * field.goalWidth, field.goalHeight], [34, 13]);
  const x = field.goalWidth - ballRadius - .3, y = field.goalHeight - ballRadius - .4;
  const z = field.z + ballRadius + .1;
  assert.equal(goalTeam({ x, y, z }), 0);
  assert.equal(goalTeam({ x: field.goalWidth - ballRadius + .2, y, z }), null);
  assert.equal(goalTeam({ x, y: field.goalHeight - ballRadius + .2, z }), null);
  const direction = new Vector3(0, 0, 1);
  const opening = match.ray(new Vector3(field.goalWidth - .5, field.goalHeight - .5, field.z - 1), direction, 20);
  assert.ok(opening && Math.abs(opening.timeOfImpact - 13) < .15);
  const crossbar = match.ray(new Vector3(field.goalWidth - .5, field.goalHeight + .5, field.z - 1), direction, 20);
  assert.ok(crossbar && Math.abs(crossbar.timeOfImpact - 1) < .15);
}));

test('il timer chiude con una squadra avanti, e l’autogol non aggiunge punti prestazione', () => withMatch(match => {
  assert.equal(goalTeam({ x: 0, y: 3, z: field.z + .1 }), null);
  assert.equal(goalTeam({ x: field.goalWidth, y: 3, z: field.z + 3 }), null);
  match.lastTouch = 1;
  match.ball.setTranslation({ x: 0, y: 3, z: field.z + ballRadius + .4 }, true);
  match.step();
  assert.deepEqual(match.score, [1, 0]);
  assert.deepEqual(match.stats.map(s => s.pts), [0, 0]);
  advance(match, 205);
  assert.equal(match.kickoffCount, 2);
  advance(match, 20);
  match.ticks = Math.round(180 / stepTime) - 1;
  match.step();
  assert.ok(match.finished);
}));

test('a 0:00 l’azione continua in aria e il primo contatto col pavimento chiude la partita', () => withMatch(match => {
  match.score[0] = 1;
  match.ticks = Math.round(180 / stepTime) - 1;
  match.ball.setTranslation({ x: 0, y: 7, z: 0 }, true);
  advance(match, 20, { throttle: 1 });
  assert.equal(match.clock, 0);
  assert.ok(!match.finished && !match.overtime);
  assert.ok(match.cars[0].speed > 0);
  advance(match, 180);
  assert.ok(match.finished);
}));

test('un gol a 0:00 conta e porta ai supplementari se pareggia il risultato', () => withMatch(match => {
  match.score[1] = 1;
  match.ticks = Math.round(180 / stepTime) - 1;
  match.ball.setTranslation({ x: 0, y: 5, z: field.z + ballRadius - .5 }, true);
  match.ball.setLinvel({ x: 0, y: 0, z: 24 }, true);
  advance(match, 8);
  assert.deepEqual(match.score, [1, 1]);
  assert.ok(match.overtime && !match.finished);
  advance(match, 205);
  match.ball.setTranslation({ x: 0, y: 5, z: field.z + ballRadius + .5 }, true);
  match.step();
  assert.ok(match.finished);
}));

test('il raccordo della porta ferma la palla e lascia libera l’apertura', () => withMatch(match => {
  const z = field.z - 1.5;
  const direction = new Vector3(1, 0, 0);
  const panel = match.ray(new Vector3(field.goalWidth - 3, 1, z), direction, 5);
  assert.ok(panel && Math.abs(panel.timeOfImpact - 3) < .02);
  const open = match.ray(new Vector3(field.goalWidth - 3, 6, z), direction, 5);
  assert.equal(open, null);
}));

test('la sterzata raggiunge il comando gradualmente e ritorna al centro', () => withMatch(match => {
  const car = match.cars[0];
  match.step({ steer: 1 });
  assert.ok(car.steer > 0 && car.steer < .2);
  advance(match, 20, { steer: 1 });
  assert.ok(car.steer > .9);
  match.step();
  assert.ok(car.steer > .7 && car.steer < .9);
  advance(match, 27);
  assert.ok(car.steer < .04);
}));

test('PRO frena dalla parte sbagliata, aggira la palla e riduce gli autogol', () => withMatch(match => {
  const pro = match.cars[1];
  match.ball.setTranslation({ x: 0, y: ballRadius, z: 51 }, true);
  pro.body.setTranslation({ x: 0, y: 1.24, z: 43 }, true);
  pro.body.setLinvel({ x: 0, y: 0, z: 21 }, true);
  pro.speed = 21;
  pro.forward.set(0, 0, 1);
  assert.ok(match.botControls().throttle < 0);
  let covered = false;
  for (let i = 0; i < 620; i++) {
    match.step();
    covered ||= pro.body.translation().z > match.ball.translation().z + 2;
  }
  assert.ok(covered);
  assert.equal(match.score[0], 0);
  assert.ok(match.ball.translation().z < 51);
}, 2));

test('PRO intercetta un tiro tra la palla e la propria porta e lo respinge', () => withMatch(match => {
  const pro = match.cars[1];
  match.ball.setTranslation({ x: 0, y: ballRadius, z: 43 }, true);
  match.ball.setLinvel({ x: 0, y: 0, z: 25 }, true);
  pro.body.setTranslation({ x: 0, y: 1.24, z: 64 }, true);
  advance(match, 120);
  assert.ok(match.stats[1].touches > 0);
  assert.ok(match.ball.linvel().z < 0);
  assert.equal(match.score[0], 0);
}, 2));

test('una parata personale genera l’avviso da 50 punti', () => withMatch(match => {
  match.ball.setTranslation({ x: 0, y: 3, z: -30 }, true);
  match.ball.setLinvel({ x: 18, y: 0, z: 2 }, true);
  match.shot = 1;
  match.recordTouch(0, true);
  assert.equal(match.stats[0].saves, 1);
  assert.deepEqual(match.playerAward, { kind: 'saves', points: 50 });
}));

test('un tiro respinto vicino alla porta vale 75 punti come parata epica', () => withMatch(match => {
  match.ball.setTranslation({ x: 0, y: 3, z: -field.z + 8 }, true);
  match.ball.setLinvel({ x: 18, y: 0, z: 2 }, true);
  match.shot = 1;
  match.recordTouch(0, true);
  assert.equal(match.stats[0].saves, 1);
  assert.equal(match.stats[0].pts, 77);
  assert.deepEqual(match.playerAward, { kind: 'saves', points: 75 });
}));

test('il turbo in aria aumenta la quota dopo il salto e consuma carburante', () => {
  const heights = [];
  for (const boost of [false, true]) {
    withMatch(match => {
      match.botControls = () => ({});
      const car = match.cars[0];
      match.step({ jump: true });
      advance(match, 96, { boost });
      heights.push(car.body.translation().y);
      if (boost) {
        assert.ok(!car.grounded && car.pitch > .5 && car.body.linvel().y > 9);
        assert.ok(car.boost < 10);
        car.boost = 0;
        const speed = car.body.linvel().y;
        advance(match, 8, { boost: true });
        assert.ok(car.body.linvel().y < speed);
      }
    });
  }
  assert.ok(heights[1] > heights[0] + 5);
});

test('il drift aumenta la scivolata laterale e rilascia l’aderenza gradualmente', () => {
  const slips = [];
  for (const drift of [false, true]) {
    withMatch(match => {
      match.botControls = () => ({});
      const car = match.cars[0];
      car.body.setLinvel({ x: 0, y: 0, z: 24 }, true);
      advance(match, 58, { steer: 1, throttle: 1, drift });
      const side = new Vector3().crossVectors(car.up, car.forward);
      slips.push(Math.abs(side.dot(car.body.linvel())));
      if (drift) {
        assert.ok(car.driftBlend > .9);
        match.step({ steer: 1, throttle: 1 });
        assert.ok(car.driftBlend > .7 && car.driftBlend < 1);
        advance(match, 38, { throttle: 1 });
        assert.ok(car.driftBlend < .03);
      }
    });
  }
  assert.ok(slips[1] > slips[0] * 2);
});
