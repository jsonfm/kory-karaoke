import { For } from 'solid-js';

/** A row of buttons to choose one option. `labelledby` is the id of its title. */
export default function Segments<T extends string>(props: { labelledby: string; labels: Record<T, string>; value: T; onChoose(value: T): void }) {
  return (
    <div class="segments" role="group" aria-labelledby={props.labelledby}>
      <For each={Object.keys(props.labels) as T[]}>
        {(option) => (
          <button aria-pressed={props.value === option} onClick={() => props.onChoose(option)}>{props.labels[option]}</button>
        )}
      </For>
    </div>
  );
}
