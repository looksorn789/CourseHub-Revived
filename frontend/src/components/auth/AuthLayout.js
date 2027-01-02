import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useOutlet } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { wakeServer } from "../../services/authService";
import "./Auth.css";

const TURN = 1000; // ms; the same as --turn in Auth.css
const ORDER = ["signin", "signup", "forgot-password", "reset-password"];
const placeInBook = (pathname) => ORDER.indexOf(pathname.split("/")[1]);

/**
 * Every signed-out form is a spread in one book. Going to another form turns the
 * page: for a moment both spreads are there, the old one on its way over.
 */
export default function AuthLayout() {
  const { pathname } = useLocation();
  const outlet = useOutlet();
  useEffect(wakeServer, []);

  const lastOutlet = useRef(outlet);
  const [{ current, leaving }, setBook] = useState({ current: pathname, leaving: null });

  // While rendering, so the old page never disappears for a frame.
  if (current !== pathname) {
    const way = placeInBook(pathname) > placeInBook(current) ? "forward" : "back";
    setBook({ current: pathname, leaving: { pathname: current, outlet: lastOutlet.current, way } });
  }

  useEffect(() => {
    lastOutlet.current = outlet;
  });

  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => setBook((book) => ({ ...book, leaving: null })), TURN);
    return () => clearTimeout(timer);
  }, [leaving]);

  return (
    <div className="paper auth-page">
      <Link
        to="/"
        aria-label="CourseHub home"
        className="flex items-center gap-2 self-start rounded-lg p-2 text-green-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
      >
        <BookOpen className="h-6 w-6" aria-hidden="true" />
        <span className="font-display text-2xl font-semibold tracking-tight [font-variation-settings:'opsz'_72]">
          CourseHub
        </span>
      </Link>
      <main className="book">
        {leaving && (
          <div key={leaving.pathname} className={`spread leaving ${leaving.way}`} aria-hidden="true" inert="">
            {leaving.outlet}
          </div>
        )}
        <div key={pathname} className={`spread ${leaving ? `arriving ${leaving.way}` : ""}`}>
          {outlet}
        </div>
      </main>
    </div>
  );
}
