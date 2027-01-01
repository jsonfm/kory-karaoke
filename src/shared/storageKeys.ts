/** localStorage keys. The values stay in Spanish: renaming them would lose the data already saved on phones and TVs. */
export const STORAGE_KEYS = {
  roomCode: 'karaoke.codigo',
  /** Proves to the pairing service that the room belongs to this browser. */
  roomToken: 'karaoke.llave-sala',
  /** The tab that holds the room. */
  roomTab: 'karaoke.pestana',
  pin: 'karaoke.pin',
  tvName: 'karaoke.nombre-tv',
  pairedPhones: 'karaoke.emparejados',
  host: 'karaoke.anfitrion',
  voiceLevel: 'karaoke.voz',
  language: 'karaoke.idioma',
  hostLanguage: 'karaoke.idioma-anfitrion',
  microphoneDelays: 'karaoke.retrasos',
  phoneId: 'karaoke.telefono',
  pairTokens: 'karaoke.fichas',
  phoneName: 'karaoke.nombre',
  favorite: 'karaoke.personaje',
  lastRoom: 'karaoke.ultima-sala',
  importedCharts: 'karaoke.letras',
  lyricsShifts: 'karaoke.ajustes-letra',
  motion: 'karaoke.calidad',
  /** `low` when it is on, `high` when it is off. */
  light: 'karaoke.animacion',
};
