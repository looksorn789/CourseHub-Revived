import { useEffect, useRef, useState } from "react";
import TextareaAutosize from "react-textarea-autosize";
import { ArrowUp, Loader2 } from "lucide-react";

const MAX_LENGTH = 5000; // same as the API (models/comment.py)
const usesTouch = () => window.matchMedia("(pointer: coarse)").matches;

/**
 * Write a comment, a reply or an edit. `onSend(text)` should throw if it
 * fails: the words then stay in the box. With onCancel, Escape cancels too.
 */
export default function CommentBox({ label, start = "", onSend, onCancel, onType, sendLabel = "Send", guide = {} }) {
  const [text, setText] = useState(start);
  const [busy, setBusy] = useState(false);
  const field = useRef(null);
  const canSend = Boolean(text.trim()) && !busy;

  // A reply or edit was just asked for, so put the cursor at the end of it.
  const opened = Boolean(onCancel);
  useEffect(() => {
    if (!opened) return;
    field.current.focus();
    field.current.setSelectionRange(field.current.value.length, field.current.value.length);
  }, [opened]);

  const change = (value) => {
    setText(value);
    onType?.(value);
  };

  const send = async () => {
    if (!canSend) return;
    setBusy(true);
    try {
      await onSend(text.trim());
      change("");
    } catch {
      // The parent said what went wrong.
    }
    setBusy(false);
  };

  return (
    <div className="min-w-0 flex-1" data-cancels={onCancel ? "" : undefined}>
      <div className="flex items-end rounded-[1.375rem] border border-[color:var(--rule-strong)] bg-[var(--sheet)] transition-colors focus-within:border-green-700">
        <TextareaAutosize
          ref={field}
          value={text}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") onCancel?.();
            // On phones, Enter starts a new line.
            if (e.key === "Enter" && !e.shiftKey && !usesTouch()) {
              e.preventDefault();
              send();
            }
          }}
          aria-label={label}
          placeholder={label}
          data-guide={guide.text}
          maxLength={MAX_LENGTH}
          minRows={1}
          maxRows={6}
          className="min-w-0 flex-1 resize-none bg-transparent py-2.5 pl-4 pr-2 text-[0.9375rem] leading-6 text-gray-800 outline-none placeholder:text-gray-500"
        />
        <button
          type="button"
          onClick={send}
          disabled={!canSend}
          aria-label={sendLabel}
          title={sendLabel}
          data-guide={guide.send}
          className="m-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-700 text-snow transition hover:bg-green-800 disabled:opacity-30 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
        </button>
      </div>
      {onCancel && (
        <button type="button" onClick={onCancel} className="ml-4 mt-1 h-8 text-xs font-medium text-gray-600 hover:text-green-800">
          Cancel
        </button>
      )}
    </div>
  );
}
