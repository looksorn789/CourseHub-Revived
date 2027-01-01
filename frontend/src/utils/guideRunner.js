import data from "../data/guides.json";

/**
 * Plays a guide from data/guides.json on the real pages. Steps are written by
 * us, never by the AI, and a button in `neverPress` is only ever pointed at.
 */
export const GUIDES = data.guides;

const MOVE_MS = 1400; // matches the cursor's transition in AssistantDock
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class GuideStopped extends Error {}
export class TargetMissing extends Error {}

// These are in the menu behind the profile picture, except on phones.
const IN_ACCOUNT_MENU = ["nav-profile", "nav-dark-mode"];

/** Lets the dock pause, resume and stop a running guide. */
export function createControl() {
  let wake = [];
  const change = (patch) => () => {
    Object.assign(control, patch);
    wake.forEach((resolve) => resolve());
    wake = [];
  };
  const changed = () => new Promise((resolve) => wake.push(resolve));
  const check = () => {
    if (control.stopped) throw new GuideStopped();
  };
  const control = {
    paused: false,
    stopped: false,
    pause: change({ paused: true }),
    resume: change({ paused: false }),
    stop: change({ stopped: true }),
    /** Waits until it's playing. */
    async playing() {
      while (control.paused && !control.stopped) await changed();
      check();
    },
    async wait(promise) {
      await Promise.race([promise, changed()]);
      check();
    },
    check,
  };
  return control;
}

const visible = (el) => {
  const { width, height } = el.getBoundingClientRect();
  return width > 0 && height > 0 && getComputedStyle(el).visibility !== "hidden";
};
const findNow = (name) => [...document.querySelectorAll(`[data-guide="${name}"]`)].find(visible);

/** Finds a target once it has stopped moving (menus and dialogs slide in). */
async function find(name, control, timeout, toPress) {
  const end = Date.now() + timeout;
  let last = "";
  while (Date.now() < end) {
    const el = findNow(name);
    const box = el ? JSON.stringify(el.getBoundingClientRect()) : "";
    if (el && box === last && !(toPress && el.disabled)) return el;
    last = box;
    await control.wait(sleep(150));
  }
  return null;
}

/** Where the cursor points: the middle, or near the top of something tall. */
export function pointOn(el) {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { x: left + width / 2, y: top + Math.min(height / 2, 44) };
}

async function press(el, name, control) {
  if (data.neverPress.includes(name) || el.dataset.guide !== name) throw new TargetMissing("");
  const { x, y } = pointOn(el);
  const options = { bubbles: true, cancelable: true, view: window, button: 0, clientX: x, clientY: y };
  const pointer = { ...options, pointerId: 1, pointerType: "mouse", isPrimary: true };
  el.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, buttons: 1 }));
  el.dispatchEvent(new MouseEvent("mousedown", { ...options, buttons: 1 }));
  await sleep(80); // like a real click; dropdowns open in between
  control.check();
  el.dispatchEvent(new PointerEvent("pointerup", pointer));
  el.dispatchEvent(new MouseEvent("mouseup", options));
  el.dispatchEvent(new MouseEvent("click", options));
}

async function type(el, text, control) {
  const prototype = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const { set } = Object.getOwnPropertyDescriptor(prototype, "value"); // React only notices this one
  for (let i = 1; i <= text.length; i += 1) {
    set.call(el, text.slice(0, i));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    await control.wait(sleep(45));
    if (control.paused) return;
  }
}

const targetOf = (step) => step.press || step.type || step.point;
const readingTime = (text) => Math.max(2200, text.split(/\s+/).length * 330);

/**
 * @param show  called with what the dock should display
 * @param say   speaks a caption; resolves straight away when the voice is off
 */
export async function runGuide(name, { control, show, say }) {
  const { steps } = GUIDES[name];

  // Move to a target and explain it, starting over after a pause.
  const present = async (el, caption, text) => {
    for (;;) {
      await control.playing();
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      show({ target: el, say: caption, pressing: false });
      const typing = text ? sleep(MOVE_MS).then(() => (control.paused || control.stopped ? null : type(el, text, control))) : null;
      typing?.catch(() => {}); // a stop is reported by control.wait below
      const spoken = Promise.all([say(caption), sleep(Math.max(MOVE_MS + 300, readingTime(caption))), typing]);
      await control.wait(spoken);
      if (!control.paused) return;
    }
  };
  const click = async (el, target) => {
    show({ pressing: true });
    await sleep(250);
    control.check();
    if (!el.isConnected) throw new TargetMissing("");
    await press(el, target, control);
    await control.wait(sleep(600));
    show({ pressing: false });
  };

  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    const target = targetOf(step);
    await control.playing();
    // A detour that only smaller screens need.
    if (step.smallScreen && findNow(targetOf(steps[i + 1]))) continue;
    show({ step: i + 1, total: steps.length });

    if (target.startsWith("nav-") && !findNow(target)) {
      const opener = IN_ACCOUNT_MENU.includes(target) && findNow("account-menu") ? "account-menu" : "menu-open";
      const menu = await find(opener, control, 3000, true);
      if (menu) {
        await present(menu, "First, open the menu.");
        await click(menu, opener);
      }
    }
    const el = await find(target, control, step.optional ? 2500 : 8000, Boolean(step.press));
    if (!el) {
      if (step.optional) continue;
      throw new TargetMissing(step.missing || "");
    }
    await present(el, step.say, step.text);
    if (step.press) await click(el, target);
  }
}

/** Closes open forms, so a guide can start from the plain page. */
export async function closeForms() {
  await sleep(100); // the "Show me" pop-up is still closing
  for (let i = 0; i < 4; i += 1) {
    if (!document.querySelector('[role="dialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"]')) break;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await sleep(80);
  }
}
