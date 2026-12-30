import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { getCertificate } from '@vitejs/plugin-basic-ssl';
import type { Connect, Plugin, PreviewServer, ViteDevServer } from 'vite';

const lanAddress = () =>
  Object.values(networkInterfaces())
    .flatMap((addresses) => addresses ?? [])
    .find((address) => address.family === 'IPv4' && !address.internal)?.address;

/**
 * The screen and the phones need different addresses on the local network:
 * - The screen uses http://localhost. YouTube blocks record label videos on pages served from an IP.
 * - The phones use https://IP, on the next port. Without https, browsers do not allow the microphone.
 */
export function localNetwork(): Plugin {
  const setUp = (server: ViteDevServer | PreviewServer) => {
    let screenPort = 0;
    let phones: Server | undefined;

    const redirect: Connect.NextHandleFunction = (request, response, next) => {
      const lan = lanAddress();
      const url = new URL(request.url ?? '/', 'http://x');
      if (url.pathname !== '/' || !lan) return next();
      const goTo = (origin: string) => {
        response.writeHead(302, { Location: `${origin}/${url.search}` }).end();
      };
      const phoneHost = `${lan}:${screenPort + 1}`;

      if (!request.headers.host?.startsWith(lan)) {
        // A saved tab may carry the IP of another network
        if (url.searchParams.get('lan') === phoneHost || url.searchParams.has('tel')) return next();
        url.searchParams.set('lan', phoneHost);
        return goTo('');
      }
      const fromThisComputer = request.socket.remoteAddress?.endsWith(lan);
      if (fromThisComputer) return goTo(`http://localhost:${screenPort}`);
      if (!('encrypted' in request.socket)) return goTo(`https://${phoneHost}`);
      next();
    };
    server.middlewares.use(redirect);

    server.httpServer?.once('listening', async () => {
      screenPort = (server.httpServer!.address() as AddressInfo).port;
      const certificate = await getCertificate('node_modules/.vite/basic-ssl');
      phones = createServer({ key: certificate, cert: certificate }, server.middlewares).listen(screenPort + 1);
    });
    server.httpServer?.once('close', () => phones?.close());
  };
  return { name: 'local-network', configureServer: setUp, configurePreviewServer: setUp };
}
