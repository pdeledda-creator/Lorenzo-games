import { equippedCar } from './car-catalog.js';
import { equippedGoalEffect } from './goal-effects.js';

export const profileKey = 'rca-profile';
export const avatars = ['🐉', '🐺', '🤖', '🐆', '⚡'];
export const titles = [[1,'Esordiente'], [5,'Pilota rookie'], [10,'Attaccante'], [20,'Pilota esperto'],
  [30,'Rocket Warrior'], [40,'Maestro del turbo'], [50,'Arena Master'], [60,'Rocket Elite'],
  [70,'Dominatore'], [80,'Campione dell’arena'], [90,'Rocket Legend'], [100,'Rocket God']];
const thresholds = [[5,500], [10,1000], [20,2500], [30,4000], [40,6000], [50,8000],
  [60,10000], [70,12500], [80,15000], [90,20000], [99,25000], [100,50000]];
const defaults = { name:'RocketPlayer', avatar:'🐉', banner:'#253c69', title:'Esordiente',
  color:'#2c8fff', xp:0, wins:0, losses:0, goals:0, saves:0 };

export function levelInfo(xp) {
  let level = 1;
  for (; level < 100; level++) {
    const [, required] = thresholds.find(([end]) => level + 1 <= end);
    if (xp < required) return { level, xp, required };
    xp -= required;
  }
  return { level, xp, required: 0 };
}

export function parseProfile(value) {
  const data = JSON.parse(value);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Profilo JSON non valido');
  const profile = { ...defaults };
  for (const key of ['xp', 'wins', 'losses', 'goals', 'saves']) {
    if (Number.isSafeInteger(data[key]) && data[key] >= 0) profile[key] = data[key];
  }
  if (typeof data.name === 'string') profile.name = data.name.trim().slice(0, 24) || defaults.name;
  if (avatars.includes(data.avatar)) profile.avatar = data.avatar;
  for (const key of ['color', 'banner']) {
    if (typeof data[key] === 'string' && /^#[0-9a-f]{6}$/i.test(data[key])) profile[key] = data[key];
  }
  if (titles.some(([level, title]) => title === data.title && level <= levelInfo(profile.xp).level)) profile.title = data.title;
  const effect = equippedGoalEffect(data.goalEffect, levelInfo(profile.xp).level);
  if (effect) profile.goalEffect = effect.id;
  const car = equippedCar(data.car, levelInfo(profile.xp).level);
  if (data.car === car.id) profile.car = car.id;
  return profile;
}

export function readProfile(storage) {
  try {
    return parseProfile(storage.getItem(profileKey) ?? '{}');
  } catch {
    return { ...defaults };
  }
}

export function applyMatchResult(profile, score, stats) {
  const win = score[0] > score[1];
  const xp = win ? 400 : 150;
  return { win, xp, profile: { ...profile, xp: profile.xp + xp,
    wins: profile.wins + Number(win), losses: profile.losses + Number(!win),
    goals: profile.goals + stats.goals, saves: profile.saves + stats.saves } };
}
