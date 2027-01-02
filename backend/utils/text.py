"""What people write is stored exactly as typed and only ever shown as text
(React escapes it), so HTML in it is harmless. Anything that puts it into HTML,
such as an email, must escape it there.
"""
import re
import unicodedata


def plain_text(value) -> str:
    """Text without control characters or blank ends; "" if nothing is visible."""
    text = str(value).replace("\r\n", "\n")
    text = "".join(c for c in text if c in "\n\t" or unicodedata.category(c) != "Cc").strip()
    return text if any(unicodedata.category(c)[0] in "LNPS" for c in text) else ""


def plain_line(value) -> str:
    """The same on a single line, for titles, names and tags."""
    return plain_text(" ".join(str(value).split()))


def is_name(value: str) -> bool:
    """A person's name in any language: José, O'Brien, Smith-Jones, J. R., 李."""
    kinds = [unicodedata.category(c)[0] for c in value]
    return "L" in kinds and all(kind in "LM" or c in " -'’." for kind, c in zip(kinds, value))


def _without_accents(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c))


# "e" -> "eèéêë...", for the accented Latin letters.
_VARIANTS = {}
for _code in (*range(0xC0, 0x250), *range(0x1E00, 0x1F00)):
    _letter = chr(_code).lower()
    _plain = _without_accents(_letter)
    if len(_plain) == 1 and _plain != _letter and _letter not in _VARIANTS.get(_plain, _plain):
        _VARIANTS[_plain] = _VARIANTS.get(_plain, _plain) + _letter


def search_pattern(text: str) -> str:
    """A regex for text typed in a search, where accents don't matter: "jose"
    finds José and the other way round. Use it with the "i" option."""
    return "".join(
        f"[{_VARIANTS[c]}]" if c in _VARIANTS else re.escape(c) for c in _without_accents(text).lower()
    )
