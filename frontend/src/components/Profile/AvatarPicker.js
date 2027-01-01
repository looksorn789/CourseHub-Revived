import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, ChevronDown, ChevronLeft, Dices, Pencil, Search } from "lucide-react";
import Button from "../ui/Button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/Dialog";
import { cn } from "../../lib/utils";
import { avatarDataUrl, getAvatarCategories } from "../../utils/avatarUtils";

const ALL = "All";
const PREVIEW_SEED = "coursehub-preview";
const PAGE_SIZE = 24;
const SHUFFLE_RANGE = PAGE_SIZE * 3;

// Seeds are "avatar-0", "avatar-1", ... (already saved on existing profiles).
const seedAt = (i) => `avatar-${i}`;
const indexOfSeed = (seed) => {
  const m = /^avatar-(\d+)$/.exec(seed || "");
  return m ? Number(m[1]) : -1;
};
// Enough pages for the given avatar to be in the grid.
const pagesFor = (seed) => Math.max(1, Math.ceil((indexOfSeed(seed) + 1) / PAGE_SIZE));

// Generated SVGs are cached so going back to a style doesn't redraw it.
const urlCache = new Map();
const cachedUrl = (style, seed) => {
  const key = `${style}:${seed}`;
  if (!urlCache.has(key)) {
    if (urlCache.size > 3000) urlCache.clear();
    urlCache.set(key, avatarDataUrl({ style, seed }));
  }
  return urlCache.get(key);
};

