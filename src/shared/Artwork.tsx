import { largeCover, smallCover, type Song } from '../game/songs';

export default function Artwork(props: { song: Song; large?: boolean }) {
  return (
    <span class="artwork">
      <img
        loading="lazy"
        src={props.large ? largeCover(props.song) : smallCover(props.song)}
        // Some videos have no large thumbnail
        onError={(event) => {
          if (event.currentTarget.src !== smallCover(props.song)) event.currentTarget.src = smallCover(props.song);
        }}
        alt=""
      />
    </span>
  );
}
