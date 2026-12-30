import { Show, createSignal } from 'solid-js';
import type { Library } from './createLibrary';
import type { EffectsLevel, HostControls, VoiceLevel } from './protocol';
import Segments from './Segments';

const CONFETTI: Record<EffectsLevel, string> = { off: 'Nada', medium: 'Poco', high: 'Mucho' };
const VOICE: Record<VoiceLevel, string> = { off: 'No', normal: 'Normal', high: 'Alta', max: 'Máxima' };

function Confirm(props: { label: string; question: string; detail: string; action: string; onConfirm(): void }) {
  const [confirming, setConfirming] = createSignal(false);
  return (
    <div class="confirm">
      <Show when={confirming()} fallback={<button class="quiet-button" onClick={() => setConfirming(true)}>{props.label}</button>}>
        <h2>{props.question}</h2>
        <p>{props.detail}</p>
        <button class="solid-button" onClick={props.onConfirm}>{props.action}</button>
        <button class="quiet-button" onClick={() => setConfirming(false)}>Cancelar</button>
      </Show>
    </div>
  );
}

export function EndSession(props: { onEnd(): void }) {
  return (
    <section>
      <Confirm
        label="Cerrar la sesión"
        question="¿Cerrar la sesión para todos?"
        detail="Se desconectan todos los teléfonos y la TV muestra un PIN nuevo."
        action="Cerrar para todos"
        onConfirm={props.onEnd}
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
    if (added.length === 1) messages.unshift(`${added[0].song.title}: ahora puntúa afinación.`);
    else if (added.length) messages.unshift(`${added.length} canciones ahora puntúan afinación.`);
    setNotice(messages.join(' '));
  };
  return (
    <section class="import">
      <h2>Agregar letras</h2>
      <p>Elige un .zip con archivos UltraStar, o los .txt sueltos. La TV las guarda para quien controle el karaoke.</p>
      <label class="file-button">
        Elegir archivos
        <input type="file" accept=".zip,.txt,application/zip,text/plain" multiple onChange={(event) => importFrom(event.currentTarget)} />
      </label>
      <Show when={notice()}>
        <p class="phone-error" role="status">{notice()}</p>
      </Show>
      <Show when={importedCount() > 0}>
        <Confirm
          label="Borrar letras importadas"
          question={importedCount() === 1 ? '¿Borrar la canción importada?' : `¿Borrar las ${importedCount()} canciones importadas?`}
          detail="Se borran de la TV y del teléfono que controla el karaoke. Tus archivos no cambian."
          action="Borrar"
          onConfirm={() => {
            clearImported();
            setNotice('Letras borradas.');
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
      <h2>Retraso del micrófono</h2>
      <p>Abre los micrófonos, acerca los teléfonos a la TV y guarda silencio unos segundos.</p>
      <button class="calibrate" disabled={tv.state.calibration !== null} onClick={() => send({ type: 'calibrate' })}>
        Medir retraso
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
      <h2 id="live-voice">Voz en la TV</h2>
      <p>La TV reproduce a quien canta, con algo de retraso. Alta y Máxima bajan la música para que la voz destaque. Si chilla, baja el volumen de la TV o aleja el teléfono.</p>
      <Segments labelledby="live-voice" labels={VOICE} value={tv.state.voiceLevel} onChoose={(level) => send({ type: 'voiceLevel', level })} />
    </section>
  );
}

export function Confetti(props: { controls: HostControls }) {
  const { tv, send } = props.controls;
  return (
    <section>
      <h2 id="confetti">Confeti sobre el video</h2>
      <Segments labelledby="confetti" labels={CONFETTI} value={tv.state.effects} onChoose={(level) => send({ type: 'effects', level })} />
    </section>
  );
}

export function LightMode(props: { controls: HostControls }) {
  const { tv, send } = props.controls;
  return (
    <section>
      <h2 id="light">Modo ligero</h2>
      <p>Baja la calidad del video y quita animaciones y confeti. En las TVs viene activado.</p>
      <Segments
        labelledby="light"
        labels={{ off: 'No', on: 'Sí' }}
        value={tv.state.light ? 'on' : 'off'}
        onChoose={(choice) => send({ type: 'light', on: choice === 'on' })}
      />
    </section>
  );
}
