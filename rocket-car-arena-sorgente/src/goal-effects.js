export const goalEffects = [
  { id: 'nebula', level: 1, name: 'Nebulosa', description: 'Un’onda stellare azzurra e viola.', colors: [0x33bcff, 0x9c63ff, 0xcdf9ff] },
  { id: 'abyss', level: 5, name: 'Onda abissale', description: 'Getti turchesi e bolle che salgono.', colors: [0x04c3af, 0x33eff9, 0xd9fff3] },
  { id: 'digital', level: 12, name: 'Impulso digitale', description: 'Un ottagono di luce e frammenti arancioni.', colors: [0xff702b, 0xffc847, 0xfff0a8] },
  { id: 'singularity', level: 22, name: 'Buco nero', description: 'Un vortice viola che richiama le scintille.', colors: [0x6838ff, 0xe94aff, 0xfcd8ff] },
  { id: 'solar', level: 35, name: 'Corona solare', description: 'Due corone dorate si aprono tra le scintille.', colors: [0xff4b26, 0xffa631, 0xffecad] },
];

export function unlockedGoalEffects(level) {
  return goalEffects.filter(effect => effect.level <= level);
}

export function equippedGoalEffect(id, level) {
  return unlockedGoalEffects(level).find(effect => effect.id === id) ?? null;
}
