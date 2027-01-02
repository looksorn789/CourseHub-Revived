import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { BookOpen } from "lucide-react";

const LINKS = [
  { label: "Features", section: "features-section" },
  { label: "Courses", section: "courses-section" },
  { label: "About", section: "about-section" },
];
const focus = "focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600";

/** Floating bar. The line along its bottom edge fills as you read down the page. */
export default function LandingHeader({ scrollTo }) {
  const progress = useRef(null);

  useEffect(() => {
    const update = () => {
      const { scrollHeight, clientHeight, scrollTop } = document.documentElement;
      const read = scrollTop / Math.max(scrollHeight - clientHeight, 1);
      progress.current.style.transform = `scaleX(${Math.min(read, 1)})`;
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <header className="fixed inset-x-0 top-3 z-50 px-3 sm:top-4 sm:px-4">
      <div className="relative mx-auto flex h-14 max-w-5xl items-center justify-between overflow-hidden rounded-2xl border border-green-900/10 bg-white/90 pl-3 pr-2 shadow-lg shadow-green-900/10 backdrop-blur-md sm:pl-4 md:grid md:grid-cols-[1fr_auto_1fr]">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className={`flex items-center gap-2 justify-self-start rounded-lg text-green-800 ${focus}`}
        >
          <BookOpen className="hidden h-6 w-6 min-[360px]:block" aria-hidden="true" />
          <span className="font-display text-xl font-semibold sm:text-2xl tracking-tight [font-variation-settings:'opsz'_72]">CourseHub</span>
        </button>
        {/* These only scroll this page, so small screens do without them. */}
        <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
          {LINKS.map(({ label, section }) => (
            <button
              key={section}
              type="button"
              onClick={() => scrollTo(section)}
              className={`rounded-lg px-3 py-2 font-display font-medium text-gray-700 transition-colors hover:bg-green-50 hover:text-green-800 ${focus}`}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-1 justify-self-end">
          <Link
            to="/signin"
            className={`whitespace-nowrap rounded-lg px-1 py-2 font-display font-medium min-[375px]:px-2 sm:px-3 text-gray-700 transition-colors hover:text-green-800 ${focus}`}
          >
            Sign In
          </Link>
          <Link
            to="/signup"
            className={`whitespace-nowrap rounded-xl bg-green-700 px-3 sm:px-4 py-2.5 text-sm font-semibold text-snow transition-colors hover:bg-green-800 focus-visible:ring-offset-2 ${focus}`}
          >
            Get Started
          </Link>
        </div>
        <span ref={progress} aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-green-600" />
      </div>
    </header>
  );
}
