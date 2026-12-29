"""Photos and files sent in chats.

Chats are private, so these live in a private bucket and are only reachable
through signed links that expire. The database keeps paths, never links.
"""
import re
import uuid
from typing import List, Optional, Tuple
from urllib.parse import quote

import requests
from flask import current_app

from utils.cache import TTLCache
from utils.storage import detect_image, storage_bucket, storage_client

CHAT_BUCKET = "chat-attachments"
MAX_ATTACHMENTS = 6  # per message; same in frontend/src/utils/chatAttachments.js
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_PREVIEW_BYTES = 2 * 1024 * 1024
MAX_FILE_BYTES = 13 * 1024 * 1024  # request limit is MAX_CONTENT_LENGTH

_ZIP, _OLE = (b"PK\x03\x04",), (b"\xd0\xcf\x11\xe0",)
# extension -> accepted leading bytes (None: must be plain text)
FILE_TYPES = {
    "pdf": (b"%PDF",),
    **dict.fromkeys(("docx", "pptx", "xlsx", "zip"), _ZIP),
    **dict.fromkeys(("doc", "ppt", "xls"), _OLE),
    **dict.fromkeys(("txt", "csv", "md", "py", "java", "c", "cpp", "h", "js", "json", "sql", "ipynb"), None),
}

LINK_SECONDS = 3 * 24 * 3600
# Reusing a link for a day lets browsers keep the picture cached.
_links = TTLCache(ttl=24 * 3600)
_bucket_ready = False


def _ensure_bucket() -> None:
    """Create the private bucket the first time it's needed."""
    global _bucket_ready  # pylint: disable=global-statement
    if _bucket_ready:
        return
    # A plain request: storage3 0.7's get_bucket fails on fields Supabase added.
    config = current_app.config
    found = requests.get(
        f"{config['SUPABASE_URL']}/storage/v1/bucket/{CHAT_BUCKET}",
        headers={"apikey": config["SUPABASE_KEY"], "Authorization": f"Bearer {config['SUPABASE_KEY']}"},
        timeout=10,
    )
    if not found.ok:
        # If it does exist after all, this raises and nothing is uploaded.
        storage_client().create_bucket(CHAT_BUCKET, options={"public": False})
    elif found.json().get("public") is not False:
        raise RuntimeError(f"Storage bucket {CHAT_BUCKET} must be private")
    _bucket_ready = True


def clean_name(name: Optional[str]) -> str:
    base = re.split(r"[\\/]", str(name or ""))[-1]
    base = re.sub(r"[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]", "", base).strip()
    stem, dot, ext = base.rpartition(".")
    return f"{stem[:100]}{dot}{ext[:10]}" if dot else base[:100] or "file"


def _dimension(value) -> Optional[int]:
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None
    return number if 1 <= number <= 20000 else None


def _is_text(data: bytes) -> bool:
    try:
        data.decode("utf-8")
    except UnicodeDecodeError:
        return False
    return b"\x00" not in data


def store_attachment(folder: str, upload, preview, width, height) -> Tuple[Optional[dict], Optional[str]]:
    """Validate and store one upload. Returns (attachment, None) or (None, error)."""
    if not upload:
        return None, "No file provided"
    name = clean_name(upload.filename)
    data = upload.read(MAX_FILE_BYTES + 1)
    if not data:
        return None, f"{name} is empty"
    key = f"{folder}/{uuid.uuid4().hex}"
    image = detect_image(data)
    if image:
        if len(data) > MAX_IMAGE_BYTES:
            return None, f"Photos can be up to {MAX_IMAGE_BYTES // (1024 * 1024)} MB"
        mime, ext = image
        attachment = {"kind": "image", "width": _dimension(width), "height": _dimension(height)}
    else:
        ext = name.rpartition(".")[2].lower()
        if "." not in name or ext not in FILE_TYPES:
            return None, "That file type isn't supported"
        if len(data) > MAX_FILE_BYTES:
            return None, f"Files can be up to {MAX_FILE_BYTES // (1024 * 1024)} MB"
        magic = FILE_TYPES[ext]
        if not (data.startswith(magic) if magic else _is_text(data)):
            return None, f"{name} doesn't look like a real .{ext} file"
        # Only PDFs may open in the browser; everything else just downloads.
        mime = "application/pdf" if ext == "pdf" else "application/octet-stream"
        attachment = {"kind": "file"}
    attachment.update(name=name, size=len(data), mime=mime, path=f"{key}.{ext}")

    small = preview.read(MAX_PREVIEW_BYTES + 1) if image and preview else b""
    small_type = detect_image(small) if len(small) <= MAX_PREVIEW_BYTES else None

    _ensure_bucket()
    store = storage_bucket(CHAT_BUCKET)
    options = {"cache-control": "31536000"}
    store.upload(attachment["path"], data, {**options, "content-type": mime})
    if small_type:
        path = f"{key}-preview.{small_type[1]}"
        store.upload(path, small, {**options, "content-type": small_type[0]})
        attachment["preview_path"] = path
    return attachment, None


def attachment_paths(attachments) -> List[str]:
    return [a[k] for a in attachments or [] for k in ("path", "preview_path") if a.get(k)]


def remove_attachments(attachments) -> None:
    """Best-effort delete of the stored files."""
    paths = attachment_paths(attachments)
    if not paths:
        return
    try:
        storage_bucket(CHAT_BUCKET).remove(paths)
    except Exception as e:
        current_app.logger.warning(f"Could not delete chat files: {e}")
    for path in paths:
        _links.delete(path)


def _sign(paths: List[str]) -> None:
    store = storage_bucket(CHAT_BUCKET)
    try:
        for item in store.create_signed_urls(paths, LINK_SECONDS):
            if not item.get("error"):
                _links.set(item["path"], item["signedURL"])
    except Exception:
        # One missing file fails the whole batch; sign the rest one by one.
        for path in paths:
            try:
                _links.set(path, store.create_signed_url(path, LINK_SECONDS)["signedURL"])
            except Exception as e:
                current_app.logger.warning(f"Could not link chat file {path}: {e}")


def with_links(messages: List[dict]) -> List[dict]:
    """Swap stored paths for temporary links before sending messages out."""
    missing = [p for m in messages for p in attachment_paths(m.get("attachments")) if not _links.get(p)]
    if missing:
        _sign(missing)
    for message in messages:
        if not message.get("attachments"):
            continue
        out = []
        for a in message["attachments"]:
            url = _links.get(a["path"])
            if url and a["kind"] == "file" and a["mime"] != "application/pdf":
                url += f"&download={quote(a['name'])}"
            public = {k: v for k, v in a.items() if k not in ("path", "preview_path")}
            out.append({**public, "url": url, "preview_url": _links.get(a.get("preview_path")) or url})
        message["attachments"] = out
    return messages


def describe(attachments: List[dict]) -> str:
    """One line for the conversation list when a message has no text."""
    if len(attachments) == 1:
        only = attachments[0]
        return "Sent a photo" if only["kind"] == "image" else f"Sent a file: {only['name']}"
    photos = all(a["kind"] == "image" for a in attachments)
    return f"Sent {len(attachments)} {'photos' if photos else 'files'}"
