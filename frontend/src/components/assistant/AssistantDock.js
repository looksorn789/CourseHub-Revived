import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Mic, MicOff, Pause, Play, RotateCcw, SkipForward, Sparkles, Square, Volume2, VolumeX, X } from "lucide-react";
import { useAssistant } from "../../context/AssistantContext";
import { GLASS } from "./LessonMode";
import { GUIDES, pointOn } from "../../utils/guideRunner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/Dialog";

const button =
  "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500";
const primary = `${button} bg-green-700 text-snow hover:bg-green-800`;
const quiet = `${button} border border-[color:var(--rule-strong)] text-green-800 hover:bg-[color:var(--hover)]`;

/** The green cursor, its trail and a ring around what it points at. */
function Cursor({ target, pressing }) {
  const [spot, setSpot] = useState(() => ({ x: window.innerWidth / 2, y: window.innerHeight / 2, box: null }));

  useEffect(() => {
    if (!target) return undefined;
    const follow = () => {
      if (!target.isConnected) return setSpot((s) => (s.box ? { ...s, box: null } : s));
      const { left, top, width, height } = target.getBoundingClientRect();
      const next = { ...pointOn(target), box: { left: left - 6, top: top - 6, width: width + 12, height: height + 12 } };
      return setSpot((s) => (JSON.stringify(s) === JSON.stringify(next) ? s : next));
    };
    follow();
    const timer = setInterval(follow, 120); // pages scroll and dialogs move
    return () => clearInterval(timer);
  }, [target]);

  const at = { transform: `translate(${spot.x}px, ${spot.y}px)` };
  const move = "pointer-events-none fixed left-0 top-0 transition-transform [transition-duration:1400ms] ease-in-out motion-reduce:transition-none";
  return (
    <div aria-hidden="true">
      {spot.box && (
        <div style={spot.box} className="pointer-events-none fixed z-[76] rounded-xl ring-4 ring-green-500 animate-pulse motion-reduce:animate-none" />
      )}
      {[4, 3, 2, 1].map((n) => (
        <div key={n} style={{ ...at, transitionDelay: `${n * 70}ms` }} className={`${move} z-[77] motion-reduce:hidden`}>
          <div className="-ml-1 -mt-1 rounded-full bg-green-500" style={{ width: 24 - n * 4, height: 24 - n * 4, opacity: 0.6 - n * 0.11 }} />
        </div>
      ))}
      <div data-assistant-cursor style={at} className={`${move} z-[78]`}>
        {pressing && <span className="absolute -left-6 -top-6 h-12 w-12 rounded-full bg-green-500/50 animate-ping motion-reduce:animate-none" />}
        <svg viewBox="0 0 24 24" className={`h-14 w-14 origin-top-left drop-shadow-lg transition-transform ${pressing ? "scale-75" : ""}`}>
          <path d="M1 1 L1 18.5 L5.8 14.2 L9 21.5 L12.4 20 L9.3 12.9 L15.6 12.5 Z" fill="#16a34a" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
}

function Toggle({ on, onClick, label, children }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 ${
        on ? "bg-green-100 text-green-800 hover:bg-green-200" : "bg-red-50 text-red-700 hover:bg-red-100"
      }`}>
      {children}
    </button>
  );
}

/** What the dock says, depending on what's happening. */
function caption(a, onChatPage) {
  const { guide } = a;
  if (a.notice) return a.notice;
  if (a.heard) return `“${a.heard}”`;
  if (guide?.phase === "paused") return a.listening ? "Paused. Ask me something, or say “continue” or “stop”." : "Paused. Press Continue when you're ready.";
  if (guide) return guide.say;
  if (a.waiting) return "Thinking…";
  const last = a.turns?.[a.turns.length - 1];
  if (last?.role === "assistant" && !onChatPage) return last.text;
  if (a.speaking) return last ? "Answering…" : "Hi, I'm CourseAi. What can I help you with?";
  return a.listening ? "I'm listening. Go ahead." : "Your microphone is muted.";
}

/** Asked in the middle of the screen after "Show me". */
function VoicePrompt() {
  const { guide, answerPrompt, stopGuide } = useAssistant();
  const open = guide?.phase === "prompt";
  return (
    <Dialog open={open} onOpenChange={(next) => !next && stopGuide()}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-sm gap-0 rounded-2xl border-[color:var(--rule)] bg-[var(--sheet)] p-6 text-center">
        <DialogTitle className="font-display text-2xl font-semibold tracking-tight text-green-900">{open ? GUIDES[guide.name].title : ""}</DialogTitle>
        <DialogDescription className="mt-2 text-gray-600">Want me to talk you through it while I show you?</DialogDescription>
        <div className="mt-5 flex flex-col gap-2">
          <button type="button" onClick={() => answerPrompt(true)} className={`${primary} h-11 justify-center`}>
            <Volume2 className="h-4 w-4" /> Yes, with voice
          </button>
          <button type="button" onClick={() => answerPrompt(false)} className={`${quiet} h-11 justify-center`}>
            No, just show me
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The hovering chat at the bottom: guides, captions and voice controls. */
function Dock() {
  const a = useAssistant();
  const { guide, voiceOn, stopGuide, stopAll } = a;
  const navigate = useNavigate();
  const onChatPage = useLocation().pathname === "/courseai";
  const rootRef = useRef(null);
  const cardRef = useRef(null);
  const [atTop, setAtTop] = useState(false);

  const open = Boolean(voiceOn || guide) && guide?.phase !== "prompt";
  const playing = guide?.phase === "running" || guide?.phase === "paused";
  const target = playing ? guide.target : null;

  // Dialogs close or grab focus when something outside them is used. Not for us.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const keep = (e) => e.stopPropagation();
    const events = ["pointerdown", "mousedown", "touchstart", "focusin"];
    events.forEach((name) => root.addEventListener(name, keep));
    return () => events.forEach((name) => root.removeEventListener(name, keep));
  }, [open]);

  // While a guide plays, the keyboard can only stop it or reach the dock.
  useEffect(() => {
    if (!playing) return undefined;
    const onKey = (e) => {
      if (!e.isTrusted || e.ctrlKey || e.metaKey || e.altKey) return;
      const inDock = cardRef.current?.contains(document.activeElement);
      if (e.key === "Escape") {
        if (e.type === "keydown") stopGuide();
      } else if (inDock) {
        return;
      } else if (e.key === "Tab" && e.type === "keydown") {
        cardRef.current?.querySelector("button")?.focus();
      }
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const events = ["keydown", "keypress", "keyup"];
    events.forEach((name) => window.addEventListener(name, onKey, true));
    return () => events.forEach((name) => window.removeEventListener(name, onKey, true));
  }, [playing, stopGuide]);

  // Move out of the way of what's being shown.
  useEffect(() => {
    if (!target) {
      setAtTop(false);
      return undefined;
    }
    const check = () => {
      const space = (cardRef.current?.offsetHeight || 0) + (window.innerWidth < 640 ? 110 : 40);
      if (target.isConnected) setAtTop(pointOn(target).y + 60 > window.innerHeight - space);
    };
    check();
    const timer = setInterval(check, 400);
    return () => clearInterval(timer);
  }, [target]);

  // Clicking anywhere else ends it. If that was a menu link, go there.
  const leave = (e) => {
    const link = document
      .elementsFromPoint(e.clientX, e.clientY)
      .map((el) => el.closest('[data-guide^="nav-"]'))
      .find(Boolean);
    stopAll();
    link?.click();
  };

  if (!open) return null;

  const last = a.turns?.[a.turns.length - 1];
  const offers = !guide && !onChatPage && !a.waiting && last?.role === "assistant" ? last.buttons || [] : [];
  const title = guide ? GUIDES[guide.name].title : "Voice chat";
  const place = atTop
    ? "top-4"
    : onChatPage && !playing
      ? "bottom-[17.5rem] sm:bottom-48 lg:translate-x-32" // over the message box, right of the sidebar
      : "bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] sm:bottom-6";

  return createPortal(
    <div ref={rootRef} data-assistant-dock>
      {playing && (
        <>
          <div onClick={leave} className="pointer-events-auto fixed inset-0 z-[75]" />
          <Cursor target={target} pressing={guide.pressing} />
        </>
      )}
      <section
        ref={cardRef}
        aria-label="CourseAi"
        className={`pointer-events-auto fixed inset-x-3 z-[80] mx-auto max-w-lg rounded-2xl p-4 ${
          // Inside .dark, buttons use their light-on-dark colors.
          a.lessonMode ? `dark ${GLASS} [--rule-strong:rgb(255_255_255/0.45)] [&_button]:text-white [&_p]:text-white [&_span]:text-white` : "border border-[color:var(--rule)] bg-[var(--sheet)] shadow-2xl"
        } ${place}`}
      >
        <div className="flex items-center gap-2">
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-green-700 text-snow ${a.speaking ? "animate-pulse motion-reduce:animate-none" : ""}`}>
            <Sparkles className="h-4 w-4" />
          </span>
          <p className="min-w-0 flex-1 truncate font-display font-semibold text-gray-900">{title}</p>
          {playing && guide.total && <span className="shrink-0 text-xs text-gray-500">Step {guide.step} of {guide.total}</span>}
          {guide && !playing && (
            <button type="button" aria-label="Close" onClick={stopGuide} className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* When CourseAi is talking, a screen reader shouldn't talk over it. */}
        <p aria-live={a.aiVoice && a.speaking ? "off" : "polite"} className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap text-sm leading-6 text-gray-800 [overflow-wrap:anywhere]">
          {caption(a, onChatPage)}
        </p>
        {voiceOn && !guide && !a.turns?.length && (
          <p className="mt-1 text-xs text-gray-500">
            Your browser turns your speech into text. Some browsers, such as Chrome, use their maker's servers for that.
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {guide?.phase === "running" && (
            <button type="button" onClick={a.pauseGuide} className={quiet}><Pause className="h-4 w-4" /> Pause</button>
          )}
          {guide?.phase === "paused" && (
            <button type="button" onClick={a.resumeGuide} className={primary}><Play className="h-4 w-4" /> Continue</button>
          )}
          {playing && (
            <button type="button" onClick={stopGuide} className={quiet}><Square className="h-4 w-4" /> Stop</button>
          )}
          {guide?.phase === "failed" && (
            <>
              <button type="button" onClick={() => a.runGuideNow(guide.name)} className={quiet}>
                <RotateCcw className="h-4 w-4" /> Try again
              </button>
              {!onChatPage && !a.lessonMode && (
                <button type="button" onClick={() => { stopGuide(); navigate("/courseai"); }} className={primary}>Back to CourseAi</button>
              )}
            </>
          )}
          {offers.map((offer) => (
            <button key={offer.guide || offer.path} type="button" className={`${primary} max-w-full`}
              onClick={() => (offer.guide ? a.showMe(offer.guide) : navigate(offer.path))}>
              <span className="truncate">{offer.label}</span> <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          ))}
          {a.speaking && !guide && (
            <button type="button" onClick={a.hush} className={quiet}><SkipForward className="h-4 w-4" /> Skip</button>
          )}

          <div className="ml-auto flex items-center gap-2">
            {a.canListen && a.enabled && !a.outOfCredits && (voiceOn && guide?.phase !== "running" ? (
              <Toggle on={!a.micMuted} onClick={a.pressMic} label={a.micMuted ? "Unmute your microphone" : "Mute your microphone"}>
                {a.micMuted ? <MicOff className="h-5 w-5" /> : <Mic className={`h-5 w-5 ${a.listening ? "animate-pulse motion-reduce:animate-none" : ""}`} />}
              </Toggle>
            ) : (
              <Toggle on onClick={a.pressMic} label={playing ? "Pause and talk to CourseAi" : "Talk to CourseAi"}><Mic className="h-5 w-5" /></Toggle>
            ))}
            {a.canSpeak && (
              <Toggle on={a.aiVoice} onClick={a.toggleAiVoice} label={a.aiVoice ? "Mute CourseAi" : "Unmute CourseAi"}>
                {a.aiVoice ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
              </Toggle>
            )}
            {voiceOn && !playing && <button type="button" onClick={a.endVoice} className={quiet}>End</button>}
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}

export default function AssistantDock() {
  return (
    <>
      <VoicePrompt />
      <Dock />
    </>
  );
}
