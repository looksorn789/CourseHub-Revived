import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import "./InkSections.css";

/** [ref, seen]: seen turns true once the element scrolls into view. */
function useSeen() {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        observer.disconnect();
      },
      { threshold: 0.3 },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, seen];
}

// Every drawing starts and ends at the same height on its edges, so side by
// side they are one line. `gold` is filled in, `details` are drawn last.
const FEATURES = [
  {
    title: "Course Channels",
    text: "Join specific course channels and collaborate with your peers.",
    line: "M0 150H96C96 114 112 102 130 102A16 16 0 1 1 130.1 102C148 102 164 114 164 150C164 98 180 84 200 84A20 20 0 1 1 200.1 84C220 84 236 98 236 150C236 114 252 102 270 102A16 16 0 1 1 270.1 102C288 102 304 114 304 150H400",
    gold: "M200 84A20 20 0 1 1 200.1 84Z",
  },
  {
    title: "Discussion Forums",
    text: "Create posts, ask questions, and participate in discussions.",
    line: "M0 150H112L124 120H104A14 14 0 0 1 90 106V54A14 14 0 0 1 104 40H216A14 14 0 0 1 230 54V106A14 14 0 0 1 216 120H144L112 150H302L290 126H260A12 12 0 0 1 248 114V88A12 12 0 0 1 260 76H312A12 12 0 0 1 324 88V114A12 12 0 0 1 312 126H304L302 150H400",
    gold: "M302 150L290 126H260A12 12 0 0 1 248 114V88A12 12 0 0 1 260 76H312A12 12 0 0 1 324 88V114A12 12 0 0 1 312 126H304Z",
    details: "M112 70H208M112 90H176",
  },
  {
    title: "User Profiles",
    text: "Customize your profile and connect with other students.",
    line: "M0 150H118V52A12 12 0 0 1 130 40H270A12 12 0 0 1 282 52V150H400",
    gold: "M164 88A15 15 0 1 1 164.1 88Z",
    details: "M138 126C138 102 150 96 164 96S190 102 190 126ZM164 88A15 15 0 1 1 164.1 88ZM212 74H258M212 94H258M212 114H240",
  },
];

const COURSES = [
  { name: "Math 101", doodle: "M4 24H60M10 4V44M10 24C18-4 26-4 34 24S50 52 58 24" },
  { name: "CS 301", doodle: "M20 8 6 24 20 40M44 8 58 24 44 40M37 6 27 42" },
  { name: "Physics 51", doodle: "M10 6H54M32 6 50 34M50 34A5 5 0 1 1 49.9 34M14 36C20 42 26 44 32 44" },
];

export function Features() {
  const [ref, seen] = useSeen();
  return (
    <section id="features-section" className="w-full scroll-mt-16 py-20 md:py-28">
      <h2 className="px-6 text-center font-display text-4xl font-semibold tracking-tight text-green-900 sm:text-5xl">
        Key Features
      </h2>
      <div ref={ref} className={`ink-row mt-14 grid gap-y-14 md:grid-cols-3 ${seen ? "ink-row--seen" : ""}`}>
        {FEATURES.map(({ title, text, line, gold, details }) => (
          <div key={title} className="text-center">
            <svg viewBox="0 20 400 136" aria-hidden="true" className="ink-drawing block w-full">
              <path d={gold} className="ink-gold" />
              <path d={line} pathLength="1" className="ink-line" />
              {details && <path d={details} className="ink-details" />}
            </svg>
            <h3 className="mt-6 px-6 font-display text-2xl font-semibold text-green-900">{title}</h3>
            <p className="mx-auto mt-2 max-w-xs px-6 text-gray-700">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Set like a book's table of contents. */
export function PopularCourses() {
  return (
    <section id="courses-section" className="w-full scroll-mt-16 px-6 py-20 md:py-28">
      <div className="mx-auto max-w-3xl">
        <h2 className="text-center font-display text-4xl font-semibold tracking-tight text-green-900 sm:text-5xl">
          Popular Courses
        </h2>
        <p className="mt-4 text-center text-lg text-gray-700">
          Join the discussion and collaborate with your classmates.
        </p>
        <ul className="mt-12">
          {COURSES.map(({ name, doodle }) => (
            <li key={name}>
              <Link
                to="/signin"
                aria-label={`Join the ${name} channel`}
                className="group flex items-center gap-4 rounded-lg py-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 sm:gap-6"
              >
                <svg viewBox="0 0 64 48" aria-hidden="true" className="ink-doodle h-10 w-14 shrink-0">
                  <path d={doodle} />
                </svg>
                <span className="whitespace-nowrap font-display text-2xl font-semibold text-green-900 sm:text-3xl">{name}</span>
                <span aria-hidden="true" className="ink-leader" />
                <span className="inline-flex items-center gap-2 whitespace-nowrap font-semibold text-green-700 group-hover:text-green-900">
                  <span className="sm:hidden">Join</span>
                  <span className="hidden sm:inline">Join Channel</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
