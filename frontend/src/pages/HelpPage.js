import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { MainLayout } from "../components/layout/MainLayout";
import { useAssistant } from "../context/AssistantContext";
import Accordion from "../components/ui/Accordion";
// Describes how the app works today; update it with the features. CourseAi
// answers from backend/ai/faq.json, which must be an identical copy.
import FAQ from "../data/faq.json";

/** Help Center: searchable questions by topic, and CourseAi for the rest. */
function HelpPage() {
  const [query, setQuery] = useState("");
  const typed = query.trim();
  const { lessonMode } = useAssistant(); // closes the CourseAi page

  const sections = useMemo(() => {
    const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
    return FAQ.map((s) => ({
      ...s,
      items: s.items.filter((i) => words.every((word) => `${i.q} ${i.a}`.toLowerCase().includes(word))),
    })).filter((s) => s.items.length);
  }, [typed]);

  return (
    <MainLayout>
      <div className="px-4 pb-16 pt-8 sm:pt-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-green-900 sm:text-4xl">Help Center</h1>
        <div className="ink-field mt-6 flex items-center gap-3">
          <Search className="h-5 w-5 shrink-0 text-gray-500" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="What do you need help with?"
            aria-label="Search help questions"
            data-guide="help-search"
          />
        </div>

        {sections.map((section) => (
          <section key={section.topic} className="mt-10">
            <h2 className="border-b border-[color:var(--rule)] pb-3 font-display text-xl font-semibold text-gray-900">{section.topic}</h2>
            <Accordion.Root type="multiple">
              {section.items.map((item) => (
                <Accordion.Item key={item.q} value={item.q} className="border-[color:var(--rule)]">
                  <Accordion.Trigger className="gap-4 rounded text-base font-medium text-gray-800 hover:text-green-800 hover:no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 data-[state=open]:text-green-800">
                    {item.q}
                  </Accordion.Trigger>
                  <Accordion.Content className="max-w-prose text-base leading-relaxed text-gray-700">{item.a}</Accordion.Content>
                </Accordion.Item>
              ))}
            </Accordion.Root>
          </section>
        ))}

        <p className="mt-10 text-gray-700">
          {sections.length === 0 ? `Nothing here about "${typed}". ` : "Didn't find it? "}
          {lessonMode ? (
            <button type="button" disabled className="cursor-not-allowed font-semibold text-gray-500">Ask CourseAi</button>
          ) : (
            <Link to="/courseai" state={typed ? { question: typed } : undefined} className="font-semibold text-green-800 underline underline-offset-2">
              Ask CourseAi
            </Link>
          )}
          {sections.length === 0 ? " instead, or try other words." : " in your own words."}
          {lessonMode && <span className="block text-sm text-gray-600">Its page is closed in lesson mode. Ask in the bar at the bottom instead.</span>}
        </p>
      </div>
    </MainLayout>
  );
}

export default HelpPage;
