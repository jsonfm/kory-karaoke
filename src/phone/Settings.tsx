import type { Library } from '../shared/createLibrary';
import Icon from '../shared/Icon';
import { Confetti, EndSession, ImportCharts, LightMode, LiveVoice, MicrophoneDelay } from '../shared/settings';
import MicrophoneTest from './MicrophoneTest';
import MotionSetting from './MotionSetting';
import People from './People';
import type { TvLink } from './tvLink';

export default function Settings(props: { link: TvLink; library: Library; onClose(): void }) {
  const { tv, send, roundTrip } = props.link;
  return (
    <div class="library settings" classList={{ 'with-mini': tv.state.song !== null }}>
      <button class="settings-back" onClick={props.onClose}>
        <Icon name="back" />
        Canciones
      </button>
      <h1>Ajustes</h1>
      <People link={props.link} onHandOver={props.onClose} />
      <EndSession onEnd={() => send({ type: 'end' })} />
      <ImportCharts library={props.library} />
      <MicrophoneTest microphone={props.link.microphone} />
      <MicrophoneDelay controls={props.link} />
      <LiveVoice controls={props.link} />
      <LightMode controls={props.link} />
      <Confetti controls={props.link} />
      <MotionSetting />

      <section>
        <h2>Medición</h2>
        <dl>
          <dt>Fluidez</dt>
          <dd>{tv.state.diagnostics.fps} fps, peor cuadro {tv.state.diagnostics.worstFrameMs} ms</dd>
          <dt>Video</dt>
          <dd>{tv.state.diagnostics.quality || 'Sin video'}, fallos: {tv.state.diagnostics.videoFailures}</dd>
          <dt>Voces en la TV</dt>
          <dd>{tv.state.diagnostics.voicesReceived} recibidas, {tv.state.diagnostics.voicesPlaying} sonando{tv.state.diagnostics.voicesDb === null ? '' : `, ${tv.state.diagnostics.voicesDb} dB`}</dd>
          <dt>Ida y vuelta</dt>
          <dd>{roundTrip() === null ? 'Midiendo…' : `${roundTrip()} ms`}</dd>
          <dt>Navegador</dt>
          <dd>{tv.state.diagnostics.browser}</dd>
          <dt>Pantalla</dt>
          <dd>{tv.state.diagnostics.screen}</dd>
          <dt>Gráficos</dt>
          <dd>{tv.state.diagnostics.gpu}</dd>
        </dl>
      </section>
    </div>
  );
}
