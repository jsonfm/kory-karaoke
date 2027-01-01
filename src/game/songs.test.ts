import { expect, test } from 'vitest';
import { parseVideoId } from './songs';

test.each([
  'https://youtu.be/dQw4w9WgXcQ',
  'youtu.be/dQw4w9WgXcQ?si=abc',
  ' https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3 ',
  'https://m.youtube.com/watch?list=PL123&v=dQw4w9WgXcQ',
  'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
  'https://youtube.com/shorts/dQw4w9WgXcQ',
  'https://www.youtube.com/live/dQw4w9WgXcQ',
  'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
  'Mira esto https://youtu.be/dQw4w9WgXcQ',
])('reads the video from %s', (link) => {
  expect(parseVideoId(link)).toBe('dQw4w9WgXcQ');
});

test.each([
  '',
  'quiero cantar',
  'karaokefest',
  'https://evil.com/?v=dQw4w9WgXcQ',
  'https://evil.com/youtu.be/dQw4w9WgXcQ',
  'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ',
  'https://notyoutu.be/dQw4w9WgXcQ',
  'https://vimeo.com/embed/dQw4w9WgXcQ',
  'javascript:alert(1)?v=dQw4w9WgXcQ',
  'https://www.youtube.com/playlist?list=PL1234567890',
  'https://youtu.be/dQw4w9WgXc',
  'https://youtu.be/dQw4w9WgXcQQ',
])('finds no video in "%s"', (link) => {
  expect(parseVideoId(link)).toBeNull();
});
