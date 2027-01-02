import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "./ChatContext";
import { setPracticeMode } from "../services/api";
import { askAi, deleteAiChat, deleteAllAiChats, getAiChat, openAiChat, sendAiInquiry } from "../services/aiService";
import { canListen, canSpeak, listen, speak, spokenCommand, stopSpeaking } from "../utils/speech";
import { createControl, GUIDES, GuideStopped, runGuide, closeForms, TargetMissing } from "../utils/guideRunner";

const AssistantContext = createContext(null);
const QUIET_MS = 60000;
const GREETING = "Hi, I'm CourseAi. What can I help you with?";
const LESSON_MODE = "coursehub_lesson_mode";
const lessonsDoneKey = () => {
  try {
    return `coursehub_lessons_done:${JSON.parse(localStorage.getItem("user"))?.user_id || ""}`;
  } catch {
    return "coursehub_lessons_done:";
  }
};
const readLessonsDone = () => {
  try {
    const done = JSON.parse(localStorage.getItem(lessonsDoneKey()));
    return Array.isArray(done) ? done : [];
  } catch {
    return [];
  }
};
const offeredGuide = (turn) => (turn?.role === "assistant" && turn.buttons?.find((b) => GUIDES[b.guide])?.guide) || null;

/**
 * The CourseAi chats, their voice, the "Show me" guides and lesson mode. Lives above the pages,
 * so a guide or a voice chat carries on while the page changes.
 */
