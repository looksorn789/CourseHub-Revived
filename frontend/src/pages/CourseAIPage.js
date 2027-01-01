import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, HelpCircle, Loader2, Send, Sparkles, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { MainLayout } from "../components/layout/MainLayout";
import { askAi, clearAiChat, getAiChat } from "../services/aiService";

const EXAMPLES = [
  "How do I create a channel?",
  "Find a channel for my course",
  "Who can see my profile?",
  "Quiz me on photosynthesis",
];
const pill = "inline-flex items-center rounded-full border border-green-600 px-4 py-2 text-sm font-semibold text-green-700 hover:bg-green-50";

/** One message. Always plain text: an answer can repeat what other people wrote. */
function Turn({ turn, onOpen }) {
  const mine = turn.role === "user";
  return (
    <li className={`flex flex-col gap-2 ${mine ? "items-end" : "items-start"}`}>
      <p
        className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-6 [overflow-wrap:anywhere] ${
          mine ? "bg-green-600 text-white" : "border border-gray-100 bg-white text-gray-800 shadow-sm"
        }`}
      >
        {turn.text}
      </p>
      {turn.buttons?.length > 0 && (
        <div className="flex max-w-full flex-wrap gap-2">
          {turn.buttons.map((button) => (
            <button key={button.path} type="button" onClick={() => onOpen(button.path)} className={`${pill} max-w-full`}>
              <span className="truncate">{button.label}</span>
              <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

/** Chat with CourseAi. */
function CourseAIPage() {
  const navigate = useNavigate();
  const [turns, setTurns] = useState(null); // null until loaded
  const [enabled, setEnabled] = useState(true);
  const [text, setText] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    getAiChat().then(({ data, error: loadError }) => {
      if (cancelled) return;
      setTurns(data?.turns || []);
      if (data) setEnabled(data.enabled);
      if (loadError) setError(loadError);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (turns?.length) endRef.current?.scrollIntoView({ block: "end" });
  }, [turns, waiting]);

  const ask = async (question) => {
    const message = question.trim();
    if (!message || waiting || !turns) return;
    setText("");
    setError("");
    setWaiting(true);
    setTurns((t) => [...t, { role: "user", text: message }]);
    const { data, error: askError } = await askAi(message);
    setWaiting(false);
    if (data) {
      setTurns((t) => [...t, { role: "assistant", text: data.reply, buttons: data.buttons }]);
    } else {
      // Not saved on the server either: put it back so it can be sent again.
      setTurns((t) => t.slice(0, -1));
      setText(message);
      setError(askError);
    }
  };

  const clear = async () => {
    const { error: clearError } = await clearAiChat();
    if (clearError) toast.error(clearError);
    else setTurns([]);
  };

  const empty = turns?.length === 0 && !waiting;
  return (
    <MainLayout>
      <div className="flex h-[calc(100dvh-10.6rem)] flex-col px-4 pt-4 sm:h-[calc(100dvh-4.6rem)] sm:pb-4">
        <div className="flex items-center gap-3 pb-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-green-500 to-green-700 text-white">
            <Sparkles className="h-5 w-5" />
          </span>
          <h1 className="flex-1 text-xl font-bold text-gray-900">CourseAi</h1>
          {turns?.length > 0 && (
            <button
              type="button"
              onClick={clear}
              disabled={waiting}
              className="inline-flex items-center rounded-full px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 disabled:opacity-50"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Clear chat
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
          {turns === null && <Loader2 aria-label="Loading" className="mx-auto mt-16 h-6 w-6 animate-spin text-green-600" />}
          {empty && (
            <div className="mx-auto max-w-md py-10 text-center">
              <p className="text-lg font-semibold text-gray-900">
                {enabled ? "What can I help you with?" : "CourseAi isn't available yet"}
              </p>
              <p className="mt-1 text-sm text-gray-500">
                {enabled
                  ? "Ask about CourseHub, find channels and posts, or get help studying."
                  : "In the meantime, the Help Center answers common questions."}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {enabled ? (
                  EXAMPLES.map((example) => (
                    <button key={example} type="button" onClick={() => ask(example)} className={pill}>
                      {example}
                    </button>
                  ))
                ) : (
                  <button type="button" onClick={() => navigate("/help")} className={pill}>
                    <HelpCircle className="mr-2 h-4 w-4" />
                    Browse the Help Center
                  </button>
                )}
              </div>
            </div>
          )}
          <ul className="space-y-4 py-2">
            {(turns || []).map((turn, i) => (
              <Turn key={i} turn={turn} onOpen={navigate} />
            ))}
            {waiting && (
              <li className="flex items-center gap-2 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Thinking…
              </li>
            )}
          </ul>
          <div ref={endRef} />
        </div>

        {error && (
          <p role="alert" className="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {enabled && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(text);
            }}
            // The chat bubble sits in the corner until the right sidebar appears.
            className="pt-3 sm:mr-20 xl:mr-0"
          >
            <div className="flex items-end gap-2">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    ask(text);
                  }
                }}
                rows={1}
                maxLength={2000}
                placeholder="Ask CourseAi…"
                aria-label="Ask CourseAi"
                className="min-h-[44px] min-w-0 flex-1 resize-none rounded-[22px] bg-gray-100 px-4 py-3 text-sm leading-5 focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
              />
              <button
                type="submit"
                aria-label="Send"
                disabled={!text.trim() || waiting}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
              >
                <Send className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 text-center text-xs text-gray-500">
              CourseAi can make mistakes. Your questions and what it looks up are sent to Anthropic to get an answer.
            </p>
          </form>
        )}
      </div>
    </MainLayout>
  );
}

export default CourseAIPage;
