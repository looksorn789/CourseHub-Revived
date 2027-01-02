import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import PostService from "../../services/postService";
import { fetchCached, getCached } from "../../utils/queryCache";

const MAX_TAGS = 5;
const MAX_SUGGESTIONS = 6;
const POPULAR = "posts:tags:popular"; // shared with the Home sidebar

const clean = (text) => text.trim().replace(/^#+/, "").trim();
const has = (tags, tag) => tags.some((t) => t.toLowerCase() === tag.toLowerCase());

/** The tags plus what's typed, unless it's empty, already there or one too many. */
export const withTag = (tags, text) => {
  const tag = clean(text);
  return tag && !has(tags, tag) && tags.length < MAX_TAGS ? [...tags, tag] : tags;
};

/** Tap a popular tag, or type: matching tags show up, or add your own. */
export default function TagPicker({ tags, onChange, text, onTextChange, disabled }) {
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  const [popular, setPopular] = useState(() => getCached(POPULAR) ?? []);

  useEffect(() => {
    let gone = false;
    fetchCached(POPULAR, () => PostService.getPopularTags(12))
      .then((list) => !gone && setPopular(list))
      .catch(() => {}); // typing your own still works
    return () => {
      gone = true;
    };
  }, []);

  const typed = clean(text);
  const full = tags.length >= MAX_TAGS;
  const matches = popular
    .map((t) => t.tag)
    .filter((t) => !has(tags, t) && t.toLowerCase().includes(typed.toLowerCase()))
    .slice(0, MAX_SUGGESTIONS);
  const isNew = typed && !has(tags, typed) && !has(matches, typed);
  const choices = isNew ? [typed, ...matches] : matches;

  const add = (tag) => {
    onChange(withTag(tags, tag));
    onTextChange("");
    inputRef.current?.focus({ preventScroll: true });
  };

  return (
    <div ref={boxRef} className="scroll-mb-6">
      <label htmlFor="post-tags" className="text-sm font-medium text-gray-700">
        Tags <span className="font-normal text-gray-500">{full ? "that's all 5" : "up to 5"}</span>
      </label>
      <div className="ink-field flex flex-wrap items-center gap-x-3">
        {tags.map((tag) => (
          <span key={tag} className="inline-flex max-w-full items-center text-base font-medium text-green-800">
            <span className="truncate"># {tag}</span>
            <button
              type="button"
              aria-label={`Remove the tag ${tag}`}
              disabled={disabled}
              onClick={() => onChange(tags.filter((t) => t !== tag))}
              className="rounded p-2 text-gray-500 hover:text-red-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id="post-tags"
          className="min-w-[7rem] flex-1 read-only:cursor-default"
          placeholder={tags.length ? "" : "What is it about?"}
          autoComplete="off"
          enterKeyHint="done"
          maxLength={50}
          readOnly={full}
          value={text}
          onFocus={() => boxRef.current?.scrollIntoView({ block: "nearest" })} // show the suggestions too
          onChange={(e) => (e.target.value.includes(",") ? add(e.target.value.replace(/,/g, "")) : onTextChange(e.target.value))}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter") {
              e.preventDefault(); // don't send the form
              if (typed) add(typed);
            } else if (e.key === "Backspace" && !text && tags.length) {
              onChange(tags.slice(0, -1));
            }
          }}
        />
      </div>
      {!full && choices.length > 0 && (
        <div role="group" aria-label={typed ? "Matching tags" : "Popular tags"} className="mt-2 flex flex-wrap gap-x-4">
          {choices.map((tag, i) => (
            <button
              key={tag}
              type="button"
              disabled={disabled}
              onClick={() => add(tag)}
              className="inline-flex h-9 max-w-full items-center gap-1 rounded text-sm text-gray-600 hover:text-green-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
            >
              <Plus className="h-3.5 w-3.5 shrink-0 text-green-700" aria-hidden="true" />
              <span className="truncate">{isNew && i === 0 ? `Add "${tag}"` : tag}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
