import { useEffect, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/Dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/Select";
import { getCached, invalidateCached, setCached } from "../../utils/queryCache";
import { imageChangesFor, PostImagePicker, usePhotoUrls } from "./PostImages";
import PostPreview from "./PostPreview";
import TagPicker, { withTag } from "./TagPicker";
import "./PostModal.css";

const DRAFT = "draft:post"; // a new post you closed without publishing
const TYPES = [
  { value: "question", guide: "post-question", label: "Question", ask: "What's your question?" },
  { value: "discussion", guide: "post-discussion", label: "Discussion", ask: "What's on your mind?" },
];

// The server's rules.
function titleProblem(title) {
  if (title.length < 3 || title.length > 150) return "A title needs 3 to 150 characters.";
  if (!/^[a-zA-Z0-9\s\-_.,!?'"()]+$/.test(title)) return "A title can only have letters, numbers and basic punctuation.";
  return "";
}
function contentProblem(content) {
  if (content.length < 10) return "Write at least 10 characters.";
  if (content.length > 50000) return "That's too long: 50,000 characters at most.";
  return "";
}

/** Says which channel the post is in, and lets you change it if you have others. */
function PostingTo({ label, channel, channels, onChange }) {
  return (
    <div className="flex h-9 min-w-0 items-center gap-2 text-sm text-gray-600">
      <span id="posting-to" className="shrink-0">{label}</span>
      {channels.length > 1 ? (
        <Select value={channel._id} onValueChange={(id) => onChange(channels.find((c) => c._id === id))}>
          <SelectTrigger
            aria-labelledby="posting-to posting-channel"
            className="h-9 w-auto min-w-0 max-w-full gap-2 border-[color:var(--rule-strong)] font-semibold text-green-800 shadow-none"
          >
            <span id="posting-channel" className="truncate"><SelectValue /></span>
          </SelectTrigger>
          <SelectContent className="max-h-64">
            {channels.map((c) => (
              <SelectItem key={c._id} value={c._id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <span className="truncate font-semibold text-green-800">{channel.name}</span>
      )}
    </div>
  );
}

function PostForm({ initialData, channel, channels, onChannelChange, onSubmit, onClose }) {
  const editing = Boolean(initialData);
  const [start] = useState(() => initialData || getCached(DRAFT) || {});
  const [type, setType] = useState(start.type || "discussion");
  const [title, setTitle] = useState(start.title || "");
  const [content, setContent] = useState(start.content || "");
  const [tags, setTags] = useState(start.tags || []);
  const [newTag, setNewTag] = useState("");
  const [imageChanges, setImageChanges] = useState(() => imageChangesFor(initialData?.images));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { kept, added } = usePhotoUrls(imageChanges);

  const allTags = withTag(tags, newTag); // with one you typed but didn't add yet
  const written = Boolean(title || content || allTags.length || imageChanges.added.length);

  useEffect(() => {
    if (editing) return;
    const draftTags = withTag(tags, newTag);
    if (title || content || draftTags.length) setCached(DRAFT, { type, title, content, tags: draftTags });
    else invalidateCached(DRAFT);
  }, [editing, type, title, content, tags, newTag]);

  useEffect(() => setError(""), [title, content]);

  const startOver = () => {
    setTitle("");
    setContent("");
    setTags([]);
    setNewTag("");
    setImageChanges(imageChangesFor());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const problem = titleProblem(title.trim()) || contentProblem(content.trim());
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSubmit({
        type,
        title: title.trim(),
        content: content.trim(),
        tags: allTags,
        imageChanges, // applied by the parent after the post itself is saved
      });
      if (!editing) invalidateCached(DRAFT);
      toast.success(editing ? "Post updated" : "Your post is up");
      onClose();
    } catch (err) {
      setError(err.message || "Couldn't save your post. Please try again.");
      setSaving(false);
    }
  };

  const tab = (active) =>
    `inline-flex h-10 items-center gap-1.5 whitespace-nowrap px-2 text-sm font-medium ${active ? "text-green-800" : "text-gray-600"}`;
  const label = "text-sm font-medium text-gray-700";

  const preview = (
    <PostPreview title={title} content={content} tags={allTags} images={[...kept, ...added]} channelName={channel?.name} />
  );

  return (
    <div className="post-book">
      <form onSubmit={handleSubmit} className="post-page post-page-left">
        <div className="writing-area min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-6 pt-5 sm:px-8">
          <div>
            <DialogTitle className="pr-10 font-display text-3xl font-semibold tracking-tight text-green-900">
              {editing ? "Edit your post" : "Write a post"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Fill in the details. A preview shows how your post will look.
            </DialogDescription>
            {channel && (
              <div className="mt-2">
                <PostingTo
                  label={editing ? "Posted in" : "Posting to"}
                  channel={channel}
                  channels={channels}
                  onChange={onChannelChange}
                />
              </div>
            )}
          </div>

          <div role="radiogroup" aria-label="What kind of post is it?" className="flex gap-6">
            {TYPES.map((t) => (
              <label
                key={t.value}
                data-guide={t.guide}
                className={`cursor-pointer rounded py-1 text-base has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-green-600 ${
                  type === t.value ? "font-semibold text-green-800" : "text-gray-600 hover:text-green-800"
                }`}
              >
                <input
                  type="radio"
                  name="post-type"
                  value={t.value}
                  checked={type === t.value}
                  onChange={() => setType(t.value)}
                  className="sr-only"
                />
                <span className={type === t.value ? "ink-underline inline-block" : ""}>{t.label}</span>
              </label>
            ))}
          </div>

          <div>
            <label htmlFor="post-title" className={label}>Title</label>
            <div className="ink-field">
              <input
                id="post-title"
                data-guide="post-title"
                className="font-display font-semibold"
                maxLength={150}
                autoComplete="off"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="post-content" className={label}>Details</label>
            <textarea
              id="post-content"
              data-guide="post-content"
              className="lined-paper"
              placeholder={TYPES.find((t) => t.value === type)?.ask}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </div>

          <PostImagePicker value={imageChanges} onChange={setImageChanges} disabled={saving} />

          <TagPicker tags={tags} onChange={setTags} text={newTag} onTextChange={setNewTag} disabled={saving} />

          <details
            className="group border-y border-[color:var(--rule)] md:hidden"
            onToggle={(e) => e.currentTarget.open && e.currentTarget.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            <summary className="flex h-12 cursor-pointer list-none items-center justify-between rounded text-sm font-medium text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 [&::-webkit-details-marker]:hidden">
              Preview
              <ChevronDown className="h-4 w-4 text-gray-500 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="pb-5 pt-2">{preview}</div>
          </details>
        </div>

        <div className="shrink-0 border-t border-[color:var(--rule)] px-5 py-3 sm:px-8">
          <p role="alert" className="pb-2 text-sm font-medium text-red-600 empty:hidden">{error}</p>
          <div className="flex items-center justify-between gap-3">
            {editing ? (
              <button type="button" onClick={onClose} disabled={saving} className={tab(false)}>Cancel</button>
            ) : (
              <button type="button" onClick={startOver} disabled={saving} className={`${tab(false)} ${written ? "" : "invisible"}`}>
                Start over
              </button>
            )}
            <div className="flex items-center gap-2">
              <button
                type="submit"
                data-guide="post-create"
                disabled={saving || !title.trim() || !content.trim()}
                className="inline-flex h-11 items-center whitespace-nowrap rounded-xl bg-green-700 px-4 sm:px-5 font-semibold text-snow transition-colors hover:bg-green-800 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2"
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? "Save Changes" : "Create Post"}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Wide screens only (PostModal.css); phones have the fold-out one above. */}
      <section aria-label="Preview" className="post-page post-page-right">
        <div className="min-h-0 flex-1 overflow-y-auto px-8 pb-6 pt-8">
          <p className="mb-6 font-display text-sm text-gray-500">Preview</p>
          {preview}
        </div>
      </section>
    </div>
  );
}

/**
 * Write a new post, or edit one (initialData). Closing a new post keeps it as a
 * draft. With more than one of `channels`, onChannelChange lets you switch.
 */
export function PostModal({ isOpen, onClose, onSubmit, initialData = null, channel = null, channels = [], onChannelChange }) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        // Start at the title. On touch screens that would open the keyboard.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          const touch = window.matchMedia("(pointer: coarse)").matches;
          (touch ? e.currentTarget : document.getElementById("post-title"))?.focus();
        }}
        className="block outline-none max-w-none gap-0 border-0 bg-transparent p-0 shadow-2xl md:max-w-[min(64rem,calc(100vw-3rem))] md:rounded-xl [&>button:last-child]:right-5 [&>button:last-child]:top-5 [&>button:last-child]:rounded-full [&>button:last-child]:bg-[var(--sheet)] [&>button:last-child]:p-1.5 [&>button:last-child]:opacity-100"
      >
        <PostForm
          initialData={initialData}
          channel={channel}
          channels={channels}
          onChannelChange={onChannelChange}
          onSubmit={onSubmit}
          onClose={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}
