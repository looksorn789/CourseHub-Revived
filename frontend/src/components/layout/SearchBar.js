import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Search } from "lucide-react";
import { SECTION_ICONS, useGlobalSearch } from "../../utils/useGlobalSearch";

/**
 * Global search. Empty box: newest people + channels. Typing (2+ chars):
 * people, channels and posts.
 */
export default function SearchBar({ onNavigate, className = "" }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);

  const { query, setQuery, trimmed, isQuery, items, loading, waiting, suggestError } = useGlobalSearch(open);

  // Close when clicking outside.
  useEffect(() => {
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  useEffect(() => setActive(0), [items]);

  const go = (item) => {
    setOpen(false);
    setQuery("");
    navigate(item.to);
    onNavigate?.();
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && items[active]) {
      e.preventDefault();
      go(items[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
      e.currentTarget.blur();
    }
  };

  let lastSection = null;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <input
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls="search-results"
        aria-label="Search CourseHub"
        data-guide="search-box"
        placeholder="Search people, channels, posts"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="h-10 w-full rounded-xl border border-[color:var(--rule)] bg-[color:var(--sheet)] pl-10 pr-9 text-sm focus:border-green-600 focus:outline-none focus:ring-1 focus:ring-green-500"
      />
      {loading && (
        <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-gray-400" />
      )}

      {open && (
        <div
          id="search-results"
          data-guide="search-results"
          role="listbox"
          className="absolute left-0 right-0 top-12 z-50 max-h-[70vh] overflow-y-auto rounded-2xl border border-gray-100 bg-white py-2 shadow-xl"
        >
          {waiting ? (
            <p className="px-4 py-3 text-sm text-gray-500">Loading…</p>
          ) : items.length === 0 ? (
            <p className="px-4 py-3 text-sm text-gray-500">
              {isQuery
                ? `No results for "${trimmed}"`
                : suggestError
                  ? "Couldn't load suggestions. Type to search, or try again."
                  : "No people or channels yet. Type at least 2 letters to search posts too."}
            </p>
          ) : (
            items.map((item, index) => {
              const header = item.section !== lastSection ? item.section : null;
              lastSection = item.section;
              const SectionIcon = SECTION_ICONS[item.section];
              const ItemIcon = item.icon;
              return (
                <div key={item.key}>
                  {header && (
                    <p className="flex items-center gap-1.5 px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                      <SectionIcon className="h-3 w-3" />
                      {header}
                    </p>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === active}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => go(item)}
                    className={`flex w-full items-center gap-3 px-4 py-2 text-left ${
                      index === active ? "bg-green-50" : "hover:bg-gray-50"
                    }`}
                  >
                    {item.image ? (
                      <img
                        src={item.image}
                        alt=""
                        className={`h-8 w-8 shrink-0 object-cover ${item.round ? "rounded-full" : "rounded-md"}`}
                      />
                    ) : (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-green-100 text-xs font-semibold text-green-700">
                        {ItemIcon ? <ItemIcon className="h-4 w-4" /> : item.initial || "#"}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-gray-900">{item.title}</span>
                      {item.subtitle && (
                        <span className="block truncate text-xs text-gray-500">{item.subtitle}</span>
                      )}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
