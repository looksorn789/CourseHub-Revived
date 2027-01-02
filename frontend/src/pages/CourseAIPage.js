import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, ArrowUp, Loader2, Mic, MicOff, PanelLeft, Play, RefreshCw, SquarePen } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import { MainLayout } from "../components/layout/MainLayout";
import BookLoader from "../components/ui/BookLoader";
import PastChats from "../components/assistant/PastChats";
import { useAssistant } from "../context/AssistantContext";
import { GUIDES } from "../utils/guideRunner";
import { getCached, invalidateCached, setCached } from "../utils/queryCache";
import { FOLLOW_UPS, QUESTION_SETS } from "../utils/suggestions";

const DRAFT = "draft:courseai"; // a question you haven't sent yet
const SOLID =
  "inline-flex h-10 items-center rounded-xl bg-green-700 px-4 text-sm font-semibold text-snow transition-colors hover:bg-green-800 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2";
const OUTLINE =
  "inline-flex h-10 max-w-full items-center rounded-xl border border-[color:var(--rule-strong)] px-4 text-sm font-semibold text-green-800 transition-colors hover:bg-[color:var(--hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600";
const QUIET =
  "inline-flex h-10 items-center whitespace-nowrap rounded-xl px-2 text-sm font-medium sm:px-3 text-gray-700 transition-colors hover:bg-[color:var(--hover)] hover:text-green-800 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600";

function OtherSuggestions({ onClick }) {
  return (
    <button type="button" onClick={onClick} className={`${QUIET} -mr-2 sm:-mr-3`}>
      <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
      Other suggestions
    </button>
  );
}

/** Under the newest answer: what you could ask next about it. Costs nothing until you press one. */
function AskNext({ set, onAsk, onOther }) {
  return (
    <div role="group" aria-label="Suggestions" className="flex flex-wrap items-center gap-2 pb-4">
      {FOLLOW_UPS[set % FOLLOW_UPS.length].map((question) => (
        <button key={question} type="button" onClick={() => onAsk(question)} className={`${OUTLINE} !h-9 !px-3 !font-medium`}>
          <span className="truncate">{question}</span>
        </button>
      ))}
      <button type="button" onClick={onOther} aria-label="Other suggestions" title="Other suggestions" className={`${QUIET} !h-9 !px-2.5`}>
        <RefreshCw className="h-4 w-4" />
      </button>
    </div>
  );
}

/**
 * Your questions are bubbles on the right, answers plain text on the page.
 * Always plain text: an answer can repeat what other people wrote.
 */
