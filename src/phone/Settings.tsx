import type { Library } from '../shared/createLibrary';
import Icon from '../shared/Icon';
import { t } from '../shared/language';
import { About, Confetti, EndSession, ImportCharts, LanguageSetting, LightMode, LiveVoice, MicrophoneDelay, PhoneGraphics, TvGraphics } from '../shared/settings';
import MicrophoneTest from './MicrophoneTest';
import People from './People';
import type { TvLink } from './tvLink';

export default function Settings(props: { link: TvLink; library: Library; onClose(): void }) {
  const { tv, send, roundTrip } = props.link;
  return (
    <div class="library settings" classList={{ 'with-mini': tv.state.song !== null }}>
      <button class="settings-back" onClick={props.onClose}>
        <Icon name="back" />
        {t().songs}
      </button>
      <h1>{t().settings}</h1>
      <People link={props.link} onHandOver={props.onClose} />
      <LanguageSetting controls={props.link} />
      <EndSession onEnd={() => send({ type: 'end' })} />
      <ImportCharts library={props.library} />
      <MicrophoneTest microphone={props.link.microphone} />
      <MicrophoneDelay controls={props.link} />
      <LiveVoice controls={props.link} />
      <TvGraphics controls={props.link} />
      <PhoneGraphics />
      <LightMode controls={props.link} />
      <Confetti controls={props.link} />

      <section>
        <h2>{t().diagnostics.title}</h2>
        <dl>
          <dt>{t().diagnostics.smoothness}</dt>
          <dd>{t().diagnostics.frames(tv.state.diagnostics.fps, tv.state.diagnostics.worstFrameMs)}</dd>
          <dt>{t().diagnostics.video}</dt>
          <dd>{tv.state.diagnostics.quality || t().diagnostics.noVideo}, {t().diagnostics.failures(tv.state.diagnostics.videoFailures)}</dd>
          <dt>{t().diagnostics.voices}</dt>
          <dd>{t().diagnostics.voicesCount(tv.state.diagnostics.voicesReceived, tv.state.diagnostics.voicesPlaying)}{tv.state.diagnostics.voicesDb === null ? '' : `, ${tv.state.diagnostics.voicesDb} dB`}</dd>
          <dt>{t().diagnostics.roundTrip}</dt>
          <dd>{roundTrip() === null ? t().diagnostics.measuring : `${roundTrip()} ms`}</dd>
          <dt>{t().diagnostics.browser}</dt>
          <dd>{tv.state.diagnostics.browser}</dd>
          <dt>{t().diagnostics.screen}</dt>
          <dd>{tv.state.diagnostics.screen}</dd>
          <dt>{t().diagnostics.graphics}</dt>
          <dd>{tv.state.diagnostics.gpu || t().diagnostics.noWebgl}</dd>
        </dl>
      </section>
      <About />
    </div>
  );
}
