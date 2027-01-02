import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowUp, Check, ChevronDown, GraduationCap, Loader2, Mic, Play, X } from "lucide-react";
import { useAssistant } from "../../context/AssistantContext";
import { useChat } from "../../context/ChatContext";
import { GUIDES } from "../../utils/guideRunner";
import { lessonsFor } from "../../utils/suggestions";

const PUBLIC_PATHS = ["/", "/signin", "/signup", "/forgot-password", "/student-profile"];
const focusRing = "focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600";

/** The switch in the header. Lesson mode starts on Home. */
export function LessonButton() {
  const { lessonMode, setLessonMode } = useAssistant();
  const navigate = useNavigate();
  const toggle = () => {
    setLessonMode(!lessonMode);
    if (lessonMode) return;
    navigate("/home");
    window.scrollTo(0, 0);
  };
  return (
    <button
      type="button"
      data-guide="lesson-mode"
      aria-pressed={lessonMode}
      aria-label="Lesson mode"
      title={lessonMode ? "Turn off lesson mode" : "Turn on lesson mode"}
      onClick={toggle}
      className={`flex h-10 shrink-0 items-center gap-2 rounded-xl px-2.5 text-sm font-semibold transition-colors ${focusRing} ${
        lessonMode ? "bg-green-700 text-snow hover:bg-green-800" : "text-gray-700 hover:bg-[color:var(--hover)] hover:text-green-800"
      }`}
    >
      <GraduationCap className="h-5 w-5" aria-hidden="true" />
      <span className="hidden lg:inline">Lesson mode</span>
    </button>
  );
}

/** The glass both parts are made of. You see the page through it; any lighter and white text is hard to read on a light page. */
export const GLASS = "border border-white/30 bg-[rgb(30_34_50/0.6)] text-white shadow-xl backdrop-blur-[5px] [text-shadow:0_1px_2px_rgb(0_0_0/0.45)]";
const onGlass = "focus:outline-none focus-visible:ring-2 focus-visible:ring-white";
const glassIcon = `flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/15 disabled:opacity-50 ${onGlass}`;

