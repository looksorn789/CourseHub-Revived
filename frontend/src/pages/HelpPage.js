import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { HelpCircle, Search, Sparkles } from "lucide-react";
import { MainLayout } from "../components/layout/MainLayout";
import Accordion from "../components/ui/Accordion";
// Describes how the app works today; update it with the features. CourseAi
// answers from backend/ai/faq.json, which must be an identical copy.
import FAQ from "../data/faq.json";

/** Help Center: searchable, collapsible FAQ plus a CourseAi prompt. */
function HelpPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FAQ;
    return FAQ.map((s) => ({
      ...s,
      items: s.items.filter((i) => `${i.q} ${i.a}`.toLowerCase().includes(q)),
    })).filter((s) => s.items.length);
  }, [query]);

  return (
    <MainLayout>
      <div className="px-4 py-6 sm:py-10">
        <div className="mb-6 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-green-100 text-green-700">
            <HelpCircle className="h-6 w-6" />
          </span>
          <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">Help Center</h1>
          <p className="mt-1 text-sm text-gray-500">Answers to common questions about CourseHub.</p>
        </div>

        <div className="relative mb-6">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search questions"
            aria-label="Search help questions"
            data-guide="help-search"
            className="h-11 w-full rounded-full border border-gray-200 bg-white pl-10 pr-4 text-sm focus:border-green-500 focus:outline-none focus:ring-1 focus:ring-green-500"
          />
        </div>

        {sections.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-gray-200 px-6 py-10 text-center text-sm text-gray-500">
            No questions match “{query}”. Try other words, or ask CourseAi below.
          </p>
        ) : (
          <div className="space-y-6">
            {sections.map((section) => (
              <section key={section.topic} className="rounded-2xl border border-gray-100 bg-white px-5 shadow-sm">
                <h2 className="pt-4 text-xs font-semibold uppercase tracking-wide text-green-700">{section.topic}</h2>
                <Accordion.Root type="multiple" className="w-full">
                  {section.items.map((item, i) => (
                    <Accordion.Item
                      key={item.q}
                      value={`${section.topic}-${i}`}
                      className={i === section.items.length - 1 ? "border-b-0" : "border-gray-100"}
                    >
                      <Accordion.Trigger className="text-base font-medium text-gray-900 hover:no-underline hover:text-green-700">
                        {item.q}
                      </Accordion.Trigger>
                      <Accordion.Content className="leading-relaxed text-gray-600">{item.a}</Accordion.Content>
                    </Accordion.Item>
                  ))}
                </Accordion.Root>
              </section>
            ))}
          </div>
        )}

        <div className="mt-10 rounded-2xl bg-gradient-to-br from-green-600 to-green-700 p-6 text-center text-white shadow-lg">
          <Sparkles className="mx-auto mb-2 h-7 w-7" />
          <p className="text-lg font-semibold">Need more clarification?</p>
          <p className="mt-1 text-sm text-green-100">Ask our CourseAi.</p>
          <button
            type="button"
            onClick={() => navigate("/courseai")}
            className="mt-4 inline-flex items-center rounded-full bg-white px-5 py-2 text-sm font-semibold text-green-800 hover:bg-green-50"
          >
            <Sparkles className="mr-2 h-4 w-4" />
            Ask CourseAi
          </button>
        </div>
      </div>
    </MainLayout>
  );
}

export default HelpPage;
