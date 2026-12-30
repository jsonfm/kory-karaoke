import './polyfills';
import '@fontsource-variable/figtree';
import { render } from 'solid-js/web';
import Join, { JOIN_HASH, TV_HASH } from './phone/Join';
import Phone from './phone/Phone';
import Tv from './tv/Tv';
import './styles/base.css';
import './styles/tv.css';
import './styles/phone.css';

window.addEventListener('hashchange', () => location.reload());

const screen = () => {
  const roomId = location.hash.slice(1);
  const portrait = matchMedia('(orientation: portrait)').matches;
  if (location.hash === JOIN_HASH || (!roomId && portrait)) return <Join />;
  return roomId && location.hash !== TV_HASH ? <Phone roomId={roomId} /> : <Tv />;
};
render(screen, document.getElementById('root')!);
