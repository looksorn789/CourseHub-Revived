"""What people write is stored exactly as typed and only ever shown as text
(React escapes it), so HTML in it is harmless. Anything that puts it into HTML,
such as an email, must escape it there.
"""
import unicodedata


def plain_text(value) -> str:
    """Text without control characters or blank ends; "" if nothing is visible."""
    text = str(value).replace("\r\n", "\n")
    text = "".join(c for c in text if c in "\n\t" or unicodedata.category(c) != "Cc").strip()
    return text if any(unicodedata.category(c)[0] in "LNPS" for c in text) else ""


def plain_line(value) -> str:
    """The same on a single line, for titles, names and tags."""
    return plain_text(" ".join(str(value).split()))
