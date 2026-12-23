/** A soft patch of light on the table under captured dark pieces, which would get lost on dark wood. */
import * as THREE from 'three';

const EASE = 220; // ms

/** @param {{reduced: boolean, onFrame: Function}} o */
export function createTrayLight({ reduced, onFrame }) {
  const uniforms = {
    uTray: { value: new THREE.Vector4(0, 0, 0, 0) }, // middle and half size on the table
    uTrayLight: { value: 0 },
  };
  const now = uniforms.uTray.value;
  const goal = new THREE.Vector4();
  let bright = 0;

  onFrame((dt) => {
    const light = uniforms.uTrayLight.value;
    if (light === bright && now.equals(goal)) return false;
    const k = reduced ? 1 : 1 - Math.exp(-dt / EASE);
    now.lerp(goal, k);
    uniforms.uTrayLight.value += (bright - light) * k;
    const left = goal.clone().sub(now).length() + Math.abs(bright - uniforms.uTrayLight.value);
    if (left < 0.004) settle();
    return true;
  });

  function settle() {
    now.copy(goal);
    uniforms.uTrayLight.value = bright;
  }

  return {
    uniforms,
    /** Without waiting for the light to get there. */
    settle,
    /** @param {{x: number, z: number}[]} places where dark pieces stand beside the board */
    shineOn(places) {
      bright = places.length ? 1 : 0;
      if (!places.length) return;
      const xs = places.map((p) => p.x);
      const zs = places.map((p) => -p.z); // the table lies on its back: its y axis is -z
      const [left, right] = [Math.min(...xs), Math.max(...xs)];
      const [low, high] = [Math.min(...zs), Math.max(...zs)];
      goal.set((left + right) / 2, (low + high) / 2, (right - left) / 2, (high - low) / 2);
      if (uniforms.uTrayLight.value < 0.01) now.copy(goal);
    },
  };
}
