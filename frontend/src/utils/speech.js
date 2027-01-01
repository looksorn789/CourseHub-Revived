/**
 * CourseAi's voice and ears, using what's built into the browser.
 * No audio ever reaches CourseHub: we only get the text the browser heard.
 */
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

export const canSpeak = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
export const canListen = Boolean(Recognition);

const NICE_VOICES = /natural|aria|jenny|samantha|ava|zira/i;

function pickVoice() {
  const english = window.speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
  // Voices on this device keep answers private; others send the text to a server.
  const local = english.filter((v) => v.localService);
  return local.find((v) => NICE_VOICES.test(v.name)) || local[0] || null;
}
if (canSpeak) window.speechSynthesis.getVoices(); // starts loading them

let speaking = 0;

export function stopSpeaking() {
  speaking += 1;
  if (canSpeak) window.speechSynthesis.cancel();
}

/** Say something. Resolves when it's finished or stopped. */
export async function speak(text) {
  stopSpeaking();
  if (!canSpeak) return;
  const mine = speaking;
  // Sentence by sentence: Chrome goes silent in the middle of long texts.
  const sentences = text.match(/[^.!?\n]+[.!?]*/g) || [];
  for (const sentence of sentences) {
    if (speaking !== mine) return;
    if (!sentence.trim()) continue;
    await new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(sentence.trim());
      const voice = pickVoice();
      if (voice) utterance.voice = voice;
      utterance.lang = voice?.lang || "en-US";
      // Some browsers never report the end, so don't wait forever.
      const timer = setTimeout(resolve, 4000 + sentence.length * 120);
      utterance.onend = utterance.onerror = () => {
        clearTimeout(timer);
        resolve();
      };
      window.speechSynthesis.speak(utterance);
    });
  }
}

const PROBLEMS = {
  "not-allowed": "Your microphone is blocked. Allow it in your browser's site settings, then unmute.",
  "service-not-allowed": "Your browser doesn't allow speech recognition here.",
  "audio-capture": "I can't find a microphone.",
  network: "Your browser couldn't turn your speech into text. Check your connection, then unmute.",
};

/** Listen until the returned function is called. */
export function listen({ onInterim, onHeard, onProblem }) {
  let stopped = false;
  let timer;
  let recognition;

  const start = () => {
    recognition = new Recognition();
    recognition.lang = /^en/i.test(navigator.language) ? navigator.language : "en-US";
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      if (stopped) return;
      const result = event.results[event.results.length - 1];
      const text = result[0].transcript.trim();
      if (!text) return;
      if (result.isFinal) onHeard(text);
      else onInterim(text);
    };
    recognition.onerror = ({ error }) => {
      if (stopped || !PROBLEMS[error]) return; // silence is fine
      stopped = true;
      onProblem(PROBLEMS[error]);
    };
    // It stops after every sentence, so start again until we're told not to.
    recognition.onend = () => {
      if (!stopped) timer = setTimeout(start, 300);
    };
    try {
      recognition.start();
    } catch {
      timer = setTimeout(start, 1000); // the last one is still closing
    }
  };
  timer = setTimeout(start, 250); // don't catch the end of CourseAi's own voice

  return () => {
    stopped = true;
    clearTimeout(timer);
    recognition?.abort();
  };
}

const YES = new Set(["yes", "yeah", "yep", "sure", "ok", "okay", "show", "go", "do"]);
const FILLER = new Set(["please", "me", "it", "ahead", "how", "now", "lets", "on", "and", "that"]);
const COMMANDS = [
  ["bye", /^(ok |okay )?(good ?bye|bye|bye bye|stop listening|end (the )?(voice )?chat|thats all)$/],
  ["stop", /^(stop|cancel|quit|close)( it| the guide)?$/],
  ["continue", /^(continue|resume|keep going|carry on|go on)$/],
  ["again", /^(again|repeat|replay|(show me|do it|watch|repeat that|play it) again)$/],
];

/** A short spoken command, or null if it's something to ask CourseAi. */
export function spokenCommand(text) {
  const plain = text.toLowerCase().replace(/['’]/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  const command = COMMANDS.find(([, pattern]) => pattern.test(plain));
  if (command) return command[0];
  const words = plain.split(" ");
  return words.every((w) => YES.has(w) || FILLER.has(w)) && words.some((w) => YES.has(w)) ? "yes" : null;
}
