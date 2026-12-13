import { installTouchControls } from './touch.js';
import { carCatalog, equippedCar } from './car-catalog.js';
import { arenaMesh, makePads } from './arena.js';
import { initializePhysics, Match, regulationSeconds, stepTime } from './physics.js';
import { GameView } from './scene.js';
import { applyMatchResult, avatars, levelInfo, parseProfile, profileKey, readProfile, titles } from './profile.js';
import { goalEffects, equippedGoalEffect, unlockedGoalEffects } from './goal-effects.js';
import { defaultKeys, keyNames, labelForKey, readBindings } from './input.js';

const $ = id => document.getElementById(id);
const panel = $('panel'), panelBody = $('panel-body');
const pausePanel = $('pause-panel');
const board = $('scoreboard');
const held = new Set();
const geometry = arenaMesh();
const difficultyNames = ['STARTER', 'ROOKIE', 'PRO', 'ELITE', 'GOD'];
const formatNumber = new Intl.NumberFormat('it-IT');
let profile = readProfile(localStorage);
let keys = readBindings(localStorage);
let view, match, bindAction, difficulty = 0, boost = false, pendingJump = null;
let ballCam = false, lastKickoff = 0, showBoard = false, finished = false, paused = false;
let accumulator = 0;
let previewEffect, seenGoals = 0;
let lastAward, awardRemaining = 0;
const mobilePortrait = matchMedia('(any-pointer: coarse) and (orientation: portrait)');
let waitingForLandscape = false;

function canPlay() {
  return Boolean(match && !paused && !waitingForLandscape && !finished && !match.finished);
}

const touch = installTouchControls($('touch-steering'), $('touch-roll'), canPlay);

function updateOrientation() {
  const wait = Boolean(match && !finished && !match.finished && mobilePortrait.matches);
  if (wait !== waitingForLandscape) {
    waitingForLandscape = wait;
    held.clear();
    touch.reset();
    pendingJump = null;
    boost = false;
    accumulator = 0;
  }
  $('rotate-phone').hidden = !wait || paused;
  $('match-ui').inert = wait;
}

mobilePortrait.addEventListener('change', updateOrientation);

function saveProfile() {
  localStorage.setItem(profileKey, JSON.stringify(profile));
}

function saveBindings() {
  localStorage.setItem('rca-keys', JSON.stringify(keys));
}

function currentCar() {
  return equippedCar(profile.car, levelInfo(profile.xp).level);
}

function showCar(car) {
  view.selectShowcase(car.id, profile.color);
  $('showcase-car').textContent = car.name.toUpperCase();
  $('showcase-status').textContent = car.id === currentCar().id ? 'AUTO EQUIPAGGIATA' : 'ANTEPRIMA AUTO';
}

function refreshProfile() {
  const { level, xp, required } = levelInfo(profile.xp);
  $('badge-avatar').textContent = profile.avatar;
  $('badge-avatar').style.background = profile.banner;
  $('badge-name').textContent = profile.name;
  $('badge-title').textContent = profile.title;
  $('level').textContent = 'LIVELLO ' + level;
  $('xp').textContent = required ? formatNumber.format(xp) + ' / ' + formatNumber.format(required) + ' XP' : 'LIVELLO MASSIMO';
  $('progress').value = required ? xp / required * 100 : 100;
  showCar(currentCar());
}

function refreshGuide() {
  const k = action => labelForKey(keys[action]);
  $('control-guide').replaceChildren(
    document.createTextNode([k('forward'), k('reverse'), k('left'), k('right')].join(' ') + ' Guida · ' + k('boost') + ' Turbo'),
    document.createElement('br'),
    document.createTextNode(k('jump') + ' Salto · ' + k('roll') + ' Air Roll · ' + k('drift') + ' Drift'),
    document.createElement('br'),
    document.createTextNode('Flip · direzione + secondo salto · Turbo per volare'),
    document.createElement('br'),
    document.createTextNode(k('camera') + ' Visuale · ' + k('board') + ' Statistiche · ' + k('pause') + ' Pausa'),
  );
}

