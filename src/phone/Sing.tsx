import { Show, createEffect, createSignal, on } from 'solid-js';
import type { Song } from '../game/songs';
import Icon from '../shared/Icon';
import Kory from '../shared/Kory';
import { MAX_SINGERS } from '../shared/protocol';
import Score from '../shared/Score';
import { longestWord, ratingWord } from '../shared/text';
import { colorOf } from './MicrophoneButton';
import PlayButton from './PlayButton';
import type { TvLink } from './tvLink';

/** Full screen for whoever is singing. They look at the TV, so everything here can be read or tapped at a glance. */
export default function Sing(props: { link: TvLink; song: Song; onClose(): void }) {
  const { tv, send, performer } = props.link;
  const { heard, singing, dead, toggle } = props.link.microphone;
  const [word, setWord] = createSignal<{ text: string } | null>(null);
  const ready = () => (performer()?.energy ?? 0) >= 1;

  createEffect(
    on(
      () => tv.me?.judged,
      () => tv.me?.rating && setWord({ text: ratingWord(tv.me.rating, tv.me.judged) }),
      { defer: true },
    ),
  );

  const hint = () => {
    if (tv.state.error) return tv.state.error;
    if (dead()) return 'No te oigo. Apaga el micrófono y enciéndelo otra vez';
    if (!tv.me && tv.state.singers.length >= MAX_SINGERS) return 'Ya cantan cuatro. Espera un turno';
    if (!tv.state.playing) return 'En pausa';
    if (tv.me?.powered) return '¡Tus puntos valen doble!';
    if (ready()) return '¡Tócame! Puntos dobles 10 segundos';
    if (!tv.me?.score && !singing()) return 'Canta y yo canto contigo';
    return tv.state.hasChart && !tv.me?.energy ? 'Las notas doradas me llenan de poder' : '';
  };
  const usePower = () => {
    navigator.vibrate?.(60);
    send({ type: 'power' });
  };

  return (
    <section class="sing">
      <Kory heard={heard} me={tv.me} color={colorOf(props.link)} asleep={!tv.state.playing} />
      <header>
        <button aria-label="Minimizar" onClick={props.onClose}>
          <Icon name="down" />
        </button>
        <h1>{props.song.title}</h1>
        <Show when={tv.isHost}>
          <PlayButton link={props.link} />
        </Show>
        <button aria-label="Apagar el micrófono" onClick={toggle}>
          <Icon name="micOff" />
        </button>
      </header>
      <Show when={tv.state.hasChart && tv.me}>
        {(me) => (
          <p class="sing-score" style={{ '--color': me().color }}>
            <strong><Score value={me().score} /></strong>
            <Show when={me().multiplier > 1}><span>x{me().multiplier}</span></Show>
          </p>
        )}
      </Show>
      <div class="sing-word" role="status">
        <Show when={word()} keyed>
          {({ text }) => <p style={{ '--letters': longestWord(text) }}>{text}</p>}
        </Show>
      </div>
      <button class="sing-power" classList={{ ready: ready() }} disabled={!ready()} onClick={usePower}>
        {hint()}
      </button>
    </section>
  );
}
