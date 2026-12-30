import pytest

from ultrastar.cli import find_songs
from ultrastar.youtube import song_name


def test_the_file_name_has_the_song_data(tmp_path):
    (tmp_path / "Maná - Vivir - En vivo [4B-o8H7xDSk].mp3").touch()
    (tmp_path / "notas.txt").touch()
    [song] = find_songs(tmp_path)
    assert (song.artist, song.title, song.video) == ("Maná", "Vivir - En vivo", "4B-o8H7xDSk")


def test_every_wrong_name_is_listed_before_starting(tmp_path):
    for name in ("uno.mp3", "Maná - Sin video.mp4"):
        (tmp_path / name).touch()
    with pytest.raises(SystemExit, match=r"(?s)Maná - Sin video\.mp4.*uno\.mp3"):
        find_songs(tmp_path)


@pytest.mark.parametrize(
    "info, name",
    [
        ({"title": "x", "track": "Creo en ti", "artists": ["Reik", "Otro"]}, "Reik - Creo en ti"),
        ({"title": "Reik - Creo en Ti (Video Oficial)", "uploader": "ReikVEVO"}, "Reik - Creo en Ti"),
        ({"title": "Creo en ti [Official Lyric Video]", "uploader": "Reik"}, "Reik - Creo en ti"),
    ],
)
def test_youtube_videos_get_a_valid_name(tmp_path, info, name):
    file = f"{song_name(info | {'id': 'snFhcHHdzT0'})}.m4a"
    assert file == f"{name} [snFhcHHdzT0].m4a"
    (tmp_path / file).touch()
    assert len(find_songs(tmp_path)) == 1
