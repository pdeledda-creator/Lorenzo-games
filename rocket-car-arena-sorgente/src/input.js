export const defaultKeys = {
  forward: 'ArrowUp', reverse: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
  boost: 'ShiftRight', jump: 'AltRight', roll: 'MetaRight', drift: 'KeyC', camera: 'KeyL', pause: 'Space', board: 'Tab',
};
export const keyNames = {
  forward: 'Accelera', reverse: 'Retromarcia', left: 'Sterza a sinistra', right: 'Sterza a destra',
  boost: 'Turbo (on/off)', jump: 'Salto / doppio salto', roll: 'Air Roll', drift: 'Drift', camera: 'Ball Cam / Car Cam',
  pause: 'Pausa', board: 'Tabellone',
};
const labels = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  ShiftRight: 'Shift dx', ShiftLeft: 'Shift sx', AltRight: 'Option dx', AltLeft: 'Option sx',
  MetaRight: 'Command dx', MetaLeft: 'Command sx', ControlRight: 'Ctrl dx', ControlLeft: 'Ctrl sx',
  Space: 'Spazio', Tab: 'Tab', Escape: 'Esc', Enter: 'Invio',
};
export const labelForKey = code => labels[code] ?? code.replace(/^Key|^Digit/, '');

export function readBindings(storage) {
  try {
    const parsed = JSON.parse(storage.getItem('rca-keys'));
    if (parsed && parsed.drift === undefined) {
      parsed.drift = ['KeyC', 'KeyV', 'KeyX', 'KeyZ', 'KeyG', 'KeyF', 'KeyH', 'KeyQ', 'KeyE', 'KeyR', 'KeyT']
        .find(code => !Object.values(parsed).includes(code));
    }
    if (parsed && Object.keys(defaultKeys).every(key => typeof parsed[key] === 'string' && parsed[key].length > 0) &&
        new Set(Object.keys(defaultKeys).map(key => parsed[key])).size === Object.keys(defaultKeys).length) {
      return Object.fromEntries(Object.keys(defaultKeys).map(key => [key, parsed[key]]));
    }
  } catch {
    // Invalid settings fall back to the original keyboard layout.
  }
  return { ...defaultKeys };
}
