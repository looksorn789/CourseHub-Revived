import { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Download, FileText, ImageOff, X } from "lucide-react";
import { extensionOf, formatSize } from "../../utils/chatAttachments";

const isImage = (a) => a.kind === "image";

/* ---------------- Before sending ---------------- */

/** What's about to be sent, above the message box. */
export function AttachmentTray({ items, onRemove, disabled }) {
  if (!items.length) return null;
  return (
    <ul aria-label="Attachments to send" className="flex gap-2 overflow-x-auto border-t border-[color:var(--rule)] px-3 pb-1 pt-3">
      {items.map((item) => (
        <li key={item.key} className="relative shrink-0">
          {isImage(item) ? (
            <img src={item.thumb} alt={item.name} className="h-20 w-20 rounded-xl bg-gray-100 object-cover" />
          ) : (
            <span className="flex h-20 w-44 items-center gap-2 rounded-xl border border-[color:var(--rule)] px-3">
              <FileText className="h-6 w-6 shrink-0 text-green-700" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-gray-900">{item.name}</span>
                <span className="block text-xs text-gray-600">{formatSize(item.size)}</span>
              </span>
            </span>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRemove(item)}
            aria-label={`Remove ${item.name}`}
            className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/* ---------------- In a message ---------------- */

function Picture({ image, onOpen, className = "", style }) {
  const [broken, setBroken] = useState(false);
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={broken}
      aria-label={`Open photo ${image.name}`}
      style={style}
      className={`relative block overflow-hidden bg-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 enabled:cursor-zoom-in ${className}`}
    >
      {broken || !image.preview_url ? (
        <span className="flex h-full w-full items-center justify-center text-gray-400">
          <ImageOff className="h-6 w-6" />
        </span>
      ) : (
        <img
          src={image.preview_url}
          alt={image.name}
          decoding="async"
          onError={() => setBroken(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </button>
  );
}

/**
 * One photo keeps its shape and fills the message column up to a limit, so it
 * fits the small window, the full page and phones alike. It's never stretched
 * past its real size, and very long or wide pictures are cropped (the full
 * picture shows on tap). The space is reserved before it loads.
 */
function singleStyle({ width, height }) {
  const ratio = width && height ? Math.min(2.4, Math.max(0.56, width / height)) : 4 / 3;
  const natural = width ? `${Math.max(width, 128)}px` : "26rem";
  return { aspectRatio: String(ratio), width: `min(100%, 26rem, ${(22 * ratio).toFixed(2)}rem, ${natural})` };
}

export function MessageAttachments({ attachments }) {
  const [viewing, setViewing] = useState(null);
  const images = attachments.filter(isImage);
  const files = attachments.filter((a) => !isImage(a));

  return (
    <>
      {images.length === 1 && (
        <Picture image={images[0]} onOpen={() => setViewing(0)} style={singleStyle(images[0])} className="rounded-xl" />
      )}
      {images.length > 1 && (
        <div className="grid w-full max-w-[26rem] grid-cols-2 gap-1 overflow-hidden rounded-xl">
          {images.map((image, i) => (
            <Picture
              key={image.url || i}
              image={image}
              onOpen={() => setViewing(i)}
              // An odd one out gets the full width.
              className={images.length % 2 && i === 0 ? "col-span-2 aspect-[2/1]" : "aspect-square"}
            />
          ))}
        </div>
      )}
      {files.map((file, i) => (
        <a
          key={file.url || i}
          href={file.url || undefined}
          target="_blank"
          rel="noreferrer"
          className="flex w-64 max-w-full items-center gap-3 rounded-xl border border-[color:var(--rule)] bg-[var(--sheet)] p-3 transition-colors hover:border-green-700"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-100 text-[11px] font-bold uppercase text-green-800">
            {extensionOf(file.name).slice(0, 5)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-gray-900">{file.name}</span>
            <span className="block text-xs text-gray-600">{formatSize(file.size)}</span>
          </span>
          <Download className="h-5 w-5 shrink-0 text-gray-400" />
        </a>
      ))}
      <PhotoViewer images={images} index={viewing} onChange={setViewing} />
    </>
  );
}

/** Full screen, high resolution. Arrow keys or buttons move between photos. */
function PhotoViewer({ images, index, onChange }) {
  const open = index !== null;
  const image = open ? images[index] : null;
  const many = images.length > 1;
  const move = (step) => onChange((index + step + images.length) % images.length);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => setLoaded(false), [index]);
  const round = "flex h-11 w-11 items-center justify-center rounded-full bg-snow/15 text-white backdrop-blur hover:bg-snow/30";

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && onChange(null)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onKeyDown={(e) => {
            if (!many) return;
            if (e.key === "ArrowRight") move(1);
            if (e.key === "ArrowLeft") move(-1);
          }}
          className="fixed inset-0 z-[60] flex flex-col bg-black focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          <div className="flex items-center gap-3 px-3 pb-2 pt-[calc(env(safe-area-inset-top)+0.75rem)] text-white">
            <DialogPrimitive.Title className="min-w-0 flex-1 truncate pl-1 text-sm font-medium">
              {image?.name}
              {many && <span className="ml-2 text-white/60">{index + 1} of {images.length}</span>}
            </DialogPrimitive.Title>
            <a href={image?.url && `${image.url}&download=${encodeURIComponent(image.name)}`} aria-label="Download photo" className={round}>
              <Download className="h-5 w-5" />
            </a>
            <DialogPrimitive.Close aria-label="Close photo" className={round}>
              <X className="h-5 w-5" />
            </DialogPrimitive.Close>
          </div>
          {image && (
            <div
              className="relative min-h-0 flex-1"
              onClick={(e) => e.target === e.currentTarget && onChange(null)}
            >
              {/* The chat version shows right away while the big one loads. */}
              {!loaded && (
                <img src={image.preview_url} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
              )}
              <img
                key={image.url}
                src={image.url}
                alt={image.name}
                onLoad={() => setLoaded(true)}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              />
              {many && (
                <>
                  <button type="button" aria-label="Previous photo" onClick={() => move(-1)} className={`${round} absolute left-3 top-1/2 -translate-y-1/2`}>
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <button type="button" aria-label="Next photo" onClick={() => move(1)} className={`${round} absolute right-3 top-1/2 -translate-y-1/2`}>
                    <ChevronRight className="h-6 w-6" />
                  </button>
                </>
              )}
            </div>
          )}
          <div className="h-[calc(env(safe-area-inset-bottom)+0.75rem)] shrink-0" />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