function launch() {
  if (!view) return;
  match?.dispose();
  match = new Match(difficulty, geometry);
  view.kickoffCount = 0;
  seenGoals = 0;
  lastAward = null;
  awardRemaining = 0;
  view.goalBurst.stop();
  view.selectPlayerCar(currentCar().id, profile.color);
  lastKickoff = match.kickoffCount;
  ballCam = boost = showBoard = finished = paused = false;
  pendingJump = null;
  held.clear();
  touch.reset();
  accumulator = 0;
  if (panel.open) panel.close();
  if (pausePanel.open) pausePanel.close();
  document.activeElement?.blur();
  $('lobby').hidden = true;
  $('match-ui').hidden = false;
  $('match-ui').removeAttribute('data-ended');
  board.hidden = true;
  $('result-actions').hidden = true;
  $('scoreboard-title').textContent = 'TABELLONE';
  $('mvp').textContent = '';
  $('scoreboard-hint').textContent = 'Premi ' + labelForKey(keys.board) + ' per chiudere.';
  refreshGuide();
  updateOrientation();
  updateHud();
}

function lobby() {
  match?.dispose();
  match = null;
  view.goalBurst.stop();
  paused = false;
  held.clear();
  touch.reset();
  if (pausePanel.open) pausePanel.close();
  $('match-ui').hidden = true;
  $('lobby').hidden = false;
  board.hidden = true;
  updateOrientation();
  refreshProfile();
}

function togglePause() {
  if (!match || finished || match.finished) return;
  paused = !paused;
  held.clear();
  touch.reset();
  pendingJump = null;
  accumulator = 0;
  if (paused) pausePanel.showModal();
  else {
    pausePanel.close();
    document.activeElement?.blur();
  }
  updateOrientation();
}

function updateHud() {
  const seconds = Math.ceil(match.clock);
  $('clock').textContent = seconds ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : match.overtime ? 'OT' : '0:00';
  $('blue-score').textContent = match.score[0];
  $('orange-score').textContent = match.score[1];
  const amount = Math.round(match.cars[0].boost);
  $('boost-count').textContent = amount;
  $('boost-meter').value = amount;
  $('camera-mode').textContent = ballCam ? 'BALL CAM' : 'CAR CAM';
  $('touch-camera').setAttribute('aria-pressed', String(ballCam));
  $('touch-board').setAttribute('aria-pressed', String(showBoard));
  $('touch-boost').setAttribute('aria-pressed', String(boost));
  const award = awardRemaining > 0 && (lastAward.kind === 'goals' || !match.notice) ? lastAward : null;
  const label = award ? (award.kind === 'goals' ? 'GOL' : award.points === 75 ? 'PARATA EPICA' : 'PARATA') : match.notice;
  const points = award ? '+' + award.points : '';
  const notice = $('notice');
  notice.hidden = !label;
  notice.dataset.award = award?.kind ?? '';
  if ($('notice-label').textContent !== label) $('notice-label').textContent = label;
  if ($('notice-points').textContent !== points) $('notice-points').textContent = points;
  $('notice-points').hidden = !award;
}

function drawBoard() {
  for (const [i, stats] of match.stats.entries()) {
    const values = [i === 0 ? profile.name + ' · ' + currentCar().name : 'CPU · Inferno',
      stats.pts, stats.goals, stats.saves, stats.shots, stats.touches];
    $('team-' + i).replaceChildren(...values.map(value => {
      const td = document.createElement('td');
      td.textContent = value;
      return td;
    }));
  }
}

