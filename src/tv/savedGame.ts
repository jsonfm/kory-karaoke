import type { Award } from '../game/awards';
import type { EffectsLevel, NewTurn, VoiceLevel } from '../shared/protocol';
import type { SavedSinger } from './singing';

const GAME_KEY = 'karaoke.game';

export type QueuedTurn = NewTurn & { id: number; names: string[] };

export type SavedTurn = {
  turn: NewTurn;
  /** Second of the video to resume from. */
  time: number;
  duration: number;
  paused: boolean;
  finished: boolean;
  awards: Award[];
  singers: SavedSinger[];
};

export type SavedGame = {
  /** In Person.id order, which turns use to say who sings. */
  members: { id: string; name: string }[];
  queue: QueuedTurn[];
  effects: EffectsLevel;
  voiceLevel: VoiceLevel;
  current: SavedTurn | null;
};

/** Lives as long as the tab: it survives a reload, but does not bring back another day's party. */
export const saveGame = (game: SavedGame) => sessionStorage.setItem(GAME_KEY, JSON.stringify(game));
export const readGame = (): SavedGame | null => JSON.parse(sessionStorage.getItem(GAME_KEY) ?? 'null');
