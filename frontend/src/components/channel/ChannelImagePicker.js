import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { forumService } from "../../services/forumService";
import { shrinkImage, IMAGE_LIMITS } from "../../utils/imageResize";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/Dialog";

const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
// Same limits as the API (backend/routes/forum.py CHANNEL_IMAGE_KINDS).
const MAX_BYTES = { avatar: 2 * 1024 * 1024, banner: 5 * 1024 * 1024 };

/** Check a picked file and shrink it. Returns { file } or { error }. */
async function prepareImage(picked, kind) {
  if (!ACCEPTED_TYPES.includes(picked.type)) return { error: "Use a PNG, JPEG, WebP or GIF image." };
  // Shrink large photos first so they load fast (and fit the size limit).
  const file = await shrinkImage(picked, IMAGE_LIMITS[kind]);
  if (file.size > MAX_BYTES[kind]) {
    return { error: `Image must be ${MAX_BYTES[kind] / (1024 * 1024)} MB or smaller.` };
  }
  return { file };
}

/**
 * Owner shortcut on the channel page: hovering the icon or banner (mouse only)
 * shows a picture button; picking a file replaces the image right away.
 * Fills its nearest positioned parent.
 */
export function ChannelImageHoverEdit({ kind, channelId, onSaved, className = "" }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const label = kind === "banner" ? "Change banner" : "Change icon";

  const handleFile = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    setBusy(true);
    try {
      const { file, error } = await prepareImage(picked, kind);
      if (error) {
        toast.error(error);
        return;
      }
      const { urls, errors } = await applyChannelImageChanges(channelId, { [kind]: { file, removed: false } });
      if (errors.length) toast.error(errors[0]);
      else onSaved(urls);
    } catch {
      toast.error("Couldn't read that image.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        aria-label={label}
        title={label}
        className={`absolute inset-0 hidden items-center justify-center bg-black/40 text-white transition-opacity duration-200 hover:opacity-100 focus:outline-none focus-visible:opacity-100 focus-visible:ring-4 focus-visible:ring-green-500 [@media(hover:hover)_and_(pointer:fine)]:flex ${
          busy ? "opacity-100" : "opacity-0"
        } ${className}`}
      >
        <span className="flex items-center gap-2 rounded-full bg-black/50 p-3 text-sm font-semibold">
          {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImagePlus className="h-6 w-6" />}
          {kind === "banner" && <span className="pr-1">{busy ? "Uploading…" : label}</span>}
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        className="hidden"
        onChange={handleFile}
        aria-label={`${label} file`}
      />
    </>
  );
}

/**
 * Pick, preview and remove a channel icon ("avatar") or banner.
 * The parent keeps the chosen file and uploads it on save via
 * applyChannelImageChanges().
 *
 * value: { file: File|null, removed: boolean }
 */
export function ChannelImagePicker({ kind, label, currentUrl, value, onChange, disabled }) {
  const inputRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [enlarged, setEnlarged] = useState(false);

  useEffect(() => {
    if (!value.file) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(value.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value.file]);

  const handleFile = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (!picked) return;
    const { file, error: problem } = await prepareImage(picked, kind);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    onChange({ file, removed: false });
  };

  const shown = preview || (!value.removed && currentUrl) || null;
  const isBanner = kind === "banner";

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-gray-700">{label}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={disabled && !shown}
          onClick={() => (shown ? setEnlarged(true) : inputRef.current?.click())}
          aria-label={`${shown ? "Enlarge" : "Upload"} ${label.toLowerCase()}`}
          className={`relative shrink-0 overflow-hidden ${shown ? "cursor-zoom-in" : ""} transition active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 border border-[color:var(--rule-strong)] ${
            isBanner ? "h-16 w-40 rounded-lg" : "h-16 w-16 rounded-2xl"
          }`}
        >
          {shown ? (
            <img src={shown} alt="" className="h-full w-full object-cover" />
          ) : (
            <ImagePlus className="mx-auto h-5 w-5 text-green-800" aria-hidden="true" />
          )}
        </button>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="inline-flex h-9 items-center rounded-lg border border-[color:var(--rule-strong)] px-3 text-sm font-medium text-green-800 hover:bg-[color:var(--hover)] disabled:opacity-50"
          >
            <ImagePlus className="mr-1.5 h-4 w-4" />
            {shown ? "Change" : "Upload"}
          </button>
          {shown && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setError("");
                onChange({ file: null, removed: Boolean(currentUrl) });
              }}
              className="inline-flex h-9 items-center px-2 text-sm text-gray-600 hover:text-red-600 disabled:opacity-50"
            >
              <Trash2 className="mr-1.5 h-4 w-4" />
              Remove
            </button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(",")}
          className="hidden"
          onChange={handleFile}
          aria-label={`Upload ${label}`}
        />
      </div>
      <p className="text-xs text-gray-500">
        PNG, JPEG, WebP or GIF, up to {MAX_BYTES[kind] / (1024 * 1024)} MB
        {isBanner ? " (wide images look best)" : ""}.
      </p>
      {error && <p className="text-xs text-red-600">{error}</p>}

      <Dialog open={enlarged} onOpenChange={setEnlarged}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-2xl rounded-3xl bg-white sm:rounded-3xl">
          <DialogTitle className="text-lg font-bold text-gray-900">{label}</DialogTitle>
          <img
            src={shown}
            alt={`${label} preview`}
            className={
              isBanner
                ? "max-h-[65dvh] w-full rounded-2xl bg-green-50 object-contain"
                : "mx-auto aspect-square w-full max-w-[min(24rem,60dvh)] rounded-3xl bg-green-50 object-cover"
            }
          />
          <DialogDescription className="sr-only">Enlarged {label.toLowerCase()}</DialogDescription>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export const emptyImageChange = () => ({ file: null, removed: false });

/**
 * Upload/remove the picked images for a channel.
 * Returns { urls: { avatar_url?, banner_url? }, errors: string[] }.
 */
export async function applyChannelImageChanges(forumId, changes) {
  const urls = {};
  const errors = [];
  for (const [kind, field, label] of [
    ["avatar", "avatar_url", "icon"],
    ["banner", "banner_url", "banner"],
  ]) {
    const change = changes[kind];
    if (!change) continue;
    if (change.file) {
      const { data, error } = await forumService.uploadForumImage(forumId, kind, change.file);
      if (error) errors.push(`Channel ${label}: ${error}`);
      else urls[field] = data[field];
    } else if (change.removed) {
      const { error } = await forumService.removeForumImage(forumId, kind);
      if (error) errors.push(`Channel ${label}: ${error}`);
      else urls[field] = null;
    }
  }
  return { urls, errors };
}