function finish() {
  finished = true;
  touch.reset();
  $('match-ui').setAttribute('data-ended', '');
  const result = applyMatchResult(profile, match.score, match.stats[0]);
  const previousLevel = levelInfo(profile.xp).level;
  profile = result.profile;
  const newEffects = unlockedGoalEffects(levelInfo(profile.xp).level).filter(effect => effect.level > previousLevel);
  try {
    saveProfile();
  } catch {
    $('scoreboard-hint').textContent = 'Salvataggio locale non disponibile.';
  }
  $('scoreboard-title').textContent = result.win ? 'VITTORIA' : 'SCONFITTA';
  const [player, cpu] = match.stats;
  $('mvp').textContent = player.pts === cpu.pts ? 'MVP A PARI MERITO' :
    '★ MVP · ' + (player.pts > cpu.pts ? profile.name : 'CPU');
  const warning = $('scoreboard-hint').textContent.startsWith('Salvataggio') ? ' · Salvataggio locale non disponibile' : '';
  $('scoreboard-hint').textContent = match.score.join(' – ') + ' · +' + result.xp + ' XP' + warning;
  const unlocks = newEffects.map(effect => effect.name).join(', ');
  if (unlocks) $('scoreboard-hint').textContent += ' · Esplosioni sbloccate: ' + unlocks;
  $('result-actions').hidden = false;
  showBoard = true;
  board.hidden = false;
  drawBoard();
}

function settings() {
  panelBody.innerHTML = '<p class="note">Seleziona un comando e premi il nuovo tasto. Se è già assegnato, i due comandi si scambiano.</p>' +
    '<div class="key-grid"></div><p id="key-status" class="note" role="status"></p><button id="reset-keys">Ripristina i comandi</button>';
  const grid = panelBody.querySelector('.key-grid');
  for (const [action, name] of Object.entries(keyNames)) {
    const title = document.createElement('span');
    const button = document.createElement('button');
    title.textContent = name;
    button.textContent = labelForKey(keys[action]);
    button.setAttribute('aria-label', name + ' · ' + button.textContent);
    button.onclick = () => {
      bindAction = action;
      $('key-status').textContent = 'Premi un tasto per «' + name + '».';
    };
    grid.append(title, button);
  }
  $('reset-keys').onclick = () => {
    keys = { ...defaultKeys };
    saveBindings();
    bindAction = null;
    settings();
  };
}

function startGoalPreview(effect) {
  previewEffect = effect;
  panel.close();
  $('lobby').hidden = true;
  $('goal-preview-title').textContent = effect.name;
  $('goal-preview-description').textContent = effect.description;
  $('goal-preview').hidden = false;
  $('replay-goal-effect').focus();
  view.goalBurst.start(effect);
}

function closeGoalPreview() {
  previewEffect = null;
  $('goal-preview').hidden = true;
  $('lobby').hidden = false;
  view.goalBurst.stop();
  openPanel('rewards');
}