export function AssistantProvider({ children }) {
  const { signedIn, closePanel } = useChat();
  const [turns, setTurns] = useState(null); // of the open chat; null until loaded
  const [chatId, setChatId] = useState(null); // null: a new chat, saved with its first answer
  const [chats, setChats] = useState(null); // [{ id, title, updated_at }], newest first
  const [enabled, setEnabled] = useState(true);
  const [outOfCredits, setOutOfCredits] = useState(false);
  const [inquirySent, setInquirySent] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");

  const [voiceOn, setVoiceOn] = useState(false); // a voice chat is open
  const [micMuted, setMicMuted] = useState(false);
  const [aiVoice, setAiVoice] = useState(false); // CourseAi talks
  const [speaking, setSpeaking] = useState(false);
  const [heard, setHeard] = useState(""); // what the user is saying right now
  const [notice, setNotice] = useState("");
  // { name, phase: prompt | running | paused | failed, step, total, say, target, pressing }
  const [guide, setGuide] = useState(null);

  const [lessonMode, setLessonModeState] = useState(() => signedIn && localStorage.getItem(LESSON_MODE) === "on");
  const [lessonsDone, setLessonsDone] = useState([]); // names of guides watched to the end

  const controlRef = useRef(null); // of the running guide
  const chosenRef = useRef(0); // changes when the user picks or starts a chat; 0 until one is loaded
  const visitRef = useRef(0); // changes on sign-out, so late answers are dropped
  const live = useRef({});
  live.current = { turns, chatId, waiting, voiceOn, aiVoice, guide };

  const say = useCallback(async (text) => {
    if (!live.current.aiVoice) return;
    setSpeaking(true);
    await speak(text);
    // Something else may have started talking since.
    if (!window.speechSynthesis?.speaking) setSpeaking(false);
  }, []);
  const hush = useCallback(() => {
    stopSpeaking();
    setSpeaking(false);
  }, []);

  // ---- Chat ----
  const load = useCallback(async () => {
    const visit = visitRef.current;
    const chosen = chosenRef.current;
    const { data, error: loadError } = await getAiChat();
    if (visit !== visitRef.current || live.current.waiting || chosen !== chosenRef.current) return;
    // A visit starts with a new chat; coming back to the page keeps the one you had open.
    if (!chosen) setTurns([]);
    if (data) {
      chosenRef.current = chosen || 1;
      setChats(data.chats);
      setEnabled(data.enabled);
      setOutOfCredits(data.out_of_credits);
      setInquirySent(data.inquiry_sent);
    }
    setError(loadError || "");
  }, []);

  /** Returns whether it was answered, so the page can keep the text if not. */
  const ask = useCallback(
    async (question) => {
      const message = question.trim();
      if (!message || live.current.waiting || !live.current.turns) return false;
      const visit = visitRef.current;
      const chat = live.current.chatId;
      chosenRef.current += 1;
      live.current.waiting = true;
      hush();
      setError("");
      setNotice("");
      setWaiting(true);
      setTurns((t) => [...t, { role: "user", text: message }]);
      const { data, error: askError, code } = await askAi(message, chat);
      if (visit !== visitRef.current) return false;
      setWaiting(false);
      if (!data) {
        // Not saved on the server either.
        setTurns((t) => t.slice(0, -1));
        if (code === "chat_gone") {
          // Deleted in another tab, or too old.
          setTurns([]);
          setChatId(null);
          setChats((all) => all?.filter((c) => c.id !== chat));
        }
        if (code === "out_of_credits") setOutOfCredits(true);
        setError(askError);
        setNotice(askError);
        if (live.current.voiceOn) say(askError);
        return false;
      }
      const turn = { role: "assistant", text: data.reply, buttons: data.buttons };
      setTurns((t) => [...t, turn]);
      setChatId(data.chat?.id || null);
      setChats((all) => [data.chat, ...(all || []).filter((c) => c.id !== (data.chat?.id || chat))].filter(Boolean));
      if (live.current.voiceOn) say(offeredGuide(turn) ? `${turn.text}\nWant me to show you?` : turn.text);
      return true;
    },
    [hush, say],
  );

  const newChat = useCallback(() => {
    if (live.current.waiting) return;
    chosenRef.current += 1;
    hush();
    setTurns([]);
    setChatId(null);
    setError("");
  }, [hush]);

  /** Goes back to a past chat. Returns an error, or nothing. */
  const openChat = useCallback(
    async (id) => {
      if (live.current.waiting || id === live.current.chatId) return null;
      const before = live.current;
      chosenRef.current += 1;
      const chosen = chosenRef.current;
      hush();
      setError("");
      setTurns(null);
      const { data, error: openError } = await openAiChat(id);
      if (chosen !== chosenRef.current) return null;
      setTurns(data ? data.turns : before.turns || []);
      if (data) setChatId(id);
      else load(); // it may be gone; refresh the list
      return openError;
    },
    [hush, load],
  );

  /** Deletes one chat, or all of them without an id. Returns an error, or nothing. */
  const deleteChat = useCallback(
    async (id) => {
      const { error: deleteError } = await (id ? deleteAiChat(id) : deleteAllAiChats());
      if (deleteError) return deleteError;
      setChats((all) => (id ? (all || []).filter((c) => c.id !== id) : []));
      if (!id || id === live.current.chatId) newChat();
      return null;
    },
    [newChat],
  );

  const sendInquiry = useCallback(async () => {
    const { error: inquiryError } = await sendAiInquiry();
    if (!inquiryError) setInquirySent(true);
    return inquiryError;
  }, []);

  // ---- Show me ----
  // The cursor and captions go, but the page stays as it is, so the user can
  // carry on from where the guide stopped.
  const endGuide = useCallback(
    (control, next) => {
      if (controlRef.current !== control) return;
      controlRef.current = null;
      control.stop();
      hush();
      setGuide(next);
      setPracticeMode(false);
    },
    [hush],
  );
  const stopGuide = useCallback(() => {
    if (controlRef.current) endGuide(controlRef.current, null);
    else setGuide(null);
  }, [endGuide]);

  const runGuideNow = useCallback(
    async (name) => {
      stopGuide();
      const control = createControl();
      controlRef.current = control;
      setPracticeMode(true); // nothing can be saved until it ends
      closePanel();
      hush();
      setNotice("");
      setGuide({ name, phase: "running", say: "Here we go. I won't save anything." });
      const show = (patch) => controlRef.current === control && setGuide((g) => ({ ...g, ...patch }));
      let failed = null;
      try {
        await closeForms();
        control.check();
        await runGuide(name, { control, show, say });
      } catch (e) {
        if (e instanceof GuideStopped) return;
        failed = { name, phase: "failed", say: (e instanceof TargetMissing && e.message) || "I couldn't find the next step on this page, so I stopped." };
      }
      endGuide(control, failed);
      if (failed) say(failed.say);
      else setLessonsDone((done) => [...done.filter((other) => other !== name), name]);
    },
    [closePanel, endGuide, hush, say, stopGuide],
  );

  const showMe = useCallback(
    (name) => {
      if (!GUIDES[name]) return;
      // In a voice chat they've already chosen.
      if (live.current.voiceOn || !canSpeak) runGuideNow(name);
      else setGuide({ name, phase: "prompt" });
    },
    [runGuideNow],
  );
  const answerPrompt = useCallback(
    (withVoice) => {
      live.current.aiVoice = withVoice;
      setAiVoice(withVoice);
      runGuideNow(live.current.guide.name);
    },
    [runGuideNow],
  );
  const pauseGuide = useCallback(() => {
    if (!controlRef.current) return;
    controlRef.current.pause();
    hush();
    setGuide((g) => ({ ...g, phase: "paused" }));
  }, [hush]);
  const resumeGuide = useCallback(() => {
    if (!controlRef.current) return;
    hush();
    setGuide((g) => ({ ...g, phase: "running" }));
    controlRef.current.resume();
  }, [hush]);

  // ---- Lesson mode ----
  const setLessonMode = useCallback(
    (on) => {
      if (on) {
        localStorage.setItem(LESSON_MODE, "on");
        newChat(); // lessons are a task of their own
      } else {
        localStorage.removeItem(LESSON_MODE);
        stopGuide();
      }
      setLessonModeState(on);
    },
    [newChat, stopGuide],
  );
  useEffect(() => {
    if (signedIn) setLessonsDone(readLessonsDone());
  }, [signedIn]);
  useEffect(() => {
    if (signedIn && lessonsDone.length) localStorage.setItem(lessonsDoneKey(), JSON.stringify(lessonsDone));
  }, [signedIn, lessonsDone]);

  // ---- Voice chat ----
  const toggleAiVoice = useCallback(() => {
    const on = !live.current.aiVoice;
    live.current.aiVoice = on;
    setAiVoice(on);
    if (!on) hush();
  }, [hush]);

  /** The microphone button: opens a voice chat, then mutes and unmutes. */
  const pressMic = useCallback(() => {
    const { voiceOn: on, guide: g } = live.current;
    setNotice("");
    setHeard("");
    const guideRunning = g?.phase === "running";
    if (guideRunning) pauseGuide(); // like raising a hand
    if (on) {
      setMicMuted((muted) => (guideRunning ? false : !muted));
      return;
    }
    if (g?.phase === "prompt") setGuide(null);
    live.current.voiceOn = true;
    live.current.aiVoice = canSpeak;
    setVoiceOn(true);
    setMicMuted(false);
    setAiVoice(canSpeak);
    if (!g || g.phase === "prompt") say(GREETING);
  }, [pauseGuide, say]);

  const endVoice = useCallback(() => {
    live.current.voiceOn = false;
    setVoiceOn(false);
    setHeard("");
    setNotice("");
    hush();
  }, [hush]);

  const onHeard = useCallback(
    (text) => {
      setHeard("");
      const { guide: g, turns: t } = live.current;
      const command = spokenCommand(text);
      if (command === "bye") {
        stopGuide();
        endVoice();
        return;
      }
      if (g?.phase === "paused") {
        if (command === "continue" || command === "again" || command === "yes") return void resumeGuide();
        stopGuide();
        if (command === "stop") return;
      } else if (g) {
        if (command === "again") return void runGuideNow(g.name);
        setGuide(null);
        if (command === "stop") return;
      } else if (command === "yes" && offeredGuide(t?.[t.length - 1])) {
        return void showMe(offeredGuide(t[t.length - 1]));
      }
      ask(text);
    },
    [ask, endVoice, resumeGuide, runGuideNow, showMe, stopGuide],
  );

  // The microphone is only open when it's the user's turn to talk.
  const listening = voiceOn && !micMuted && !speaking && !waiting && guide?.phase !== "running";
  useEffect(() => {
    if (!listening) return undefined;
    let quiet;
    const mute = (why) => {
      setMicMuted(true);
      setHeard("");
      setNotice(why);
    };
    const stillThere = () => {
      clearTimeout(quiet);
      quiet = setTimeout(() => mute("I muted your microphone because it was quiet. Unmute it to keep talking."), QUIET_MS);
    };
    stillThere();
    const stop = listen({
      onInterim: (text) => {
        stillThere();
        setHeard(text);
      },
      onHeard,
      onProblem: mute,
    });
    return () => {
      clearTimeout(quiet);
      stop();
    };
  }, [listening, onHeard]);

  /** Ends everything at once: the cursor, the captions, the voice and the microphone. */
  const stopAll = useCallback(() => {
    endVoice();
    stopGuide();
  }, [endVoice, stopGuide]);

  // Never listen, talk or click in a tab nobody is looking at. The user's own
  // Back or Forward ends it too; the guides only ever move by pressing links.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) stopAll();
    };
    const onBack = () => {
      if (controlRef.current) stopAll();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", stopAll);
    window.addEventListener("popstate", onBack);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", stopAll);
      window.removeEventListener("popstate", onBack);
    };
  }, [stopAll]);

  useEffect(() => {
    if (outOfCredits) endVoice(); // lessons cost nothing, so they go on
  }, [outOfCredits, endVoice]);

  useEffect(() => {
    if (signedIn) return;
    visitRef.current += 1;
    chosenRef.current = 0;
    stopAll();
    setLessonMode(false);
    setLessonsDone([]);
    setTurns(null);
    setChatId(null);
    setChats(null);
    setOutOfCredits(false);
    setInquirySent(false);
    setWaiting(false);
    setError("");
  }, [signedIn, stopAll, setLessonMode]);

  const value = useMemo(
    () => ({
      turns, enabled, outOfCredits, inquirySent, sendInquiry, waiting, error, load, ask,
      chatId, chats, newChat, openChat, deleteChat, lessonMode, setLessonMode, lessonsDone,
      voiceOn, micMuted, aiVoice, speaking, listening, heard, notice, canListen, canSpeak,
      pressMic, toggleAiVoice, endVoice, hush,
      guide, showMe, answerPrompt, pauseGuide, resumeGuide, stopGuide, stopAll, runGuideNow,
    }),
    [
      turns, enabled, outOfCredits, inquirySent, sendInquiry, waiting, error, load, ask,
      chatId, chats, newChat, openChat, deleteChat, lessonMode, setLessonMode, lessonsDone,
      voiceOn, micMuted, aiVoice, speaking, listening, heard, notice,
      pressMic, toggleAiVoice, endVoice, hush,
      guide, showMe, answerPrompt, pauseGuide, resumeGuide, stopGuide, stopAll, runGuideNow,
    ],
  );
  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}

export const useAssistant = () => useContext(AssistantContext);
