import { characterOf } from './characters';
import { facesOf } from './pictures';

/** The head of the singer that has this color. */
export default function Face(props: { color: string; class?: string; singing?: boolean; powered?: boolean }) {
  return (
    <span
      class={`face ${props.class ?? ''}`}
      aria-hidden="true"
      style={{ 'background-image': `url(${facesOf(characterOf(props.color))})`, 'background-position-x': props.powered ? '100%' : props.singing ? '50%' : '0' }}
    />
  );
}