function rewardsPanel() {
  const { level } = levelInfo(profile.xp);
  const equipped = equippedGoalEffect(profile.goalEffect, level);
  panelBody.innerHTML = '<h3>Esplosioni gol</h3><p class="note">Guarda le anteprime e scegli se equipaggiare un effetto.</p>' +
    '<button id="no-goal-effect"></button><div class="goal-rewards"></div>' +
    '<h3>Titoli giocatore</h3><ul class="reward-list"></ul>';
  const none = $('no-goal-effect');
  none.textContent = equipped ? 'Nessuna esplosione' : 'Nessuna esplosione · selezionata';
  none.setAttribute('aria-pressed', String(!equipped));
  none.onclick = () => {
    delete profile.goalEffect;
    saveProfile();
    rewardsPanel();
    $('no-goal-effect').focus();
  };
  const grid = panelBody.querySelector('.goal-rewards');
  const list = panelBody.querySelector('ul');

  for (const effect of goalEffects) {
    const row = document.createElement('article');
    row.className = 'goal-reward';
    const details = document.createElement('div');
    const name = document.createElement('strong');
    const status = document.createElement('small');
    name.textContent = effect.name;
    status.textContent = effect === equipped ? 'Equipaggiata' :
      effect.level <= level ? 'Disponibile' : 'Si sblocca al livello ' + effect.level;
    details.append(name, status);

    const actions = document.createElement('div');
    actions.className = 'goal-reward-actions';
    const preview = document.createElement('button');
    preview.textContent = 'Anteprima';
    preview.setAttribute('aria-label', 'Anteprima di ' + effect.name);
    preview.onclick = () => startGoalPreview(effect);
    actions.append(preview);

    if (effect.level <= level && effect !== equipped) {
      const equip = document.createElement('button');
      equip.textContent = 'Equipaggia';
      equip.setAttribute('aria-label', 'Equipaggia ' + effect.name);
      equip.onclick = () => {
        profile.goalEffect = effect.id;
        saveProfile();
        rewardsPanel();
        panelBody.querySelector('[aria-label="Anteprima di ' + effect.name + '"]').focus();
      };
      actions.append(equip);
    }
    row.append(details, actions);
    grid.append(row);
  }
  for (const [required, title] of titles) {
    const item = document.createElement('li');
    item.textContent = (required <= level ? '✓ ' : '🔒 ') + 'Livello ' + required + ' · ' + title;
    list.append(item);
  }
}

function garagePanel(previewId) {
  panelBody.innerHTML = '<label>Auto <select id="garage-car" aria-label="Auto"></select></label>' +
    '<p class="note" id="garage-car-status" aria-live="polite"></p><button id="equip-car" class="primary">Equipaggia</button>' +
    '<label>Vernice <input id="paint" type="color"></label>';
  const select = $('garage-car');
  const equip = $('equip-car');
  const level = levelInfo(profile.xp).level;
  for (const car of carCatalog) select.add(new Option(car.name, car.id));
  select.value = carCatalog.some(car => car.id === previewId) ? previewId : currentCar().id;
  const selection = () => carCatalog.find(car => car.id === select.value);
  const refreshSelection = () => {
    const car = selection();
    const equipped = car === currentCar();
    const locked = level < car.level;
    $('garage-car-status').textContent = equipped ? 'Equipaggiata' :
      locked ? 'Si sblocca al livello ' + car.level : 'Disponibile';
    equip.disabled = equipped || locked;
    showCar(car);
  };
  select.onchange = refreshSelection;
  equip.onclick = () => {
    const car = selection();
    if (level < car.level) return;
    profile.car = car.id;
    saveProfile();
    refreshSelection();
    select.focus();
  };
  $('paint').value = profile.color;
  $('paint').oninput = () => {
    profile.color = $('paint').value;
    view.selectShowcase(selection().id, profile.color);
    saveProfile();
  };
  refreshSelection();
}

function openPanel(section, previewId) {
  const names = { play: 'GIOCA', garage: 'GARAGE', workshop: 'OFFICINA', inventory: 'INVENTARIO',
    profile: 'PROFILO', rewards: 'RICOMPENSE', settings: 'IMPOSTAZIONI' };
  $('panel-title').textContent = names[section];
  panel.dataset.section = section;
  if (section === 'play') {
    panelBody.innerHTML = `<p>1v1 contro il computer · ${regulationSeconds / 60} minuti</p><label>Difficoltà <select id="difficulty"></select></label>` +
      '<button class="primary" id="start-match">Inizia partita</button>';
    for (const [index, name] of difficultyNames.entries()) $('difficulty').add(new Option(name, index));
    $('difficulty').selectedIndex = difficulty;
    $('start-match').onclick = () => {
      difficulty = $('difficulty').selectedIndex;
      launch();
    };
  }
  if (section === 'garage') garagePanel(previewId);
  if (section === 'workshop') panelBody.innerHTML = '<p class="note">L’assemblaggio dell’auto speciale arriverà in un aggiornamento successivo.</p>';
  if (section === 'inventory') panelBody.innerHTML = '<p class="note">La raccolta dei pezzi arriverà con l’Officina.</p>';
  if (section === 'profile') profilePanel();
  if (section === 'rewards') rewardsPanel();
  if (section === 'settings') settings();
  panel.showModal();
}

