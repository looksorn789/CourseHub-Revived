import { useEffect, useRef } from "react";
import "./SunriseBook.css";

// One unbroken line: in from the left edge, around the book, and out to the pen.
const LINE = [
  "M-1600 400 C-1350 320 -1060 375 -900 430 C-640 520 -420 330 -160 410 S120 440 224 360", // in from the left
  "L236 250 C290 230 360 232 400 262 L400 376", // left page, then down the fold
  "C355 342 285 338 224 360 L222 374 C285 352 355 356 400 392", // its bottom edge and thickness
  "C445 356 515 352 578 374 L576 360 L564 250 C510 230 440 232 400 262", // the same on the right
  "L400 376 C445 342 515 338 576 360 L578 374",
  "C604 402 536 446 480 432 C436 420 474 394 522 412 C552 424 576 420 598 408", // the loop to the pen
].join(" ");
const PAGES =
  "M400 262 C360 232 290 230 236 250 L222 374 C285 352 355 356 400 392 C445 356 515 352 578 374 L564 250 C510 230 440 232 400 262Z";
const RAYS = Array.from({ length: 32 }, (_, i) => ({ angle: (i * 360) / 32, end: i % 2 ? 132 : 158 }));

const DRAW = 6; // seconds
const SUNRISE = [5, 9];
const FIRST_TURN = 11;
const TURN_EVERY = 9;
const TURN = 3;

const between = (t, from, to) => Math.min(Math.max((t - from) / (to - from), 0), 1);
const gentle = (x) => 0.5 - Math.cos(Math.PI * x) / 2;

/** A page on its way over: 0 lies on the right, 1 on the left. */
function turningPage(x) {
  const side = Math.cos(Math.PI * x);
  const lift = Math.sin(Math.PI * x);
  const at = (dx, y, up) => `${(400 + dx * side).toFixed(1)} ${(y - up * lift).toFixed(1)}`;
  return `M400 262 C${at(40, 232, 40)} ${at(110, 230, 66)} ${at(164, 250, 60)} L${at(176, 360, 60)} C${at(115, 338, 66)} ${at(45, 342, 40)} 400 376Z`;
}

/**
 * The landing page's background: a pen draws a book and the sun rises from it.
 * Everything follows one clock, so pausing freezes it all. Purely decoration.
 */
export default function SunriseBook({ paused }) {
  const svg = useRef(null);
  const time = useRef(0);

  useEffect(() => {
    const part = (name) => svg.current.querySelector(`[data-part="${name}"]`);
    const [line, pages, sun, rays, page, pen] = ["line", "pages", "sun", "rays", "page", "pen"].map(part);
    const length = line.getTotalLength();
    line.style.strokeDasharray = length;
    // Start at the edge of the screen, or nothing would happen for a while.
    const toScreen = line.getScreenCTM();
    let start = 0;
    while (start < length && line.getPointAtLength(start).matrixTransform(toScreen).x < 0) start += 20;

    const paint = (t) => {
      const drawn = start + (length - start) * gentle(between(t, 0, DRAW));
      line.style.strokeDashoffset = length - drawn;
      const tip = line.getPointAtLength(drawn);
      const writing = t < DRAW ? Math.sin(t * 5) * 2.5 : Math.sin((t - DRAW) * 0.8) * 1.2;
      pen.setAttribute("transform", `translate(${tip.x} ${tip.y}) rotate(${36 + writing})`);
      pages.style.opacity = between(t, DRAW - 1.6, DRAW - 0.6);

      const risen = gentle(between(t, ...SUNRISE));
      sun.setAttribute("cy", 322 - 84 * risen);
      sun.style.opacity = between(risen, 0, 0.15);
      rays.style.opacity = between(risen, 0.5, 1);
      rays.setAttribute("transform", `translate(400 238) rotate(${t * 1.5}) scale(${0.8 + 0.2 * risen})`);

      const turn = t < FIRST_TURN ? 0 : ((t - FIRST_TURN) % TURN_EVERY) / TURN;
      const turning = turn > 0 && turn < 1;
      page.style.visibility = turning ? "visible" : "hidden";
      if (turning) page.setAttribute("d", turningPage(gentle(turn)));
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      paint(SUNRISE[1]); // the finished drawing
      return undefined;
    }
    paint(time.current);
    if (paused) return undefined;
    let last = null;
    let frame = requestAnimationFrame(function tick(now) {
      if (last !== null) time.current += Math.min((now - last) / 1000, 0.1); // no jump after a hidden tab
      last = now;
      paint(time.current);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [paused]);

  return (
    <svg ref={svg} className="sunrise-book" viewBox="0 70 800 400" aria-hidden="true">
      <defs>
        <clipPath id="sunrise-horizon">
          <rect x="0" y="-200" width="800" height="452" />
        </clipPath>
        <linearGradient id="sunrise-barrel">
          <stop offset="0" stopColor="#0f4024" />
          <stop offset=".35" stopColor="#4f9a6c" />
          <stop offset=".55" stopColor="#1f6b3d" />
          <stop offset="1" stopColor="#0f4024" />
        </linearGradient>
        <linearGradient id="sunrise-gold">
          <stop offset="0" stopColor="#b98a3e" />
          <stop offset=".4" stopColor="#f3d795" />
          <stop offset="1" stopColor="#b98a3e" />
        </linearGradient>
      </defs>

      <g clipPath="url(#sunrise-horizon)">
        <g data-part="rays" className="sunrise-rays" opacity="0">
          {RAYS.map(({ angle, end }) => (
            <line key={angle} x1="80" x2={end} transform={`rotate(${angle})`} />
          ))}
        </g>
      </g>
      <circle data-part="sun" className="sunrise-sun" cx="400" cy="322" r="60" opacity="0" />
      <path data-part="pages" className="sunrise-pages" d={PAGES} opacity="0" />
      <path data-part="line" className="sunrise-line" d={LINE} />
      <path data-part="page" className="sunrise-pages sunrise-line" visibility="hidden" />

      {/* The tip of the nib is at 0,0. */}
      <g data-part="pen" className="sunrise-pen">
        <path d="M0 0C-2-10-9-18-7-32H7C9-18 2-10 0 0Z" fill="url(#sunrise-gold)" />
        <path d="M0-2V-18" />
        <circle cy="-20" r="1.8" fill="#1d2f25" />
        <path d="M-7-32-8.5-58H8.5L7-32Z" fill="#1d2f25" />
        <path d="M-9.5-58H9.5V-63H-9.5Z" fill="url(#sunrise-gold)" />
        <path d="M-9.5-63-10.5-112H10.5L9.5-63Z" fill="url(#sunrise-barrel)" />
        <path d="M-11.5-112H11.5V-118H-11.5Z" fill="url(#sunrise-gold)" />
        <path d="M-11.5-118-10-172C-9-180 9-180 10-172L11.5-118Z" fill="url(#sunrise-barrel)" />
        <path d="M3-170H7V-130C7-126 3-126 3-130Z" fill="url(#sunrise-gold)" />
      </g>
    </svg>
  );
}
