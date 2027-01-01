import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, HelpCircle, Loader2, Mic, MicOff, Play, Send, Sparkles, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { MainLayout } from "../components/layout/MainLayout";
import { useAssistant } from "../context/AssistantContext";
import { GUIDES } from "../utils/guideRunner";

const EXAMPLES = [
  "How do I create a channel?",
  "Find a channel for my course",
  "Who can see my profile?",
  "Quiz me on photosynthesis",
];
const pill = "inline-flex items-center rounded-full border border-green-600 px-4 py-2 text-sm font-semibold text-green-700 hover:bg-green-50";

/** One message. Always plain text: an answer can repeat what other people wrote. */
function Turn({ turn, onOpen, onShowMe }) {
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
          {turn.buttons.filter((button) => GUIDES[button.guide]).map((button) => (
            <button
              key={button.guide}
              type="button"
              onClick={() => onShowMe(button.guide)}
              className="inline-flex items-center rounded-full bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700"
            >
              <Play className="mr-2 h-4 w-4" />
              {button.label}
            </button>
          ))}
          {turn.buttons.filter((button) => button.path).map((button) => (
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

/** Covers the greyed-out page when the account's credits are used up. */
function OutOfCredits({ sent, onSend }) {
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  const send = async () => {
    setSending(true);
    setProblem((await onSend()) || "");
    setSending(false);
  };
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center p-4">
      <div role="status" className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-xl">
        <h2 className="text-lg font-bold text-gray-900">{sent ? "Inquiry sent" : "You have run out of AI credits"}</h2>
        <p className="mt-2 text-sm leading-6 text-gray-600">
          {sent
            ? "Thanks! We'll reply to your account's email address. Everything else on CourseHub keeps working."
            : "More sessions cost $10 a month. If you'd like more credits, press the button below to request the purchase."}
        </p>
        {!sent && (
          <>
            <button
              type="button"
              onClick={send}
              disabled={sending}
              className="mt-5 inline-flex h-11 items-center rounded-full bg-green-600 px-6 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
            >
              {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Send Inquiry
            </button>
            {problem && <p role="alert" className="mt-3 text-sm text-red-700">{problem}</p>}
            <p className="mt-3 text-xs text-gray-500">This sends us your username and email address. You won't be charged yet.</p>
          </>
        )}
      </div>
    </div>
  );
}

/** Chat with CourseAi. */
function CourseAIPage() {
  const navigate = useNavigate();
  const {
    turns, enabled, outOfCredits, inquirySent, sendInquiry, waiting, error, load, ask, clear, showMe, guide, voiceOn, micMuted, pressMic, canListen,
  } = useAssistant();
  const [text, setText] = useState("");
  const endRef = useRef(null);
  const dockOpen = voiceOn || Boolean(guide);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (turns?.length) endRef.current?.scrollIntoView({ block: "end" });
  }, [turns, waiting, dockOpen]);

  const send = async (question) => {
    setText("");
    // Put it back if it failed, so it can be sent again.
    if (!(await ask(question))) setText((typed) => typed || question);
  };

  const clearChat = async () => {
    const clearError = await clear();
    if (clearError) toast.error(clearError);
  };

  const empty = turns?.length === 0 && !waiting;
  return (
    <MainLayout>
      <div className="relative">
      {outOfCredits && <OutOfCredits sent={inquirySent} onSend={sendInquiry} />}
      <div
        // React 18 only passes on `inert` as a string. It also blocks the keyboard.
        inert={outOfCredits ? "" : undefined}
        className={`flex h-[calc(100dvh-10.6rem)] flex-col px-4 pt-4 sm:h-[calc(100dvh-4.6rem)] sm:pb-4 ${
          outOfCredits ? "select-none opacity-40 grayscale" : ""
        }`}
      >
        <div className="flex items-center gap-3 pb-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-green-500 to-green-700 text-white">
            <Sparkles className="h-5 w-5" />
          </span>
          <h1 className="flex-1 text-xl font-bold text-gray-900">CourseAi</h1>
          {turns?.length > 0 && (
            <button
              type="button"
              onClick={clearChat}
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
                    <button key={example} type="button" onClick={() => send(example)} className={pill}>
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
              <Turn key={i} turn={turn} onOpen={navigate} onShowMe={showMe} />
            ))}
            {waiting && (
              <li className="flex items-center gap-2 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Thinking…
              </li>
            )}
          </ul>
          <div ref={endRef} className={dockOpen ? "h-52" : ""} />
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
              send(text);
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
                    send(text);
                  }
                }}
                rows={1}
                maxLength={2000}
                placeholder="Ask CourseAi…"
                aria-label="Ask CourseAi"
                className="min-h-[44px] min-w-0 flex-1 resize-none rounded-[22px] bg-gray-100 px-4 py-3 text-sm leading-5 focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
              />
              {canListen && (
                <button
                  type="button"
                  onClick={pressMic}
                  aria-label={!voiceOn ? "Talk to CourseAi" : micMuted ? "Unmute your microphone" : "Mute your microphone"}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                    voiceOn && !micMuted ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {voiceOn && micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>
              )}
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
      </div>
    </MainLayout>
  );
}

export default CourseAIPage;
