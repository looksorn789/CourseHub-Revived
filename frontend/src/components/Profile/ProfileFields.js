import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Plus, X } from "lucide-react";
import { topics } from "../../constants/topics";
import { GRAD_FROM_YEAR, GRAD_TO_YEAR, graduationStatus } from "../../utils/graduation";

// The fields of a profile that need more than an <input>.

const MAX_ITEMS = 10; // the server's limit for every list (models/user.py)
export const LABEL = "text-sm font-medium text-gray-700";
const MONTHS = Array.from({ length: 12 }, (_, m) => new Date(2000, m, 1).toLocaleString("en", { month: "long" }));
const YEARS = Array.from({ length: GRAD_TO_YEAR - GRAD_FROM_YEAR + 1 }, (_, i) => GRAD_TO_YEAR - i);

// The server's rules (models/user.py), checked before sending.
const isName = (name) => /^(?=.*\p{L})[\p{L}\p{M} \-'’.]{1,50}$/u.test(name.trim()); // any language
const PROBLEMS = {
  firstName: (v) => !isName(v) && "Enter your first name, using up to 50 letters.",
  lastName: (v) => !isName(v) && "Enter your last name, using up to 50 letters.",
  school: (v) => v.trim().length < 2 && "Enter your school.",
  major: (v) => v.trim().length < 2 && "Enter your major. Undecided is fine too.",
  gpa: (v) => v.trim() && !(Number(v) >= 0 && Number(v) <= 4) && "A GPA is a number from 0 to 4.",
};
/** What's wrong with a field, or "". */
export const problemWith = (field, value) => PROBLEMS[field]?.(value) || "";

/** Adds what's typed on Enter, on + or when you leave the field. */
function AddInput({ onAdd, ...props }) {
  const [text, setText] = useState("");
  const add = () => {
    if (text.trim()) onAdd(text.trim());
    setText("");
  };
  return (
    <div className="ink-field flex items-center">
      <input
        autoComplete="off"
        enterKeyHint="done"
        maxLength={100}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={add}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault(); // don't send the form
          add();
        }}
        {...props}
      />
      {text.trim() && (
        // Keeps the cursor in the field, ready for the next one.
        <button type="button" aria-label={`Add ${text.trim()}`} onMouseDown={(e) => e.preventDefault()} onClick={add} className="shrink-0 rounded p-2 text-green-800">
          <Plus className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}

const has = (list, item) => list.some((i) => i.toLowerCase() === item.toLowerCase());

/** A list you type into, one thing at a time. */
export function ListField({ id, label, placeholder, items, onChange }) {
  const full = items.length >= MAX_ITEMS;
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{label}</label>
      {items.length > 0 && (
        <ul className="mt-1">
          {items.map((item) => (
            <li key={item} className="flex items-center justify-between gap-3 border-b border-[color:var(--rule)] text-gray-800">
              <span className="min-w-0 py-2 [overflow-wrap:anywhere]">{item}</span>
              <button type="button" aria-label={`Remove ${item}`} onClick={() => onChange(items.filter((i) => i !== item))} className="shrink-0 rounded p-2 text-gray-500 hover:text-red-600">
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {full ? (
        <p className="mt-2 text-xs text-gray-600">That's all {MAX_ITEMS}. Remove one to add another.</p>
      ) : (
        <AddInput id={id} placeholder={placeholder} onAdd={(item) => !has(items, item) && onChange([...items, item])} />
      )}
    </div>
  );
}

/** Pick topics you like, or type your own. */
export function TopicPicker({ value, onChange }) {
  const full = value.length >= MAX_ITEMS;
  const [all, setAll] = useState(() => [...topics, ...value.filter((t) => !topics.includes(t))]);

  const addOwn = (typed) => {
    const topic = all.find((t) => t.toLowerCase() === typed.toLowerCase()) || typed;
    if (!all.includes(topic)) setAll([...all, topic]);
    if (!value.includes(topic)) onChange([...value, topic]);
  };

  return (
    <div>
      <div role="group" aria-label="Topics" className="flex flex-wrap gap-2">
        {all.map((topic) => {
          const picked = value.includes(topic);
          return (
            <button
              key={topic}
              type="button"
              aria-pressed={picked}
              disabled={full && !picked}
              onClick={() => onChange(picked ? value.filter((t) => t !== topic) : [...value, topic])}
              className={`inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-xl border px-3.5 py-2 text-left text-sm font-medium transition-colors [overflow-wrap:anywhere] disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 ${
                picked
                  ? "border-green-700 bg-green-700 text-snow"
                  : "border-[color:var(--rule-strong)] text-gray-700 enabled:hover:border-green-700 enabled:hover:text-green-800"
              }`}
            >
              {picked && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
              {topic}
            </button>
          );
        })}
      </div>
      {!full && (
        <div className="mt-3">
          <AddInput id="own-topic" aria-label="Another interest" placeholder="Something else? Type it here" onAdd={addOwn} />
        </div>
      )}
      <p aria-live="polite" className="mt-3 text-sm text-gray-600">
        {value.length ? `${value.length} of ${MAX_ITEMS} picked` : `Pick up to ${MAX_ITEMS}`}
      </p>
    </div>
  );
}

/** Never shown to anyone else (utils/privacy.py). */
export function GpaField({ value, onChange }) {
  return (
    <div>
      <label htmlFor="gpa" className={LABEL}>GPA <span className="font-normal text-gray-500">(optional, only you see it)</span></label>
      <div className="ink-field"><input id="gpa" inputMode="decimal" autoComplete="off" maxLength={4} placeholder="0 to 4" value={value} onChange={(e) => onChange(e.target.value)} /></div>
    </div>
  );
}

/** Month and year of graduation, as an ISO date or null while one is missing. */
export function GraduationField({ value, onChange }) {
  const date = value ? new Date(value) : null;
  const [month, setMonth] = useState(date ? String(date.getMonth()) : "");
  const [year, setYear] = useState(date ? String(date.getFullYear()) : "");

  const change = (nextMonth, nextYear) => {
    setMonth(nextMonth);
    setYear(nextYear);
    // Mid-month, so no time zone moves it into another month.
    onChange(nextMonth && nextYear ? new Date(Number(nextYear), Number(nextMonth), 15, 12).toISOString() : null);
  };

  return (
    <fieldset>
      <legend className={`${LABEL} !leading-6`}>
        Graduation <span className="font-normal text-gray-500">(past or expected, optional)</span>
      </legend>
      <div className="grid grid-cols-2 gap-5">
        <div className="ink-field">
          <select aria-label="Graduation month" value={month} onChange={(e) => change(e.target.value, year)}>
            <option value="">Month</option>
            {MONTHS.map((name, m) => <option key={name} value={m}>{name}</option>)}
          </select>
        </div>
        <div className="ink-field">
          <select aria-label="Graduation year" value={year} onChange={(e) => change(month, e.target.value)}>
            <option value="">Year</option>
            {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>
      <p aria-live="polite" className="mt-2 text-sm text-gray-600 empty:hidden">{graduationStatus(value)}</p>
    </fieldset>
  );
}

/** A text field that suggests. You may keep what you typed; options are { key, name }. */
function SuggestField({ id, label, value, onChange, onPick, options, loading, placeholder }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const list = useRef(null);
  const shown = open && options.length > 0 && !options.some((o) => o.name === value);

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const pick = (option) => {
    onPick(option);
    setOpen(false);
    setActive(-1);
  };

  return (
    <div className="relative">
      <label htmlFor={id} className={LABEL}>{label}</label>
      <div className="ink-field flex items-center">
        <input
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={shown}
          aria-controls={`${id}-options`}
          aria-activedescendant={shown && active >= 0 ? `${id}-option-${active}` : undefined}
          autoComplete="off"
          maxLength={100}
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (!shown) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.min(Math.max(i + (e.key === "ArrowDown" ? 1 : -1), 0), options.length - 1));
            } else if (e.key === "Enter" && active >= 0) {
              e.preventDefault();
              pick(options[active]);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-gray-500" aria-hidden="true" />}
      </div>
      {shown && (
        <ul
          ref={list}
          id={`${id}-options`}
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 z-20 mt-1 max-h-60 overflow-auto rounded-xl border border-[color:var(--rule)] bg-[var(--sheet)] py-1 shadow-lg"
        >
          {options.map((option, index) => (
            <li
              key={option.key}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(e) => e.preventDefault()} // keep the cursor in the field
              onClick={() => pick(option)}
              className={`cursor-pointer px-4 py-2.5 text-sm text-gray-800 hover:bg-[color:var(--hover)] ${index === active ? "bg-[color:var(--hover)]" : ""}`}
            >
              {option.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const SCORECARD = "https://api.data.gov/ed/collegescorecard/v1/schools";
const askScorecard = async (query, signal) => {
  const params = new URLSearchParams({ api_key: process.env.REACT_APP_COLLEGE_SCORECARD_API_KEY, ...query });
  const response = await fetch(`${SCORECARD}?${params}`, { signal });
  if (!response.ok) throw new Error(`College Scorecard: ${response.status}`);
  return (await response.json()).results || [];
};
const PROGRAMS = "latest.programs.cip_4_digit";

/** School and major, with suggestions from the US College Scorecard. Any other school can be typed. */
export function EducationFields({ school, major, onSchool, onMajor }) {
  const [schools, setSchools] = useState([]);
  const [majors, setMajors] = useState([]);
  const [loading, setLoading] = useState(null); // "school" | "major"
  const [picked, setPicked] = useState(school ? { name: school } : null); // a school whose majors to suggest

  // Without suggestions (offline, or the service is down) you just type.
  const look = (what, query, use) => {
    const request = new AbortController();
    setLoading(what);
    askScorecard(query, request.signal)
      .then(use)
      .catch(() => {})
      .finally(() => !request.signal.aborted && setLoading(null));
    return request;
  };

  const search = school.trim();
  useEffect(() => {
    setSchools([]);
    if (search.length < 2 || picked?.name === school) return undefined;
    let request;
    const timer = setTimeout(() => {
      request = look("school", { "school.name": search, fields: "id,school.name", per_page: "20" }, (found) =>
        setSchools(found.map((s) => ({ key: s.id, name: s["school.name"] }))));
    }, 300);
    return () => {
      clearTimeout(timer);
      request?.abort();
      setLoading(null);
    };
  }, [school, search, picked]);

  useEffect(() => {
    setMajors([]);
    if (!picked) return undefined;
    const which = picked.key ? { id: picked.key } : { "school.name": picked.name };
    const request = look("major", { ...which, fields: `id,school.name,${PROGRAMS}.title` }, (found) => {
      const match = picked.key ? found[0] : found.find((s) => s["school.name"] === picked.name);
      const titles = (match?.[PROGRAMS] || []).map((p) => (p.title || "").trim().replace(/\.$/, "")).filter(Boolean);
      setMajors([...new Set(titles)].sort((a, b) => a.localeCompare(b)));
    });
    return () => request.abort();
  }, [picked]);

  const typedMajor = major.trim().toLowerCase();
  return (
    <>
      <SuggestField
        id="school"
        label="School"
        placeholder="Start typing its name"
        value={school}
        loading={loading === "school"}
        options={schools}
        onChange={(name) => {
          setPicked(null);
          onSchool(name);
        }}
        onPick={(option) => {
          setPicked(option);
          onSchool(option.name);
        }}
      />
      <SuggestField
        id="major"
        label="Major"
        placeholder="What do you study?"
        value={major}
        loading={loading === "major"}
        options={majors.filter((m) => m.toLowerCase().includes(typedMajor)).map((name) => ({ key: name, name }))}
        onChange={onMajor}
        onPick={(option) => onMajor(option.name)}
      />
    </>
  );
}
