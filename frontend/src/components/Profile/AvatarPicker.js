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
      <div className="flex shrink-0 items-center gap-4 border-b border-[color:var(--rule)] py-5 pl-5 pr-12 sm:gap-6 sm:px-8 sm:py-6">
        <motion.div
          key={previewUrl || "none"}
          initial={{ scale: 0.8, rotate: -8 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 320, damping: 16 }}
          className="h-24 w-24 shrink-0 overflow-hidden rounded-full bg-green-100 sm:h-28 sm:w-28"
        >
          {previewUrl && <img src={previewUrl} alt="Your avatar preview" className="h-full w-full" />}
        </motion.div>
        <div className="min-w-0">
          <DialogTitle className="font-display text-2xl font-semibold tracking-tight text-green-900 sm:text-3xl">Pick your avatar</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-gray-600">
            {draft ? `${labelOf(draft.style)} style` : "Choose a style to get started"}
          </DialogDescription>
          <button
            type="button"
            onClick={shuffle}
            data-guide="avatar-shuffle"
            className="mt-3 inline-flex h-10 items-center rounded-xl border border-[color:var(--rule-strong)] px-4 text-sm font-semibold text-green-800 transition hover:bg-[color:var(--hover)] active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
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
            "min-h-0 w-full flex-col sm:flex sm:w-72 sm:shrink-0 sm:border-r sm:border-[color:var(--rule)]",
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
                    group === g ? "bg-green-700 text-snow" : "text-gray-700 hover:bg-[color:var(--hover)]",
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
                className="h-10 w-full rounded-xl border border-[color:var(--rule-strong)] bg-transparent pl-9 pr-3 text-sm focus:border-green-700 focus:outline-none"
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
                      ? "border-green-700 bg-green-50 text-green-800"
                      : "border-transparent text-gray-700 hover:bg-[color:var(--hover)]",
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
              className="inline-flex h-10 items-center pr-3 text-sm font-medium text-green-800 sm:hidden"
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
                        ? "border-green-700 bg-green-50"
                        : "border-transparent hover:bg-[color:var(--hover)]",
                    )}
                  >
                    <img src={cachedUrl(view.style, seed)} alt="" className="h-full w-full rounded-full" />
                    {picked && (
                      <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-green-700 text-snow">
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
              className="mx-auto mt-4 flex h-10 items-center rounded-xl border border-[color:var(--rule-strong)] px-5 text-sm font-medium text-green-800 hover:bg-[color:var(--hover)]"
            >
              <ChevronDown className="mr-1.5 h-4 w-4" />
              Show more
            </button>
          </div>
        </section>
      </div>

      <div className="flex shrink-0 gap-3 border-t border-[color:var(--rule)] px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:justify-end">
        <Button variant="ghost" className="h-12 flex-1 rounded-xl text-base text-gray-600 hover:bg-transparent hover:text-green-800 sm:h-11 sm:flex-none sm:px-4 sm:text-sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          className="h-12 flex-[2] rounded-xl bg-green-700 text-base font-semibold text-snow hover:bg-green-800 sm:h-11 sm:flex-none sm:px-8 sm:text-sm"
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
 * and editing your profile, where `badge` puts a pencil on the picture instead.
 *
 * @param {{style: string, seed: string} | null} value - The saved/selected avatar.
 * @param {string | null} url - The image to show now.
 * @param {React.ReactNode} fallback - Shown when there is no image.
 * @param {(avatar: {style: string, seed: string, url: string}) => void} onSelect
 */
export default function AvatarPicker({ value, url, fallback, onSelect, badge = false }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex items-center gap-5">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Change avatar"
        data-guide="avatar-open"
        className="relative shrink-0 rounded-full transition active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2"
      >
        <span className={`flex items-center justify-center overflow-hidden rounded-full bg-green-100 text-2xl font-semibold text-green-800 ${badge ? "h-20 w-20 sm:h-28 sm:w-28" : "h-24 w-24"}`}>
          {url ? <img src={url} alt="Your avatar" className="h-full w-full object-cover" /> : fallback}
        </span>
        {badge && (
          <span className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[color:var(--desk)] bg-green-700 text-snow">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}
      </button>
      {!badge && <Button
        type="button"
        variant="outline"
        className="h-10 rounded-xl border-[color:var(--rule-strong)] bg-transparent px-4 font-semibold text-green-800 shadow-none hover:bg-[color:var(--hover)] hover:text-green-800"
        onClick={() => setOpen(true)}
      >
        {url ? "Change avatar" : "Choose your avatar"}
      </Button>}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-dvh w-screen max-w-none flex-col gap-0 overflow-hidden border-0 bg-[var(--sheet)] p-0 sm:h-[85vh] sm:w-[calc(100vw-3rem)] sm:max-w-4xl sm:rounded-2xl [&>button:last-child]:opacity-100 [&>button:last-child]:!bg-transparent [&>button:last-child>svg]:h-5 [&>button:last-child>svg]:w-5">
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
