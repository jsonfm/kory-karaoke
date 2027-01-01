import type { AppLanguage } from '../language';

export const LINKS = {
  youTubeTerms: 'https://www.youtube.com/t/terms',
  googlePrivacy: 'https://policies.google.com/privacy',
  gitHubPrivacy: 'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement',
  code: 'https://github.com/jsonfm/kory-karaoke',
  contact: 'https://github.com/jsonfm/kory-karaoke/issues',
};

export type LegalPage = 'privacy' | 'terms';
type Legal = {
  title: string;
  intro: string;
  sections: { title: string; paragraphs: string[] }[];
  links: { label: string; to: keyof typeof LINKS }[];
  updated: string;
};

/** Update these, and their date, whenever the app stores or sends something new. */
export const legal: Record<AppLanguage, Record<LegalPage, Legal>> = {
  es: {
    privacy: {
      title: 'Privacidad',
      intro: 'Kory Karaoke no tiene cuentas ni servidor propio. No grabamos tu voz, no vendemos datos y no usamos analítica.',
      sections: [
        {
          title: 'Tu voz',
          paragraphs: [
            'El micrófono solo se abre cuando tú lo enciendes. El teléfono analiza el sonido y envía a la TV la nota y el volumen, no el audio.',
            'Quien controla el karaoke puede activar Voz en la TV. Entonces el teléfono de quien canta también envía su voz durante la canción. La TV la reproduce y no la guarda.',
            'Puedes apagar el micrófono cuando quieras.',
          ],
        },
        {
          title: 'Lo que ven los demás',
          paragraphs: [
            'La gente de la sala ve tu nombre, tu color y tus puntos. Puedes usar un apodo.',
            'La TV muestra su nombre a los teléfonos que salen a internet con la misma dirección. Algunos proveedores comparten una dirección entre varias casas, así que un vecino podría ver ese nombre. Para entrar necesita el PIN.',
          ],
        },
        {
          title: 'Lo que se guarda',
          paragraphs: [
            'Tu teléfono guarda tu nombre, tu personaje, un código al azar que lo identifica, las claves de las TV donde entraste, tus ajustes y las letras que importes.',
            'La TV guarda su nombre, el PIN, los teléfonos con permiso y el retraso de sus micrófonos, los turnos, los puntos, los ajustes y las letras importadas.',
            'Todo queda en el navegador de cada dispositivo. Cerrar la sesión borra de la TV el PIN, los permisos, los turnos y los puntos. Para borrar todo, elimina los datos de este sitio en el navegador.',
          ],
        },
        {
          title: 'Servicios de otros',
          paragraphs: [
            'La app necesita estos servicios. Cada uno ve la dirección IP del dispositivo que se conecta.',
            'YouTube pone los videos y las carátulas. La app usa los servicios de la API de YouTube (YouTube API Services). YouTube puede mostrar anuncios y guardar cookies, según la política de privacidad de Google.',
            'PeerJS conecta los teléfonos con la TV. Si no pueden hablar directamente, reenvía los datos cifrados.',
            'Un servidor de Google indica a cada dispositivo su dirección pública. La app la usa, con PeerJS, para encontrar las TV de tu red.',
            'LRCLIB entrega la letra de algunas canciones, así que sabe cuál se pidió.',
            'GitHub aloja esta página y registra las direcciones IP por seguridad.',
          ],
        },
        {
          title: 'Preguntas',
          paragraphs: [
            'El código es público, así que cualquiera puede comprobar lo que dice esta página.',
            'Escríbenos en GitHub. Los mensajes ahí son públicos: no pongas datos personales.',
          ],
        },
      ],
      links: [
        { label: 'Política de privacidad de Google', to: 'googlePrivacy' },
        { label: 'Privacidad de GitHub', to: 'gitHubPrivacy' },
        { label: 'Ver el código', to: 'code' },
        { label: 'Hacer una pregunta', to: 'contact' },
      ],
      updated: 'Actualizado el 1 de enero de 2027.',
    },
    terms: {
      title: 'Términos',
      intro: 'Kory Karaoke es un proyecto de jsonfm para cantar en casa y con amigos. Al usarlo aceptas estos términos y la página de privacidad.',
      sections: [
        {
          title: 'Videos de YouTube',
          paragraphs: [
            'Los videos vienen de YouTube. Al usar la app también aceptas los Términos del Servicio de YouTube.',
            'Los videos y las canciones son de sus dueños. Un video puede dejar de estar disponible en cualquier momento. Kory Karaoke no pertenece a YouTube ni a Google.',
          ],
        },
        {
          title: 'Uso responsable',
          paragraphs: [
            'Importa solo letras que tengas derecho a usar.',
            'No entres en salas ajenas sin permiso ni intentes dañar el servicio.',
            'Para usarlo en un negocio o un evento público quizá necesites licencias de música. Conseguirlas es responsabilidad de quien organiza.',
            'Los menores necesitan el permiso de una persona adulta a su cargo.',
          ],
        },
        {
          title: 'Sin garantías',
          paragraphs: [
            'La app se ofrece tal como está. Puede fallar, cambiar o dejar de existir.',
            'Hasta donde lo permita la ley, no respondemos por daños que resulten de usarla.',
          ],
        },
        {
          title: 'Cambios',
          paragraphs: ['Si estos términos cambian, publicaremos aquí la versión nueva con su fecha.'],
        },
      ],
      links: [
        { label: 'Términos del Servicio de YouTube', to: 'youTubeTerms' },
        { label: 'Hacer una pregunta', to: 'contact' },
      ],
      updated: 'Actualizado el 1 de enero de 2027.',
    },
  },
  en: {
    privacy: {
      title: 'Privacy',
      intro: 'Kory Karaoke has no accounts and no server of its own. We do not record your voice, sell data or use analytics.',
      sections: [
        {
          title: 'Your voice',
          paragraphs: [
            'The microphone only opens when you turn it on. The phone analyzes the sound and sends the TV the note and the volume, not the audio.',
            'Whoever controls the karaoke can turn on Voice on the TV. Then the phone of each singer also sends their voice during the song. The TV plays it and does not store it.',
            'You can turn the microphone off at any time.',
          ],
        },
        {
          title: 'What others see',
          paragraphs: [
            'People in the room see your name, your color and your points. You can use a nickname.',
            'The TV shows its name to phones that reach the internet from the same address. Some providers share one address between several homes, so a neighbor could see that name. They need the PIN to enter.',
          ],
        },
        {
          title: 'What is stored',
          paragraphs: [
            'Your phone stores your name, your character, a random code that identifies it, the keys of the TVs you entered, your settings and the lyrics you import.',
            'The TV stores its name, the PIN, the phones allowed in and the delay of their microphones, the queue, the points, the settings and the imported lyrics.',
            'It all stays in the browser of each device. Ending the session deletes the PIN, the permissions, the queue and the points from the TV. To delete everything, clear the data of this site in the browser.',
          ],
        },
        {
          title: 'Services from others',
          paragraphs: [
            'The app needs these services. Each one sees the IP address of the device that connects.',
            'YouTube provides the videos and covers. The app uses YouTube API Services. YouTube may show ads and store cookies, under the Google Privacy Policy.',
            'PeerJS connects the phones to the TV. If they cannot talk directly, it relays the encrypted data.',
            'A Google server tells each device its public address. The app uses it, with PeerJS, to find the TVs on your network.',
            'LRCLIB provides the lyrics of some songs, so it knows which one was requested.',
            'GitHub hosts this page and logs IP addresses for security.',
          ],
        },
        {
          title: 'Questions',
          paragraphs: [
            'The code is public, so anyone can check what this page says.',
            'Write to us on GitHub. Messages there are public, so leave out personal data.',
          ],
        },
      ],
      links: [
        { label: 'Google Privacy Policy', to: 'googlePrivacy' },
        { label: 'GitHub Privacy Statement', to: 'gitHubPrivacy' },
        { label: 'See the code', to: 'code' },
        { label: 'Ask a question', to: 'contact' },
      ],
      updated: 'Updated January 1, 2027.',
    },
    terms: {
      title: 'Terms',
      intro: 'Kory Karaoke is a project by jsonfm for singing at home and with friends. By using it you accept these terms and the privacy page.',
      sections: [
        {
          title: 'YouTube videos',
          paragraphs: [
            'The videos come from YouTube. By using the app you also agree to be bound by the YouTube Terms of Service.',
            'Videos and songs belong to their owners. A video may stop being available at any time. Kory Karaoke is not part of YouTube or Google.',
          ],
        },
        {
          title: 'Responsible use',
          paragraphs: [
            'Only import lyrics you have the right to use.',
            'Do not enter other people’s rooms without permission or try to harm the service.',
            'A business or a public event may need music licenses. Getting them is up to the organizer.',
            'Minors need permission from an adult responsible for them.',
          ],
        },
        {
          title: 'No warranty',
          paragraphs: [
            'The app is provided as is. It may fail, change or stop existing.',
            'As far as the law allows, we are not liable for damages that result from using it.',
          ],
        },
        {
          title: 'Changes',
          paragraphs: ['If these terms change, we will publish the new version here with its date.'],
        },
      ],
      links: [
        { label: 'YouTube Terms of Service', to: 'youTubeTerms' },
        { label: 'Ask a question', to: 'contact' },
      ],
      updated: 'Updated January 1, 2027.',
    },
  },
};
