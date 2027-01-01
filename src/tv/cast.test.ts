import { expect, test } from 'vitest';
import { createCast } from './cast';
import { COLORS } from './singing';

const openRoom = () => {
  let present: string[] = [];
  const cast = createCast(() => present);
  return {
    cast,
    enter(phoneId: string, favorite?: string) {
      cast.arrive(phoneId, favorite);
      present = [...present, phoneId];
    },
    leave: (phoneId: string) => void (present = present.filter((id) => id !== phoneId)),
  };
};

test('people arrive with their favorite, or with another one if someone has it', () => {
  const { cast, enter } = openRoom();
  enter('ana', COLORS[3]);
  enter('luis', COLORS[3]);
  enter('eva', 'a color of an older version');
  expect(['ana', 'luis', 'eva'].map(cast.colorOf)).toEqual([COLORS[3], COLORS[0], COLORS[1]]);
});

test('only the first of two people gets the one both want', () => {
  const { cast, enter } = openRoom();
  enter('ana');
  enter('luis');
  cast.choose('ana', COLORS[5]);
  cast.choose('luis', COLORS[5]);
  expect(['ana', 'luis'].map(cast.colorOf)).toEqual([COLORS[5], COLORS[1]]);
  expect(cast.freeFor('luis')).not.toContain(COLORS[5]);
  expect(cast.freeFor('luis')).toContain(COLORS[0]);
});

test('whoever comes back keeps theirs, unless someone chose it meanwhile', () => {
  const { cast, enter, leave } = openRoom();
  enter('ana');
  leave('ana');
  enter('luis');
  expect(cast.colorOf('luis')).toBe(COLORS[1]);
  enter('ana');
  expect(cast.colorOf('ana')).toBe(COLORS[0]);

  leave('ana');
  cast.choose('luis', COLORS[0]);
  enter('ana');
  expect(cast.colorOf('luis')).toBe(COLORS[0]);
  expect(cast.colorOf('ana')).not.toBe(COLORS[0]);
});

test('singers repeat only when there are more people than singers', () => {
  const { cast, enter } = openRoom();
  const people = COLORS.map((_, index) => `phone${index}`);
  people.forEach((id) => enter(id));
  expect(new Set(people.map(cast.colorOf)).size).toBe(COLORS.length);
  expect(cast.freeFor('phone0')).toEqual([COLORS[0]]);
  enter('late');
  expect(cast.freeFor('phone0')).toEqual(COLORS);
});
