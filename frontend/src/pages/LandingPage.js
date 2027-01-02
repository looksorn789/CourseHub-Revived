import React from "react";
import { Pause, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import LandingHeader from "../components/landing/LandingHeader";
import SunriseBook from "../components/landing/SunriseBook";
import { Features, PopularCourses } from "../components/landing/InkSections";
import AboutWhiteboard from "../components/landing/AboutWhiteboard";
import JoinSection from "../components/landing/JoinSection";
import { wakeServer } from "../services/authService";

export default function LandingPage() {
  const [paused, setPaused] = useState(false);
  useEffect(wakeServer, []);

  const smoothScrollTo = (sectionId) => {
    document.getElementById(sectionId).scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  return (
    <div className="paper flex flex-col min-h-screen">
      <LandingHeader scrollTo={smoothScrollTo} />
      <main className="flex-1">
        <section className="relative flex min-h-[100svh] w-full flex-col items-center overflow-hidden pb-6">
          <div className="relative z-10 px-6 pt-[max(7rem,15vh)] text-center">
            <h1 className="font-display text-5xl font-semibold leading-[1.05] tracking-tight text-green-900 sm:text-6xl lg:text-7xl">
              Welcome to
              <br />
              CourseHub
            </h1>
            <p className="mx-auto mt-6 max-w-md text-lg text-gray-700 text-balance">
              Collaborate with fellow students, share knowledge, and excel in your courses.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                to="/signup"
                className="rounded-xl bg-green-700 px-6 py-3 font-semibold text-snow transition-colors hover:bg-green-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2"
              >
                Get Started
              </Link>
              <button
                type="button"
                onClick={() => smoothScrollTo("features-section")}
                className="rounded-xl border border-green-700/30 bg-white px-6 py-3 font-semibold text-green-800 transition-colors hover:bg-green-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2"
              >
                Learn More
              </button>
            </div>
          </div>
          <div className="sunrise-stage">
            <SunriseBook paused={paused} />
          </div>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play the animation" : "Pause the animation"}
            className="absolute bottom-4 right-4 flex h-11 w-11 items-center justify-center rounded-full border border-green-900/10 bg-white/90 text-green-800 shadow-sm hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 motion-reduce:hidden"
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
        </section>
        <Features />
        <PopularCourses />
        <AboutWhiteboard />
        <JoinSection />
      </main>
      <footer className="flex flex-col py-6 w-full shrink-0 items-center justify-center px-4 md:px-6 border-t">
        <p className="text-xs text-gray-500 text-center">
          © 2024 CourseHub. All rights reserved.
        </p>
      </footer>
    </div>
  );
}