function profilePanel() {
  panelBody.innerHTML = '<form id="profile-form"><label>Nickname<input id="nickname" maxlength="24"></label>' +
    '<label>Avatar<select id="avatar"></select></label><label>Colore banner<input id="banner" type="color"></label>' +
    '<label>Titolo<select id="title"></select></label><p id="career" class="note"></p>' +
    '<button class="primary" type="submit">Salva profilo</button></form>' +
    '<div class="actions"><button id="export-profile">Esporta JSON</button>' +
    '<button id="import-profile">Importa JSON</button><input id="profile-file" type="file" accept=".json,application/json" hidden></div>' +
    '<p id="profile-status" role="status" class="note"></p>';
  $('nickname').value = profile.name;
  $('banner').value = profile.banner;
  for (const avatar of avatars) $('avatar').add(new Option(avatar, avatar));
  $('avatar').value = profile.avatar;
  for (const [level, title] of titles) {
    if (level <= levelInfo(profile.xp).level) $('title').add(new Option(title, title));
  }
  $('title').value = profile.title;
  $('career').textContent = [profile.wins + ' vittorie', profile.losses + ' sconfitte',
    profile.goals + ' gol', profile.saves + ' parate'].join(' · ');
  $('profile-form').onsubmit = event => {
    event.preventDefault();
    profile = { ...profile, name: $('nickname').value.trim() || 'RocketPlayer', avatar: $('avatar').value,
      banner: $('banner').value, title: $('title').value };
    saveProfile();
    refreshProfile();
    panel.close();
  };
  $('export-profile').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.download = 'rca-profile.json';
    anchor.href = url;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  $('import-profile').onclick = () => $('profile-file').click();
  $('profile-file').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const incoming = parseProfile(await file.text());
      if (!confirm('Sostituire il profilo attuale con «' + incoming.name + '»?')) return;
      profile = incoming;
      saveProfile();
      refreshProfile();

      profilePanel();
      $('profile-status').textContent = 'Profilo importato.';
    } catch {
      $('profile-status').textContent = 'Impossibile importare il profilo. Seleziona un file JSON valido.';
    }
  };
}

$('play').onclick = () => openPanel('play');
for (const button of document.querySelectorAll('[data-panel]')) button.onclick = () => openPanel(button.dataset.panel);
$('close-panel').onclick = () => panel.close();
panel.addEventListener('close', () => {
  bindAction = null;
  if (panel.dataset.section === 'garage' && !panel.open) showCar(currentCar());
});
$('pause').onclick = togglePause;
$('rotate-lobby').onclick = lobby;
$('resume').onclick = togglePause;
pausePanel.addEventListener('cancel', event => { event.preventDefault(); togglePause(); });
$('leave').onclick = lobby;
$('back').onclick = lobby;
$('again').onclick = launch;
$('close-goal-preview').onclick = closeGoalPreview;
$('replay-goal-effect').onclick = () => view.goalBurst.start(previewEffect);

function driveDirection() {
  const pressed = action => Number(held.has(keys[action]));
  return {
    throttle: pressed('forward') - pressed('reverse') || touch.throttle,
    steer: pressed('left') - pressed('right') || touch.steer,
  };
}

function matchAction(action) {
  if (!canPlay()) return;
  if (action === 'board') {
    showBoard = !showBoard;
    board.hidden = !showBoard;
    if (showBoard) drawBoard();
  }
  if (action === 'camera') ballCam = !ballCam;
  if (action === 'jump' && match.goalDelay <= 0) pendingJump = driveDirection();
  if (action === 'boost' && match.goalDelay <= 0) boost = !boost;
  updateHud();
}