/** The suggested lessons: those for this page first, then all the others. */
function LessonList() {
  const { pathname } = useLocation();
  const { showMe, lessonsDone } = useAssistant();
  const listRef = useRef(null);
  useEffect(() => {
    listRef.current.scrollTop = 0;
  }, [pathname]);

  return (
    <section aria-label="Suggested lessons" className={`overflow-hidden rounded-2xl ${GLASS}`}>
      <ul ref={listRef} className={`grid max-h-[min(15rem,34dvh)] grid-cols-2 items-center gap-x-2 overflow-y-auto p-2 [scrollbar-color:rgb(255_255_255/0.4)_transparent] [scrollbar-width:thin]`}>
        {lessonsFor(pathname).map((name) => (
          <li key={name}>
            <button
              type="button"
              onClick={() => showMe(name)}
              className={`flex min-h-9 w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-sm font-semibold leading-tight hover:bg-white/15 ${onGlass} focus-visible:ring-inset`}
            >
              {GUIDES[name].title}
              {lessonsDone.includes(name) && <Check className="h-4 w-4 shrink-0 text-white" aria-label="(done)" />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What CourseAi said to the last question, with its buttons. Plain text, like on its page. */
function Answer() {
  const { turns, waiting, showMe } = useAssistant();
  const navigate = useNavigate();
  const last = turns?.[turns.length - 1];
  if (!waiting && last?.role !== "assistant") return null;
  return (
    <section aria-label="Answer" className={`rounded-2xl p-4 ${GLASS}`}>
      {waiting ? (
        <p role="status" className="flex items-center gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Thinking…
        </p>
      ) : (
        <>
          <p className="line-clamp-2 text-sm font-semibold [overflow-wrap:anywhere]">{turns[turns.length - 2]?.text}</p>
          <p aria-live="polite" tabIndex={0} className={`mt-1 max-h-[min(12rem,28dvh)] overflow-y-auto whitespace-pre-wrap rounded text-sm leading-6 [overflow-wrap:anywhere] [scrollbar-color:rgb(255_255_255/0.4)_transparent] [scrollbar-width:thin] ${onGlass}`}>
            {last.text}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {(last.buttons || []).filter((button) => button.path || GUIDES[button.guide]).map((button) => (
              <button
                key={button.guide || button.path}
                type="button"
                onClick={() => (button.guide ? showMe(button.guide) : navigate(button.path))}
                className={`inline-flex h-9 max-w-full items-center gap-2 rounded-xl bg-green-700 px-3 text-sm font-semibold text-snow hover:bg-green-800 ${onGlass}`}
              >
                {button.guide && <Play className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span className="truncate">{button.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/**
 * Lesson mode, floating at the bottom of every page: the suggested lessons and,
 * under them, a slim bar to ask in. It makes room for the dock while a lesson or
 * a voice chat runs. Meanwhile the CourseAi page is closed.
 */
export function LessonBar() {
  const { pathname } = useLocation();
  const { signedIn } = useChat();
  const a = useAssistant();
  const { lessonMode, setLessonMode, turns, load, guide, voiceOn } = a;
  const [view, setView] = useState("lessons"); // lessons | answer | null
  const [text, setText] = useState("");
  const cardRef = useRef(null);
  const onMessages = pathname.startsWith("/messages");

  const busy = voiceOn || (guide && guide.phase !== "prompt");
  const visible =
    lessonMode && signedIn && !busy && !PUBLIC_PATHS.includes(pathname) && !pathname.startsWith("/reset-password");

  // Open when it's turned on. Chats need their room, and after a lesson it's your turn on the page.
  useEffect(() => {
    if (lessonMode) setView(onMessages ? null : "lessons");
  }, [lessonMode, onMessages]);
  const playing = guide?.phase === "running";
  useEffect(() => {
    if (playing) setView(null);
  }, [playing]);

  useEffect(() => {
    if (visible && turns === null) load();
  }, [visible, turns, load]);

  // Pages leave this much room at the bottom, so nothing stays hidden behind it.
  useEffect(() => {
    if (!visible) return undefined;
    const root = document.documentElement.style;
    const measure = () => {
      const height = cardRef.current?.offsetHeight || 0;
      root.setProperty("--lesson-space", height ? `${height + 32}px` : "0px");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(cardRef.current);
    return () => {
      observer.disconnect();
      root.removeProperty("--lesson-space");
    };
  }, [visible]);

  if (!visible) return null;

  const send = async (e) => {
    e.preventDefault();
    const question = text.trim();
    if (!question || a.waiting || !turns) return;
    setText("");
    setView("answer");
    if (!(await a.ask(question))) {
      setText((typed) => typed || question);
      setView(null);
    }
  };
  const canAsk = a.enabled && !a.outOfCredits;

  return (
    <section
      ref={cardRef}
      aria-label="Lesson mode"
      className={`fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-20 mx-auto flex max-w-lg flex-col gap-1.5 sm:bottom-5 ${
        /^\/messages\/./.test(pathname) ? "hidden sm:flex" : "" // on phones a conversation fills the screen
      }`}
    >
      {view === "lessons" && <LessonList />}
      {view === "answer" && <Answer />}

      <div className={`rounded-2xl p-1.5 ${GLASS}`}>
        <form onSubmit={send} className="flex items-center gap-1">
          <span className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-700 text-snow">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </span>
          {canAsk ? (
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={2000}
              enterKeyHint="send"
              placeholder="What should I teach you?"
              aria-label="Ask CourseAi a question"
              // 16px on phones, or iPhones zoom in
              className="h-9 min-w-0 flex-1 rounded-lg bg-transparent text-ellipsis px-2 text-base font-semibold text-white placeholder:text-sm placeholder:text-white focus:outline-none focus:placeholder:text-white/70 sm:text-sm"
            />
          ) : (
            <span className="min-w-0 flex-1 truncate px-2 text-sm font-semibold">Pick a lesson</span>
          )}
          {text.trim() && (
            <button type="submit" aria-label="Send" disabled={a.waiting || !turns} className={glassIcon}>
              {a.waiting ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
            </button>
          )}
          <button
            type="button"
            aria-expanded={view === "lessons"}
            aria-label="Suggested lessons"
            title={view === "lessons" ? "Hide lessons" : "Show lessons"}
            onClick={() => setView(view === "lessons" ? null : "lessons")}
            className={glassIcon}
          >
            <ChevronDown className={`h-5 w-5 transition-transform motion-reduce:transition-none ${view === "lessons" ? "" : "rotate-180"}`} />
          </button>
          {a.canListen && canAsk && (
            <button type="button" onClick={a.pressMic} aria-label="Talk to CourseAi" className={glassIcon}>
              <Mic className="h-5 w-5" />
            </button>
          )}
          <button type="button" aria-label="Turn off lesson mode" title="Turn off lesson mode" onClick={() => setLessonMode(false)} className={glassIcon}>
            <X className="h-5 w-5" />
          </button>
        </form>
        {a.error && canAsk && <p role="alert" className="px-3 pb-1 pt-1 text-sm font-semibold">{a.error}</p>}
        {text && <p className="px-3 pb-1 text-xs">Your question is sent to Anthropic to get an answer, which can be wrong.</p>}
        {a.outOfCredits && (
          <p className="px-3 pb-1 text-xs">
            You have run out of AI credits, but lessons are free. To ask for more, turn off lesson mode and open CourseAi.
          </p>
        )}
      </div>
    </section>
  );
}