/** Mounted only while the dialog is open, so every opening starts fresh. */
function PickerBody({ value, currentUrl, onCancel, onConfirm }) {
  const categories = useMemo(getAvatarCategories, []);
  const groups = useMemo(() => [ALL, ...new Set(categories.map((c) => c.group))], [categories]);

  const known = categories.some((c) => c.id === value?.style);
  const [draft, setDraft] = useState(known ? { style: value.style, seed: value.seed } : null);
  const [view, setView] = useState(() => ({
    style: known ? value.style : categories[0]?.id,
    pages: known ? pagesFor(value.seed) : 1,
  }));
  // Phones show one step at a time; from sm up both are side by side.
  const [step, setStep] = useState("styles");
  const [group, setGroup] = useState(ALL);
  const [query, setQuery] = useState("");
  const facesRef = useRef(null);

  const labelOf = (id) => categories.find((c) => c.id === id)?.label || id;
  const visible = categories.filter(
    (c) =>
      (group === ALL || c.group === group) &&
      c.label.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const faces = Array.from({ length: view.pages * PAGE_SIZE }, (_, i) => seedAt(i));

  // Bring the picked face into view when the style changes or on a shuffle.
  useEffect(() => {
    const box = facesRef.current;
    if (!box) return;
    const picked = box.querySelector('[aria-pressed="true"]');
    if (picked) picked.scrollIntoView({ block: "center" });
    else box.scrollTop = 0;
    // Only on style/step changes: tapping a face must not move the grid.
  }, [view.style, step]);

  const openStyle = (style) => {
    setView({ style, pages: draft?.style === style ? pagesFor(draft.seed) : 1 });
    setStep("faces");
  };

  const shuffle = () => {
    const pool = visible.length ? visible : categories;
    const style = pool[Math.floor(Math.random() * pool.length)].id;
    const seed = seedAt(Math.floor(Math.random() * SHUFFLE_RANGE));
    setDraft({ style, seed });
    setView({ style, pages: pagesFor(seed) });
  };

  const previewUrl = draft ? cachedUrl(draft.style, draft.seed) : currentUrl;

  return (
    <>
      {/* Live preview */}
      <div className="flex shrink-0 items-center gap-4 bg-gradient-to-br from-green-700 via-green-600 to-lime-500 dark:to-green-500 py-5 pl-5 pr-12 text-white sm:gap-6 sm:px-8 sm:py-6">
        <motion.div
          key={previewUrl || "none"}
          initial={{ scale: 0.8, rotate: -8 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 320, damping: 16 }}
          className="h-24 w-24 shrink-0 overflow-hidden rounded-full bg-white shadow-xl ring-4 ring-white/50 sm:h-32 sm:w-32"
        >
          {previewUrl && <img src={previewUrl} alt="Your avatar preview" className="h-full w-full" />}
        </motion.div>
        <div className="min-w-0">
          <DialogTitle className="text-xl font-bold sm:text-2xl">Pick your avatar</DialogTitle>
          <DialogDescription className="mt-0.5 text-sm text-green-50">
            {draft ? `${labelOf(draft.style)} style` : "Choose a style to get started"}
          </DialogDescription>
          <button
            type="button"
            onClick={shuffle}
            data-guide="avatar-shuffle"
            className="mt-3 inline-flex items-center rounded-full bg-white px-4 py-2 text-sm font-semibold text-green-800 shadow transition hover:bg-green-50 active:scale-95 focus:outline-none focus-visible:ring-4 focus-visible:ring-white/50"
          >
            <Dices className="mr-2 h-4 w-4" />
            Surprise me
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Styles */}
        <section
          aria-label="Avatar styles"
          className={cn(
            "min-h-0 w-full flex-col sm:flex sm:w-72 sm:shrink-0 sm:border-r sm:border-gray-100",
            step === "styles" ? "flex" : "hidden",
          )}
        >
          <div className="space-y-3 p-4 pb-3">
            <div className="flex flex-wrap gap-1.5">
              {groups.map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={group === g}
                  onClick={() => setGroup(g)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                    group === g ? "bg-green-600 text-white" : "bg-green-50 text-green-700 hover:bg-green-100",
                  )}
                >
                  {g}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search styles"
                aria-label="Search avatar styles"
                className="h-10 w-full rounded-full bg-gray-100 pl-9 pr-3 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
              />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
            {visible.length === 0 && (
              <p className="py-8 text-center text-sm text-gray-500">No styles match "{query}".</p>
            )}
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-2">
              {visible.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openStyle(c.id)}
                  className={cn(
                    "relative flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border-2 p-2.5 text-xs font-medium transition active:scale-95",
                    draft?.style === c.id
                      ? "border-green-500 bg-green-50 text-green-800"
                      : "border-transparent bg-gray-50 text-gray-700 hover:border-green-200",
                    view.style === c.id && draft?.style !== c.id && "sm:border-green-300",
                  )}
                >
                  <img
                    src={cachedUrl(c.id, PREVIEW_SEED)}
                    alt=""
                    className="h-16 w-16 rounded-full bg-white"
                  />
                  <span className="w-full truncate text-center">{c.label}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Faces */}
        <section
          aria-label={`${labelOf(view.style)} avatars`}
          className={cn("min-h-0 min-w-0 flex-1 flex-col sm:flex", step === "faces" ? "flex" : "hidden")}
        >
          <div className="flex items-center gap-2 px-4 py-3">
            <button
              type="button"
              onClick={() => setStep("styles")}
              className="inline-flex items-center rounded-full bg-green-50 py-1.5 pl-2 pr-3 text-sm font-medium text-green-700 hover:bg-green-100 sm:hidden"
            >
              <ChevronLeft className="mr-0.5 h-4 w-4" />
              Styles
            </button>
            <h3 className="min-w-0 truncate font-semibold text-gray-900">{labelOf(view.style)}</h3>
          </div>
          <div ref={facesRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-1">
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {faces.map((seed) => {
                const picked = draft?.style === view.style && draft?.seed === seed;
                return (
                  <button
                    key={`${view.style}:${seed}`}
                    type="button"
                    aria-pressed={picked}
                    aria-label={`${labelOf(view.style)} avatar ${indexOfSeed(seed) + 1}`}
                    onClick={() => setDraft({ style: view.style, seed })}
                    className={cn(
                      "relative aspect-square rounded-2xl border-2 p-2 transition active:scale-95",
                      picked
                        ? "border-green-500 bg-green-50 shadow-md"
                        : "border-transparent bg-gray-50 hover:border-green-200 hover:bg-green-50",
                    )}
                  >
                    <img src={cachedUrl(view.style, seed)} alt="" className="h-full w-full rounded-full" />
                    {picked && (
                      <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-green-600 text-white ring-2 ring-white">
                        <Check className="h-4 w-4" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setView((v) => ({ ...v, pages: v.pages + 1 }))}
              className="mx-auto mt-4 flex items-center rounded-full bg-green-50 px-5 py-2 text-sm font-medium text-green-700 hover:bg-green-100"
            >
              <ChevronDown className="mr-1.5 h-4 w-4" />
              Show more
            </button>
          </div>
        </section>
      </div>

      <div className="flex shrink-0 gap-3 border-t border-gray-100 bg-white px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:justify-end">
        <Button variant="outline" className="h-14 flex-1 rounded-full text-base font-semibold sm:h-11 sm:flex-none sm:px-6 sm:text-sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          className="h-14 flex-[2] rounded-full bg-green-600 text-base font-semibold text-white hover:bg-green-700 sm:h-11 sm:flex-none sm:px-8 sm:text-sm"
          disabled={!draft}
          data-guide="avatar-use"
          onClick={() => onConfirm({ ...draft, url: cachedUrl(draft.style, draft.seed) })}
        >
          Use this avatar
        </Button>
      </div>
    </>
  );
}

/**
 * The profile picture with a "Change avatar" button that opens the picker:
 * full screen on phones, a large window from sm up. Shared by profile setup
 * and Settings.
 *
 * @param {{style: string, seed: string} | null} value - The saved/selected avatar.
 * @param {string | null} url - The image to show now.
 * @param {React.ReactNode} fallback - Shown when there is no image.
 * @param {(avatar: {style: string, seed: string, url: string}) => void} onSelect
 */
export default function AvatarPicker({ value, url, fallback, onSelect }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col items-center gap-4">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Change avatar"
        data-guide="avatar-open"
        className="relative rounded-full transition hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-4 focus-visible:ring-green-300"
      >
        <span className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-gray-100 text-3xl font-semibold text-gray-500 ring-4 ring-green-500 ring-offset-4">
          {url ? <img src={url} alt="Your avatar" className="h-full w-full object-cover" /> : fallback}
        </span>
        <span className="absolute -bottom-1 -right-1 flex h-10 w-10 items-center justify-center rounded-full bg-green-600 text-white shadow-lg ring-4 ring-white">
          <Pencil className="h-4 w-4" />
        </span>
      </button>
      <Button
        type="button"
        variant="outline"
        className="rounded-full border-green-600 px-5 text-green-700 hover:bg-green-50"
        onClick={() => setOpen(true)}
      >
        {url ? "Change avatar" : "Choose your avatar"}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-dvh w-screen max-w-none flex-col gap-0 overflow-hidden border-0 bg-white p-0 sm:h-[85vh] sm:w-[calc(100vw-3rem)] sm:max-w-4xl sm:rounded-3xl [&>button:last-child]:text-white [&>button:last-child]:opacity-100 [&>button:last-child]:!bg-transparent [&>button:last-child>svg]:h-5 [&>button:last-child>svg]:w-5">
          <PickerBody
            value={value}
            currentUrl={url}
            onCancel={() => setOpen(false)}
            onConfirm={(avatar) => {
              onSelect(avatar);
              setOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
