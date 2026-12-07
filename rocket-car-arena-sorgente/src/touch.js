export function installTouchControls(joystick, rollButton, canPlay) {
  let pointer = null, rollPointer = null;
  const input = { throttle: 0, steer: 0, roll: false, reset };
  const stick = joystick.querySelector('.stick-thumb');

  function move(event) {
    const box = joystick.getBoundingClientRect();
    const radius = box.width * .35;
    const x = (event.clientX - box.left - box.width / 2) / radius;
    const y = (event.clientY - box.top - box.height / 2) / radius;
    const length = Math.hypot(x, y);
    const scale = length > 1 ? 1 / length : 1;
    const axis = value => Math.abs(value) < .14 ? 0 : Math.sign(value) * (Math.abs(value) - .14) / .86;
    input.steer = -axis(x * scale);
    input.throttle = -axis(y * scale);
    stick.style.transform = `translate(${x * scale * radius}px, ${y * scale * radius}px)`;
  }

  function clearStick() {
    pointer = null;
    input.throttle = input.steer = 0;
    stick.style.transform = '';
  }

  function clearRoll() {
    rollPointer = null;
    input.roll = false;
    rollButton.setAttribute('aria-pressed', 'false');
  }

  function reset() {
    const driveId = pointer, rollId = rollPointer;
    clearStick();
    clearRoll();
    if (driveId !== null && joystick.hasPointerCapture(driveId)) joystick.releasePointerCapture(driveId);
    if (rollId !== null && rollButton.hasPointerCapture(rollId)) rollButton.releasePointerCapture(rollId);
  }

  joystick.addEventListener('pointerdown', event => {
    if (!canPlay() || pointer !== null || event.button !== 0) return;
    event.preventDefault();
    pointer = event.pointerId;
    joystick.setPointerCapture(pointer);
    move(event);
  });
  joystick.addEventListener('pointermove', event => {
    if (event.pointerId === pointer) move(event);
  });
  rollButton.addEventListener('pointerdown', event => {
    if (!canPlay() || rollPointer !== null || event.button !== 0) return;
    event.preventDefault();
    rollPointer = event.pointerId;
    rollButton.setPointerCapture(rollPointer);
    input.roll = true;
    rollButton.setAttribute('aria-pressed', 'true');
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    joystick.addEventListener(name, event => {
      if (event.pointerId === pointer) clearStick();
    });
    rollButton.addEventListener(name, event => {
      if (event.pointerId === rollPointer) clearRoll();
    });
  }
  return input;
}
