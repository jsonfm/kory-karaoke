import { For, Show, createSignal } from 'solid-js';
import Icon from '../shared/Icon';
import type { EffectsLevel } from '../shared/protocol';
import type { ImportResult } from './library';
import People from './People';
import type { TvLink } from './tvLink';

const LEVELS: { level: EffectsLevel; label: string }[] = [
  { level: 'off', label: 'Apagadas' },
  { level: 'medium', label: 'Pocas' },
  { level: 'high', label: 'Muchas' },
];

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

type ImportProps = { importedCount: number; onImport(files: File[]): Promise<ImportResult>; onClearImported(): void };

function ImportCharts(props: ImportProps) {
  const [notice, setNotice] = createSignal<string | null>(null);
  const importFiles = async (input: HTMLInputElement) => {
    const { added, errors } = await props.onImport([...(input.files ?? [])]);
    input.value = '';
    const messages = [...errors];
    if (added.length === 1) messages.unshift(`${added[0].title}: lista para cantar.`);
    else if (added.length) messages.unshift(`${added.length} canciones listas para cantar.`);
    setNotice(messages.join(' '));
  };
  return (
    <section class="import">
      <h2>Agregar letras</h2>
      <p>Elige un .zip con archivos UltraStar, o los .txt sueltos. Se guardan solo en este teléfono.</p>
      <label class="file-button">
        Elegir archivos
        <input type="file" accept=".zip,.txt,application/zip,text/plain" multiple onChange={(event) => importFiles(event.currentTarget)} />
      </label>
      <Show when={notice()}>
        <p class="phone-error" role="status">{notice()}</p>
      </Show>
      <Show when={props.importedCount > 0}>
        <Confirm
          label="Borrar letras importadas"
          question={props.importedCount === 1 ? '¿Borrar la canción importada?' : `¿Borrar las ${props.importedCount} canciones importadas?`}
          detail="Se borran solo de este teléfono. Tus archivos no cambian."
          action="Borrar"
          onConfirm={() => {
            props.onClearImported();
            setNotice('Letras borradas.');
          }}
        />
      </Show>
    </section>
  );
}

export default function Settings(props: ImportProps & { link: TvLink; onClose(): void }) {
  const { tv, send, roundTrip } = props.link;
  return (
    <div class="library settings" classList={{ 'with-mini': tv.state.song !== null }}>
      <button class="settings-back" onClick={props.onClose}>
        <Icon name="back" />
        Canciones
      </button>
      <h1>Ajustes</h1>
      <People link={props.link} onHandOver={props.onClose} />
      <section>
        <Confirm
          label="Cerrar la sesión"
          question="¿Cerrar la sesión para todos?"
          detail="Se desconectan todos los teléfonos y la TV muestra un código nuevo."
          action="Cerrar para todos"
          onConfirm={() => send({ type: 'end' })}
        />
      </section>
      <ImportCharts importedCount={props.importedCount} onImport={props.onImport} onClearImported={props.onClearImported} />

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

      <section>
        <h2 id="lights">Luces sobre el video</h2>
        <div class="segments" role="group" aria-labelledby="lights">
          <For each={LEVELS}>
            {({ level, label }) => (
              <button aria-pressed={tv.state.effects === level} onClick={() => send({ type: 'effects', level })}>
                {label}
              </button>
            )}
          </For>
        </div>
      </section>

      <section>
        <h2>Medición</h2>
        <dl>
          <dt>Fluidez</dt>
          <dd>{tv.state.diagnostics.fps} fps, peor cuadro {tv.state.diagnostics.worstFrameMs} ms</dd>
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