function Turn({ turn, onOpen, onShowMe }) {
  if (turn.role === "user") {
    return (
      <li data-question className="flex scroll-mt-[9rem] justify-end pt-6 first:pt-2 lg:scroll-mt-[5rem]">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-3xl bg-green-100 px-5 py-2.5 leading-relaxed text-green-900 [overflow-wrap:anywhere]">
          <span className="sr-only">You asked: </span>
          {turn.text}
        </p>
      </li>
    );
  }
  return (
    <li className="pb-5 pt-5">
      <p className="whitespace-pre-wrap leading-7 text-gray-800 [overflow-wrap:anywhere]">{turn.text}</p>
      {turn.buttons?.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {turn.buttons.filter((button) => GUIDES[button.guide]).map((button) => (
            <button key={button.guide} type="button" onClick={() => onShowMe(button.guide)} className={SOLID}>
              <Play className="mr-2 h-4 w-4" />
              {button.label}
            </button>
          ))}
          {turn.buttons.filter((button) => button.path).map((button) => (
            <button key={button.path} type="button" onClick={() => onOpen(button.path)} className={OUTLINE}>
              <span className="truncate">{button.label}</span>
              <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

/** The message box: a card that stands out from the page, the whole of it clickable. */
function AskBox({ text, onText, onSend, waiting, autoFocus }) {
  const { canListen, pressMic, voiceOn, micMuted } = useAssistant();
  const field = useRef(null);
  useEffect(() => {
    // Not on phones: the keyboard would cover the page.
    if (autoFocus && window.matchMedia("(pointer: fine)").matches) field.current.focus({ preventScroll: true });
  }, [autoFocus]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSend(text);
      }}
      onClick={(e) => !e.target.closest("button") && field.current.focus()}
      className="cursor-text rounded-2xl border-[1.5px] border-[color:var(--rule-strong)] bg-[var(--sheet)] p-2 shadow-[0_6px_24px_-8px_rgb(35_55_44/0.25)] transition-colors focus-within:border-green-700"
    >
      <TextareaAutosize
        ref={field}
        value={text}
        onChange={(e) => onText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            onSend(text);
          }
        }}
        minRows={1}
        maxRows={7}
        maxLength={2000}
        placeholder="Ask a question"
        aria-label="Ask CourseAi"
        className="block w-full resize-none bg-transparent px-3 py-2.5 text-base leading-6 text-gray-900 placeholder:text-gray-500 focus:outline-none"
      />
      <div className="flex items-center justify-end gap-1">
        {canListen && (
          <button
            type="button"
            onClick={pressMic}
            aria-label={!voiceOn ? "Talk to CourseAi" : micMuted ? "Unmute your microphone" : "Mute your microphone"}
            className={`flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 ${
              voiceOn && !micMuted ? "bg-green-100 text-green-800" : "text-gray-700 hover:bg-[color:var(--hover)]"
            }`}
          >
            {voiceOn && micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            {!voiceOn && "Talk"}
          </button>
        )}
        <button
          type="submit"
          aria-label="Send"
          disabled={!text.trim() || waiting}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-700 text-snow transition-colors hover:bg-green-800 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2"
        >
          {waiting ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
        </button>
      </div>
    </form>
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
    <div className="absolute inset-0 z-[6] flex items-start justify-center p-4 pt-[24dvh]">
      <div role="status" className="sticky top-[30dvh] w-full max-w-md rounded-2xl border border-[color:var(--rule)] bg-[var(--sheet)] p-6 text-center shadow-xl">
        <h2 className="font-display text-xl font-semibold text-green-900">{sent ? "Inquiry sent" : "You have run out of AI credits"}</h2>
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
              className={`mt-5 ${SOLID}`}
            >
              {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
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

/** Chat with CourseAi. Each task is a chat of its own, listed in the side menu.
 * Starts with the message box in the middle; it moves to the bottom with the first question. */
function CourseAiChat() {
  const navigate = useNavigate();
  const { state } = useLocation(); // { question } from the Help Center
  const { turns, enabled, outOfCredits, inquirySent, sendInquiry, waiting, error, load, ask, chatId, newChat, showMe, guide, voiceOn } = useAssistant();
  const [pastOpen, setPastOpen] = useState(false);
  const [set, setSet] = useState(0); // which suggestions are showing
  const [text, setText] = useState(() => state?.question || getCached(DRAFT) || "");
  const contentRef = useRef(null);
  const dockOpen = voiceOn || Boolean(guide);

  const fromHelp = Boolean(state?.question);
  useEffect(() => {
    if (fromHelp) newChat(); // a new question, a new chat
    load();
  }, [load, newChat, fromHelp]);

  useEffect(() => {
    if (text) setCached(DRAFT, text);
    else invalidateCached(DRAFT);
  }, [text]);

  // Show the newest question at the top, so a long answer starts where you read.
  useEffect(() => {
    const questions = contentRef.current?.querySelectorAll("[data-question]");
    if (questions?.length) questions[questions.length - 1].scrollIntoView({ block: "start" });
    else if (turns) window.scrollTo(0, 0); // a new chat
  }, [turns, waiting, dockOpen]);

  const send = async (question) => {
    if (!question.trim() || waiting) return;
    setText("");
    // Put it back if it failed, so it can be sent again.
    if (!(await ask(question))) setText((typed) => typed || question);
  };

  // Each answer and each chat starts with the suggestions that fit it best.
  useEffect(() => setSet(0), [turns?.length, chatId]);

  const empty = turns?.length === 0 && !waiting;
  const centered = empty && !dockOpen; // the voice chat opens at the bottom and needs the room
  const askBox = (
    <>
      {error && <p role="alert" className="pb-2 text-sm font-medium text-red-600">{error}</p>}
      <AskBox text={text} onText={setText} onSend={send} waiting={waiting} autoFocus={turns !== null} />
      <p className="mt-2 text-center text-xs leading-relaxed text-gray-600">
        CourseAi can make mistakes.
        {/* Said before the first question; a chat needs the room. */}
        {empty && " Your questions and what it looks up are sent to Anthropic to get an answer."}
      </p>
    </>
  );

  return (
    <MainLayout showRightSidebar={false}>
      <div className="relative">
        {outOfCredits && <OutOfCredits sent={inquirySent} onSend={sendInquiry} />}
        <div
          // React 18 only passes on `inert` as a string. It also blocks the keyboard.
          inert={outOfCredits ? "" : undefined}
          className={`-mb-24 flex min-h-[calc(100dvh-4.6rem)] flex-col px-4 sm:mb-0 ${outOfCredits ? "select-none opacity-40 grayscale" : ""}`}
        >
          {/* Where the side menu is hidden, this row opens your chats. */}
          <div className="sticky top-[4.55rem] z-[5] -mx-4 flex items-center justify-between bg-[color:var(--desk)] px-2 py-2 lg:hidden">
            <button type="button" onClick={() => setPastOpen(true)} className={QUIET}>
              <PanelLeft className="mr-2 h-5 w-5" aria-hidden="true" />
              Your chats
            </button>
            {!empty && (
              <button type="button" onClick={newChat} disabled={waiting} className={QUIET}>
                <SquarePen className="mr-2 h-5 w-5" aria-hidden="true" />
                New chat
              </button>
            )}
          </div>
          {!empty && <h1 className="sr-only">CourseAi</h1>}

          <div ref={contentRef} className="flex flex-1 flex-col">
            {turns === null && <BookLoader />}
            {empty && (
              <div className={`flex flex-1 flex-col px-1 pt-6 ${centered ? "justify-center pb-28 sm:pb-[14vh]" : "pb-6"}`}>
                <h1 className="font-display text-3xl font-semibold tracking-tight text-green-900 text-balance sm:text-4xl">
                  {enabled ? "What can I help you with?" : "CourseAi isn't available yet"}
                </h1>
                <p className="mt-2 text-gray-700">
                  {enabled ? "Find channels, posts and people, learn how CourseHub works, or study together." : "In the meantime, the Help Center answers common questions."}
                </p>
                {enabled && centered && <div className="mt-6">{askBox}</div>}
                {enabled ? (
                  <section aria-labelledby="suggestions" className="mt-6">
                    <div className="flex min-h-10 items-center justify-between border-b border-[color:var(--rule)]">
                      <h2 id="suggestions" className="text-sm font-medium text-gray-600">Suggestions</h2>
                      <OtherSuggestions onClick={() => setSet((n) => n + 1)} />
                    </div>
                    <ul>
                      {QUESTION_SETS[set % QUESTION_SETS.length].map((example) => (
                        <li key={example} className="border-b border-[color:var(--rule)]">
                          <button
                            type="button"
                            onClick={() => send(example)}
                            className="group flex w-full items-center justify-between gap-3 py-3 text-left text-gray-700 hover:text-green-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
                          >
                            {example}
                            <ArrowRight className="h-4 w-4 shrink-0 text-gray-500 transition-transform group-hover:translate-x-1 group-hover:text-green-800" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : (
                  <button type="button" onClick={() => navigate("/help")} className={`mt-5 self-start ${OUTLINE}`}>
                    Browse the Help Center
                  </button>
                )}
              </div>
            )}
            <ul aria-live="polite" className={turns?.length ? "lg:pt-4" : ""}>
              {(turns || []).map((turn, i) => (
                <Turn key={i} turn={turn} onOpen={navigate} onShowMe={showMe} />
              ))}
              {waiting && (
                <li className="flex items-center gap-2 pt-3 text-gray-600">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Thinking…
                </li>
              )}
            </ul>
            {/* Not after answers about CourseHub: those come with their own buttons. */}
            {enabled && !waiting && turns?.length > 0 && !turns[turns.length - 1].buttons?.length && (
              <AskNext set={set} onAsk={send} onOther={() => setSet((n) => n + 1)} />
            )}
            {dockOpen && <div className="h-52" />}
          </div>

          {enabled && turns !== null && !centered && (
            // Stays at the bottom while the page scrolls; on phones, above the tabs.
            <div className="sticky bottom-0 z-[5] -mx-4 bg-[color:var(--desk)] px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-3 sm:pb-4">{askBox}</div>
          )}
        </div>
        <PastChats open={pastOpen} onOpenChange={setPastOpen} />
      </div>
    </MainLayout>
  );
}

/** Closed in lesson mode, which has its own chat at the bottom of every page. */
export default function CourseAIPage() {
  const { lessonMode } = useAssistant();
  return lessonMode ? <Navigate to="/home" replace /> : <CourseAiChat />;
}
