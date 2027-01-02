import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronRight, Loader2, Search, X } from "lucide-react";
import Button from "../ui/Button";
import { SECTION_ICONS, useGlobalSearch } from "../../utils/useGlobalSearch";

/**
 * Phone search (below md): a button that opens a full-screen search over the
 * blurred page. Suggestions show right away and results update as you type.
 */
export default function SearchOverlay() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const inputRef = useRef(null);
  const { query, setQuery, trimmed, isQuery, items, loading, waiting, suggestError } = useGlobalSearch(open);

  const show = () => {
    // iOS only raises the keyboard if the focus happens inside the tap itself.
    flushSync(() => setOpen(true));
    inputRef.current?.focus();
  };

  const onOpenChange = (next) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  const go = (item) => {
    onOpenChange(false);
    navigate(item.to);
  };

  const sections = [];
  items.forEach((item) => {
    const last = sections[sections.length - 1];
    if (last?.name === item.section) last.items.push(item);
    else sections.push({ name: item.section, items: [item] });
  });

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Search"
        data-guide="search-open"
        aria-haspopup="dialog"
        onClick={show}
        className="h-10 w-10 text-gray-700 hover:bg-[color:var(--hover)] hover:text-green-800 md:hidden"
      >
        <Search className="h-5 w-5" />
      </Button>

      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            inputRef.current?.focus();
          }}
          className="fixed inset-0 z-50 flex flex-col bg-gradient-to-b from-white/80 via-green-50/70 to-white/60 backdrop-blur-2xl focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
        >
          <DialogPrimitive.Title className="sr-only">Search CourseHub</DialogPrimitive.Title>

          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (isQuery && !loading && items[0]) go(items[0]);
            }}
            className="flex shrink-0 items-center gap-3 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+1rem)]"
          >
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2 text-gray-500" />
              <input
                ref={inputRef}
                type="text"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                aria-label="Search people, channels and posts"
                data-guide="search-box"
                placeholder="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-14 w-full rounded-2xl bg-white/90 pl-12 pr-12 !text-xl text-gray-900 shadow-lg ring-1 ring-black/5 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500"
              />
              {loading ? (
                <Loader2 className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin text-gray-400" />
              ) : (
                query && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("");
                      inputRef.current?.focus();
                    }}
                    className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center"
                  >
                    <span className="rounded-full bg-gray-400 p-1 text-white">
                      <X className="h-3.5 w-3.5" />
                    </span>
                  </button>
                )
              )}
            </div>
            <DialogPrimitive.Close className="shrink-0 py-3 text-base font-medium text-green-700 focus:outline-none focus-visible:underline">
              Cancel
            </DialogPrimitive.Close>
          </form>

          {/* The tall bottom padding lets the last results scroll clear of the keyboard. */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[45vh] pt-2" aria-live="polite">
            {waiting ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-green-600" aria-label="Loading" />
              </div>
            ) : items.length === 0 ? (
              <p className="px-4 py-10 text-center text-base text-gray-600">
                {isQuery
                  ? `No results for "${trimmed}"`
                  : suggestError
                    ? "Couldn't load suggestions. Type to search, or try again."
                    : "Type at least 2 letters to search people, channels and posts."}
              </p>
            ) : (
              <div role="listbox" data-guide="search-results" aria-label="Search results" className="space-y-6">
                {sections.map(({ name, items: rows }) => {
                  const SectionIcon = SECTION_ICONS[name];
                  return (
                    <div key={name} role="group" aria-label={name}>
                      <p className="flex items-center gap-1.5 px-1 pb-2 text-sm font-semibold text-gray-600">
                        <SectionIcon className="h-4 w-4" />
                        {name}
                      </p>
                      <div className="divide-y divide-gray-200/60 overflow-hidden rounded-3xl bg-white/80 shadow-sm ring-1 ring-black/5">
                        {rows.map((item) => {
                          const ItemIcon = item.icon;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              role="option"
                              aria-selected={false}
                              onClick={() => go(item)}
                              className="flex w-full items-center gap-4 px-4 py-3.5 text-left focus:outline-none focus-visible:bg-green-50 active:bg-green-100/70"
                            >
                              {item.image ? (
                                <img
                                  src={item.image}
                                  alt=""
                                  className={`h-12 w-12 shrink-0 bg-green-50 object-cover ${item.round ? "rounded-full" : "rounded-xl"}`}
                                />
                              ) : (
                                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-green-100 text-lg font-semibold text-green-700">
                                  {ItemIcon ? <ItemIcon className="h-6 w-6" /> : item.initial || "#"}
                                </span>
                              )}
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-base font-semibold text-gray-900">{item.title}</span>
                                {item.subtitle && (
                                  <span className="block truncate text-sm text-gray-600">{item.subtitle}</span>
                                )}
                              </span>
                              <ChevronRight className="h-5 w-5 shrink-0 text-gray-300" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
