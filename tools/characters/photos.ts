/**
 * Draws every picture of the singers: how their materials catch the light, the ones for devices without 3D, the icon of the app and the face in its logo.
 *
 *     bun tools/characters/photos.ts
 *
 * It needs Chrome or Chromium.
 */
import { createServer } from 'vite';
import { BAND } from '../../src/shared/band/characters';

const ROOT = new URL('../../', import.meta.url).pathname;
const PICTURES = `${ROOT}src/shared/band/pictures/`;

// The pictures it writes would reload the page
const server = await createServer({ root: ROOT, configFile: false, logLevel: 'error', server: { hmr: false, watch: null } });
await server.listen();
const view = new Bun.WebView({ width: 800, height: 600, console: globalThis.console, backend: { type: 'chrome', argv: ['--enable-unsafe-swiftshader'] } });
const open = async () => {
  await view.navigate(`${server.resolvedUrls!.local[0]}tools/characters/studio.html`);
  for (let tries = 0; !(await view.evaluate('"studio" in window')); tries++) {
    if (tries > 100) throw new Error('The studio did not open');
    await Bun.sleep(100);
  }
};
await open();

const draw = async (file: string, call: string) => {
  const picture = Buffer.from((await view.evaluate(`studio.${call}`)) as string, 'base64');
  await Bun.write(file, picture);
  console.log(file.slice(ROOT.length), `${Math.round(picture.length / 1024)} KB`);
};
// The singers are drawn with these two
await draw(`${PICTURES}lights.webp`, 'lights()');
await draw(`${PICTURES}surfaces.webp`, 'surfaces()');
await open();
for (const { id } of BAND) {
  await draw(`${PICTURES}${id}.webp`, `whole('${id}')`);
  await draw(`${PICTURES}${id}-faces.webp`, `faces('${id}')`);
}
await draw(`${ROOT}public/icon.png`, 'icon()');
const logo = `${ROOT}public/logo.svg`;
await Bun.write(logo, (await Bun.file(logo).text()).replace(/data:image[^"]+/, `data:image/webp;base64,${await view.evaluate('studio.logo()')}`));

view.close();
await server.close();
