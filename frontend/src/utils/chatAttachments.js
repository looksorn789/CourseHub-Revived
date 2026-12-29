import { shrinkImage } from "./imageResize";

// Same limits as the API (backend/utils/chat_files.py).
export const MAX_ATTACHMENTS = 6;
const MB = 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * MB;
const MAX_FILE_BYTES = 13 * MB;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const FILE_EXTENSIONS =
  "pdf doc docx ppt pptx xls xlsx zip txt csv md py java c cpp h js json sql ipynb".split(" ");
export const ACCEPT = [...IMAGE_TYPES, ...FILE_EXTENSIONS.map((e) => `.${e}`)].join(",");

// Full screen version: about 4K. Chat version: at least 2x the size it's shown
// at in both the small window and the full page, so it stays sharp on phones
// and high-resolution screens without downloading the big one.
const FULL = { maxWidth: 8000, maxPixels: 8_300_000, quality: 0.9 };
const PREVIEW = { maxWidth: 8000, maxPixels: 1_300_000, quality: 0.86 };
// Long screenshots and panoramas are cropped in the chat, so they need more
// pixels for the visible part to stay sharp.
const previewFor = ({ width, height }) => {
  const stretch = Math.max(width, height) / Math.min(width, height) / 2;
  return { ...PREVIEW, maxPixels: PREVIEW.maxPixels * Math.min(4, Math.max(1, stretch)) };
};

export const extensionOf = (name = "") => (name.includes(".") ? name.split(".").pop().toLowerCase() : "");

export const formatSize = (bytes = 0) =>
  bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

async function dimensions(file) {
  const bitmap = await createImageBitmap(file);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close?.();
  return size;
}

let nextKey = 0;

/**
 * Get a picked file ready to send. Returns { item } or { error }.
 * item: { key, kind, name, size, file, preview?, width?, height?, thumb? };
 * call releaseAttachment(item) when it's no longer shown.
 */
export async function prepareAttachment(picked) {
  const name = picked.name || "photo";
  const key = `a${(nextKey += 1)}`;
  if (IMAGE_TYPES.includes(picked.type)) {
    let size;
    try {
      size = await dimensions(picked);
    } catch {
      return { error: `Couldn't read ${name}.` };
    }
    const file = await shrinkImage(picked, FULL);
    if (file.size > MAX_IMAGE_BYTES) return { error: `${name} is too big. Photos can be up to 8 MB.` };
    const preview = await shrinkImage(picked, previewFor(size));
    return {
      item: {
        key,
        kind: "image",
        name,
        size: file.size,
        file,
        // Small pictures (and GIFs) are shown as they are.
        preview: preview === picked || preview.size >= file.size ? null : preview,
        ...size,
        thumb: URL.createObjectURL(preview),
      },
    };
  }
  if (picked.type.startsWith("image/")) return { error: `${name}: use a PNG, JPEG, WebP or GIF picture.` };
  if (!FILE_EXTENSIONS.includes(extensionOf(name))) return { error: `${name}: that file type isn't supported.` };
  if (!picked.size) return { error: `${name} is empty.` };
  if (picked.size > MAX_FILE_BYTES) return { error: `${name} is too big. Files can be up to 13 MB.` };
  return { item: { key, kind: "file", name, size: picked.size, file: picked } };
}

export const releaseAttachment = (item) => item.thumb && URL.revokeObjectURL(item.thumb);
