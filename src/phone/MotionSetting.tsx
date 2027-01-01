import { t } from '../shared/language';
import { chooseMotion, motion, motionChoice } from '../shared/motion';
import Segments from '../shared/Segments';

export default function MotionSetting() {
  return (
    <section class="motion">
      <h2 id="motion">{t().motion.title}</h2>
      <p>{motionChoice() === 'auto' ? t().motion.adjusts(t().motion.levels[motion()]) : t().motion.help}</p>
      <Segments labelledby="motion" labels={t().motion.levels} value={motionChoice()} onChoose={chooseMotion} />
    </section>
  );
}
