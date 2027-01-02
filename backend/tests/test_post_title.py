"""A title can have any characters and is kept exactly as typed."""
import pytest

from models.post import Post
from routes.post import clean_post_edit
from utils.text import plain_line


@pytest.mark.parametrize("title", [
    "Kasane Drawing/Plushie", "Q&A: C++ vs. C#?", "50% off @ the café ☕", "重音テト", "if a < b && b > c", "<b>Hi</b>", "👩‍🎨 art",
])
def test_any_title_is_kept_as_typed(db, title):
    assert plain_line(f"  {title} ") == title
    assert clean_post_edit({"title": title}) == ({"title": title}, None)
    assert Post(db, None).validate_post_data({"title": title}, is_update=True) == (True, None)


@pytest.mark.parametrize("title, saved", [
    ("two\nlines", "two lines"), ("a\x00bcd", "abcd"), ("\u200b\u200b\u200b", ""), ("   ", ""),
])
def test_titles_are_one_visible_line(title, saved):
    assert plain_line(title) == saved


@pytest.mark.parametrize("title", ["", "ab", "a" * 151])
def test_length_still_counts(db, title):
    assert not Post(db, None).validate_post_data({"title": title}, is_update=True)[0]
