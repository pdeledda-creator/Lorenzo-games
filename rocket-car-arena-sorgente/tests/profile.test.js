import { equippedCar } from '../src/car-catalog.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyMatchResult, levelInfo, parseProfile, readProfile } from '../src/profile.js';
import { equippedGoalEffect, goalEffects, unlockedGoalEffects } from '../src/goal-effects.js';
import { defaultKeys, readBindings } from '../src/input.js';

test('la Alpha 1.10 recupera integralmente un profilo valido della 0.9', () => {
  const legacy = { name:'Pilota 09', avatar:'🤖', banner:'#213aab', title:'Pilota rookie',
    color:'#fff123', xp:4000, wins:10, losses:1, goals:31, saves:5 };
  assert.deepEqual(readProfile({ getItem: key => key === 'rca-profile' ? JSON.stringify(legacy) : null }), legacy);
  assert.equal(readProfile({ getItem: () => 'oops' }).xp, 0);
  assert.throws(() => parseProfile('null'));
});

test('le soglie di esperienza sono progressive e il livello si ferma a 100', () => {
  assert.deepEqual(levelInfo(0), { level: 1, xp: 0, required: 500 });
  assert.deepEqual(levelInfo(1999), { level: 4, xp: 499, required: 500 });
  assert.deepEqual(levelInfo(2000), { level: 5, xp: 0, required: 1000 });
  assert.deepEqual(levelInfo(7000), { level: 10, xp: 0, required: 2500 });
  assert.equal(levelInfo(1_000_000_000).level, 100);
});

test('vittoria e sconfitta assegnano XP e conservano i contatori separati', () => {
  const profile = parseProfile('{}');
  const stats = { goals: 2, saves: 1, pts: 520 };
  const win = applyMatchResult(profile, [2,0], stats);
  const lose = applyMatchResult(win.profile, [0,1], { goals: 0, saves: 1, pts: 50 });
  assert.equal(win.xp, 400);
  assert.equal(lose.xp, 150);
  assert.equal(lose.profile.xp, 550);
  assert.equal(lose.profile.wins, 1);
  assert.equal(lose.profile.losses, 1);
  assert.equal(lose.profile.goals, 2);
  assert.equal(lose.profile.saves, 2);
  assert.equal(profile.xp, 0);
});

test('i comandi personalizzati restano univoci', () => {
  const storage = data => ({ getItem: () => JSON.stringify(data) });
  assert.deepEqual(readBindings(storage({ ...defaultKeys, jump: 'KeyJ' })).jump, 'KeyJ');
  assert.deepEqual(readBindings(storage({ ...defaultKeys, jump: defaultKeys.boost })), defaultKeys);
});

test('le esplosioni si sbloccano al livello previsto e il profilo conserva solo la scelta valida', () => {
  for (const effect of goalEffects) {
    assert.ok(unlockedGoalEffects(effect.level).includes(effect));
    assert.ok(!unlockedGoalEffects(effect.level - 1).includes(effect));
  }
  assert.equal(equippedGoalEffect(undefined, 1), null);
  assert.equal(equippedGoalEffect('abyss', 4), null);
  assert.equal(equippedGoalEffect('abyss', 5).id, 'abyss');
  assert.equal(parseProfile('{"xp":2000,"goalEffect":"abyss"}').goalEffect, 'abyss');
  assert.equal(parseProfile('{"xp":1999,"goalEffect":"abyss"}').goalEffect, undefined);
  assert.equal(parseProfile('{"xp":2000,"goalEffect":"unknown"}').goalEffect, undefined);
});

test('Vortex si equipaggia dal livello 5 e la scelta valida si salva', () => {
  assert.equal(equippedCar('vortex', 4).id, 'thunder');
  assert.equal(equippedCar('vortex', 5).id, 'vortex');
  assert.equal(parseProfile('{"xp":1999,"car":"vortex"}').car, undefined);
  assert.equal(parseProfile('{"xp":2000,"car":"vortex"}').car, 'vortex');
});

test('aggiunge Drift ai comandi salvati senza sovrascrivere il tasto C già assegnato', () => {
  const { drift, ...old } = defaultKeys;
  const migrated = readBindings({ getItem: () => JSON.stringify({ ...old, jump: 'KeyC' }) });
  assert.equal(migrated.jump, 'KeyC');
  assert.equal(migrated.drift, 'KeyV');
});
