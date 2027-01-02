import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import PostService from "../../services/postService";
import { shrinkImage, IMAGE_LIMITS } from "../../utils/imageResize";

export const MAX_POST_IMAGES = 4; // same as the API (routes/post.py)
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

/** Photo grid for a post card or the full post view. */
export function PostImageGrid({ images = [], className = "" }) {
  if (!images.length) return null;
  if (images.length === 1) {
    // One picture is shown whole, not cropped.
    return (
      <a
        href={images[0]}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={`block w-fit ${className}`}
      >
        <img
          src={images[0]}
          alt="Attachment"
          loading="lazy"
          decoding="async"
          className="max-h-[32rem] max-w-full rounded-lg"
        />
      </a>
    );
  }
  return (
    <div
      className={`grid grid-cols-2 gap-1.5 overflow-hidden rounded-lg ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {images.map((url, i) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noreferrer"
          className={`block bg-gray-100 ${images.length === 3 && i === 0 ? "row-span-2" : ""}`}
        >
          <img
            src={url}
            alt={`Attachment ${i + 1} of ${images.length}`}
            loading="lazy"
            decoding="async"
            className="aspect-square h-full w-full object-cover"
          />
        </a>
      ))}
    </div>
  );
}

/** Addresses to show a picker value's photos with: { kept, added }. */
export function usePhotoUrls({ existing, removed, added }) {
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    const made = added.map((f) => URL.createObjectURL(f));
    setUrls(made);
    return () => made.forEach((u) => URL.revokeObjectURL(u));
  }, [added]);
  return { kept: existing.filter((u) => !removed.includes(u)), added: urls };
}

/**
 * Pick photos for a post. Existing photos (when editing) can be removed;
 * new files are previewed and uploaded by the parent after the post saves.
 *
 * value: { existing: string[], removed: string[], added: File[] }
 */
export function PostImagePicker({ value, onChange, disabled }) {
  const inputRef = useRef(null);
  const [error, setError] = useState("");
  const { kept, added: previews } = usePhotoUrls(value);
  const total = kept.length + value.added.length;

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    const room = MAX_POST_IMAGES - total;
    const ok = [];
    for (const picked of files) {
      if (!ACCEPTED_TYPES.includes(picked.type)) {
        setError("Use PNG, JPEG, WebP or GIF images.");
        continue;
      }
      // Shrink large photos first so they load fast (and fit the size limit).
      const file = await shrinkImage(picked, IMAGE_LIMITS.post);
      if (file.size > MAX_BYTES) {
        setError("Each photo must be 5 MB or smaller.");
        continue;
      }
      ok.push(file);
    }
    if (ok.length > room) setError(`A post can have up to ${MAX_POST_IMAGES} photos.`);
    else if (ok.length === files.length) setError("");
    if (ok.length && room > 0) onChange({ ...value, added: [...value.added, ...ok.slice(0, room)] });
  };

  const photos = [
    ...kept.map((url) => ({ url, remove: () => onChange({ ...value, removed: [...value.removed, url] }) })),
    ...previews.map((url, i) => ({
      url,
      remove: () => onChange({ ...value, added: value.added.filter((_, j) => j !== i) }),
    })),
  ];

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {photos.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {photos.map(({ url, remove }, i) => (
            <li key={url} className="relative">
              <img src={url} alt={`Attached ${i + 1}`} className="h-16 w-16 rounded-md object-cover" />
              <button
                type="button"
                aria-label={`Remove photo ${i + 1}`}
                disabled={disabled}
                onClick={remove}
                className="absolute -right-2.5 -top-2.5 rounded-full border border-[color:var(--rule-strong)] bg-[var(--sheet)] p-1 text-gray-600 hover:text-red-600 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {total < MAX_POST_IMAGES && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="group inline-flex h-10 items-center gap-2 rounded text-sm font-medium text-green-800 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
        >
          <ImagePlus className="h-5 w-5" aria-hidden="true" />
          <span className="underline-offset-4 group-hover:underline">{total ? "Add another photo" : "Add photos"}</span>
          <span className="font-normal text-gray-500">{total ? `${total} of ${MAX_POST_IMAGES}` : `up to ${MAX_POST_IMAGES}`}</span>
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPTED_TYPES.join(",")}
        className="hidden"
        aria-label="Upload post photos"
        onChange={handleFiles}
      />
      {error && <p role="alert" className="w-full text-sm text-red-600">{error}</p>}
    </div>
  );
}

export const imageChangesFor = (images = []) => ({ existing: images, removed: [], added: [] });

/**
 * Apply picker changes to a saved post. Returns { images, errors } where
 * images is the post's photo list afterwards (null if nothing changed).
 */
export async function applyPostImageChanges(postId, changes) {
  if (!changes || (!changes.removed.length && !changes.added.length)) {
    return { images: null, errors: [] };
  }
  let images = changes.existing.filter((u) => !changes.removed.includes(u));
  const errors = [];
  for (const url of changes.removed) {
    const { data, error } = await PostService.removePostImage(postId, url);
    if (error) errors.push(error);
    else images = data.images;
  }
  for (const file of changes.added) {
    const { data, error } = await PostService.uploadPostImage(postId, file);
    if (error) errors.push(`${file.name}: ${error}`);
    else images = data.images;
  }
  return { images, errors };
}