for (const action of ['board', 'camera', 'jump', 'boost']) {
  const button = $('touch-' + action);
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    matchAction(action);
  });
  button.onclick = event => { if (event.detail === 0) matchAction(action); };
}

addEventListener('keydown', event => {
  if (panel.open && bindAction) {
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat || !event.code || event.code === 'Unidentified') return;
    if (event.code === 'Escape') {
      bindAction = null;
      $('key-status').textContent = 'Modifica annullata.';
      return;
    }
    const previous = Object.keys(keys).find(action => keys[action] === event.code);
    if (previous) keys[previous] = keys[bindAction];
    keys[bindAction] = event.code;
    saveBindings();
    const label = keyNames[bindAction];
    bindAction = null;
    settings();
    $('key-status').textContent = label + ' · ' + labelForKey(event.code);
    return;
  }
  if (previewEffect && event.code === 'Escape') {
    event.preventDefault();
    closeGoalPreview();
    return;
  }
  if (!match || finished || match.finished || waitingForLandscape || !Object.values(keys).includes(event.code)) return;
  if (paused && event.code !== keys.pause) return;
  event.preventDefault();
  if (event.repeat) return;
  if (event.code === keys.pause) {
    togglePause();
    return;
  }
  held.add(event.code);
  const action = Object.keys(keys).find(name => keys[name] === event.code);
  matchAction(action);
});
addEventListener('keyup', event => held.delete(event.code));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && canPlay()) togglePause();
});
addEventListener('blur', () => {
  held.clear();
  touch.reset();
  if (canPlay()) togglePause();
});

let lastTime = performance.now();
let lastBoard = 0;
function frame(now) {
  const delta = Math.min(.10, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  if (match && !paused && !waitingForLandscape && !finished) {
    accumulator += delta;
    while (accumulator >= stepTime && !match.finished) {
      const car = match.cars[0];
      match.step({
        ...driveDirection(),
        roll: held.has(keys.roll) || touch.roll, drift: held.has(keys.drift) || touch.roll, jump: pendingJump !== null, flipDirection: pendingJump, boost,
      });
      if (car.boost <= 0) boost = false;
      pendingJump = null;
      accumulator -= stepTime;
      if (lastKickoff !== match.kickoffCount) {
        lastKickoff = match.kickoffCount;
        boost = false;
      }
    }
    awardRemaining = Math.max(0, awardRemaining - delta);
    if (match.playerAward && match.playerAward !== lastAward) {
      lastAward = match.playerAward;
      awardRemaining = lastAward.kind === 'goals' ? 1.55 : 1.25;
    }
    updateHud();
    const total = match.score[0] + match.score[1];
    if (total !== seenGoals) {
      seenGoals = total;
      const chosen = equippedGoalEffect(profile.goalEffect, levelInfo(profile.xp).level);
      if (match.scoringTeam === 0 && chosen) view.goalBurst.start(chosen, match.scoringTeam);
    }
    if (match.finished && !view.goalBurst.active && awardRemaining === 0) finish();
    else if (showBoard && now - lastBoard > 180) {
      drawBoard();
      lastBoard = now;
    }
  }
  const blend = paused || waitingForLandscape || match?.finished ? 1 : Math.min(1, accumulator / stepTime);
  view.render(delta, match, ballCam, paused || waitingForLandscape || finished, previewEffect, blend);
  requestAnimationFrame(frame);
}

try {
  await initializePhysics();
  view = new GameView($('scene'), geometry, makePads(), profile.color);
  refreshProfile();
  $('loading').hidden = true;
  const params = new URLSearchParams(location.search);
  if (params.has('garage')) openPanel('garage', params.get('garage'));
  else if (params.has('effetti')) openPanel('rewards');
  requestAnimationFrame(frame);
} catch (error) {
  console.error(error);
  $('loading').textContent = 'Impossibile avviare la scena 3D. Apri il gioco in un browser con WebGL 2 attivo.';
}
