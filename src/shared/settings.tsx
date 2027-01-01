import { Show, createSignal } from 'solid-js';
import type { Library } from './createLibrary';
import { language, LANGUAGE_NAMES, t } from './language';
import LegalLinks from './Legal';
import { chooseMotion, motion, motionChoice, type MotionChoice, type MotionLevel } from './motion';
import type { HostControls } from './protocol';
import Segments from './Segments';

function Confirm(props: { label: string; question: string; detail: string; action: string; onConfirm(): void }) {
  const [confirming, setConfirming] = createSignal(false);
  return (
    <div class="confirm">
      <Show when={confirming()} fallback={<button class="quiet-button" onClick={() => setConfirming(true)}>{props.label}</button>}>
        <h2>{props.question}</h2>
        <p>{props.detail}</p>
        <button class="solid-button" onClick={props.onConfirm}>{props.action}</button>
        <button class="quiet-button" onClick={() => setConfirming(false)}>{t().cancel}</button>
      </Show>
    </div>
  );
}

export function EndSession(props: { onEnd(): void }) {
  return (
    <section>
      <Confirm
        label={t().session.end}
        question={t().session.endQuestion}
        detail={t().session.endDetail}
        action={t().session.endForAll}
        onConfirm={props.onEnd}
      />
    </section>
  );
}

export function LanguageSetting(props: { controls: HostControls }) {
  return (
    <section>
      <h2 id="app-language">{t().appLanguage.title}</h2>
      <p>{t().appLanguage.help}</p>
      <Segments
        labelledby="app-language"
        labels={LANGUAGE_NAMES}
        value={language()}
        onChoose={(chosen) => props.controls.send({ type: 'language', language: chosen })}
      />
    </section>
  );
}

export function ImportCharts(props: { library: Library }) {
  const { importedCount, importFiles, clearImported } = props.library;
  const [notice, setNotice] = createSignal<string | null>(null);
  const importFrom = async (input: HTMLInputElement) => {
    const { added, errors } = await importFiles([...(input.files ?? [])]);
    input.value = '';
    const messages = [...errors];
    if (added.length) messages.unshift(t().imports.added(added.map(({ song }) => song.title)));
    setNotice(messages.join(' '));
  };
  return (
    <section class="import">
      <h2>{t().imports.title}</h2>
      <p>{t().imports.help}</p>
      <label class="file-button">
        {t().imports.choose}
        <input type="file" accept=".zip,.txt,application/zip,text/plain" multiple onChange={(event) => importFrom(event.currentTarget)} />
      </label>
      <Show when={notice()}>
        <p class="phone-error" role="status">{notice()}</p>
      </Show>
      <Show when={importedCount() > 0}>
        <Confirm
          label={t().imports.clear}
          question={t().imports.clearQuestion(importedCount())}
          detail={t().imports.clearDetail}
          action={t().imports.clearAction}
          onConfirm={() => {
            clearImported();
            setNotice(t().imports.cleared);
          }}
        />
      </Show>
    </section>
  );
}

export function MicrophoneDelay(props: { controls: HostControls }) {
  const { tv, send } = props.controls;
  return (
    <section>
      <h2>{t().microphoneDelay.title}</h2>
      <p>{t().microphoneDelay.help}</p>
      <button class="calibrate" disabled={tv.state.calibration !== null} onClick={() => send({ type: 'calibrate' })}>
        {t().microphoneDelay.measure}
      </button>
      <Show when={tv.state.calibration}>
        <p class="phone-error" role="status">{tv.state.calibration}</p>
      </Show>
    </section>
  );
}

export function LiveVoice(props: { controls: HostControls }) {
  const { tv, send } = props.controls;
  return (
    <section>
      <h2 id="live-voice">{t().liveVoice.title}</h2>
      <p>{t().liveVoice.help}</p>
      <Segments labelledby="live-voice" labels={t().liveVoice.levels} value={tv.state.voiceLevel} onChoose={(level) => send({ type: 'voiceLevel', level })} />
    </section>
  );
}

export function Confetti(props: { controls: HostControls }) {
  const { tv, send } = props.controls;
  return (
    <section>
      <h2 id="confetti">{t().confetti.title}</h2>
      <Segments labelledby="confetti" labels={t().confetti.levels} value={tv.state.effects} onChoose={(level) => send({ type: 'effects', level })} />
    </section>
  );
}

function GraphicsChoice(props: { id: string; title: string; choice: MotionChoice; level: MotionLevel; onChoose(choice: MotionChoice): void }) {
  return (
    <section class="graphics">
      <h2 id={props.id}>{props.title}</h2>
      <p>{props.choice === 'auto' ? t().graphics.adjusts(t().graphics.levels[props.level]) : t().graphics.help}</p>
      <Segments labelledby={props.id} labels={t().graphics.levels} value={props.choice} onChoose={props.onChoose} />
    </section>
  );
}

export function TvGraphics(props: { controls: HostControls }) {
  const { tv, send } = props.controls;
  return (
    <GraphicsChoice
      id="tv-graphics"
      title={t().graphics.onTv}
      choice={tv.state.graphics.choice}
      level={tv.state.graphics.level}
      onChoose={(choice) => send({ type: 'graphics', choice })}
    />
  );
}

export function PhoneGraphics() {
  return <GraphicsChoice id="phone-graphics" title={t().graphics.onPhone} choice={motionChoice()} level={motion()} onChoose={chooseMotion} />;
}

export function LightMode(props: { controls: HostControls }) {
  const { tv, send } = props.controls;
  return (
    <section>
      <h2 id="light">{t().lightMode.title}</h2>
      <p>{t().lightMode.help}</p>
      <Segments
        labelledby="light"
        labels={t().lightMode.options}
        value={tv.state.light ? 'on' : 'off'}
        onChoose={(choice) => send({ type: 'light', on: choice === 'on' })}
      />
    </section>
  );
}

export function About() {
  return (
    <section>
      <h2>{t().about.title}</h2>
      <p>{t().about.summary}</p>
      <LegalLinks />
    </section>
  );
}
