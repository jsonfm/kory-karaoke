import { For } from 'solid-js';
import { chooseMotion, motion, motionChoice, type MotionChoice } from '../shared/motion';

const LABELS: Record<MotionChoice, string> = { auto: 'Auto', high: 'Alta', medium: 'Media', low: 'Baja' };

export default function MotionSetting() {
  return (
    <section class="motion">
      <h2 id="motion">Animación en este teléfono</h2>
      <p>{motionChoice() === 'auto' ? `Se ajusta sola si el teléfono va lento. Ahora: ${LABELS[motion()].toLowerCase()}.` : 'Bájala si el teléfono va lento o se calienta.'}</p>
      <div class="segments" role="group" aria-labelledby="motion">
        <For each={Object.keys(LABELS) as MotionChoice[]}>
          {(choice) => (
            <button aria-pressed={motionChoice() === choice} onClick={() => chooseMotion(choice)}>{LABELS[choice]}</button>
          )}
        </For>
      </div>
    </section>
  );
}
