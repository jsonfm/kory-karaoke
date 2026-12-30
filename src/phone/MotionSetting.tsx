import { chooseMotion, motion, motionChoice, type MotionChoice } from '../shared/motion';
import Segments from '../shared/Segments';

const LABELS: Record<MotionChoice, string> = { auto: 'Auto', high: 'Alta', medium: 'Media', low: 'Baja' };

export default function MotionSetting() {
  return (
    <section class="motion">
      <h2 id="motion">Animación en este teléfono</h2>
      <p>{motionChoice() === 'auto' ? `Se ajusta sola si el teléfono va lento. Ahora: ${LABELS[motion()].toLowerCase()}.` : 'Bájala si el teléfono va lento o se calienta.'}</p>
      <Segments labelledby="motion" labels={LABELS} value={motionChoice()} onChoose={chooseMotion} />
    </section>
  );
}
