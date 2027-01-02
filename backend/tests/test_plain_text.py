"""What people write is kept exactly as typed, symbols and code included."""
import pytest

from routes.post import clean_post_edit
from utils.text import plain_line, plain_text

TEXT = "R&D: if (a < b && b > c)\n\tvector<int> v; // <b>not bold</b> 🎨"


def test_text_is_kept_as_typed():
    assert plain_text(f"\n {TEXT} ") == TEXT
    assert clean_post_edit({"content": TEXT, "tags": ["r&d", "c<t>"]}) == (
        {"content": TEXT, "tags": ["r&d", "c<t>"]}, None)


@pytest.mark.parametrize("typed, saved", [("a\r\nb", "a\nb"), ("a\x00\x1bb", "ab"), ("\u200b \u200b", ""), ("", "")])
def test_nothing_invisible_is_kept(typed, saved):
    assert plain_text(typed) == saved


def test_a_line_has_no_breaks():
    assert plain_line(" one\n two\t three ") == "one two three"
