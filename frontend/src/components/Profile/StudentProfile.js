import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Loader2, User } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import { createProfile } from "../../services/profileService";
import { avatarDataUrl } from "../../utils/avatarUtils";
import { getCached, invalidateCached, setCached } from "../../utils/queryCache";
import AvatarPicker from "./AvatarPicker";
import { EducationFields, GpaField, GraduationField, LABEL, ListField, TopicPicker, problemWith } from "./ProfileFields";

const DRAFT = "draft:profile"; // so reloading the page doesn't start over
const EMPTY = {
  firstName: "", lastName: "", bio: "", avatar: null,
  school: "", major: "", graduationDate: null, gpa: "",
  selectedTopics: [], awards: [], clubs: [], certifications: [],
};
const optional = <span className="font-normal text-gray-500">(optional)</span>;

const STEPS = [
  {
    title: "Nice to meet you",
    intro: "This is how classmates will recognize you.",
    fields: ["firstName", "lastName"],
  },
  {
    title: "What are you studying?",
    intro: "It helps people from your school find you.",
    fields: ["school", "major", "gpa"],
  },
  {
    title: "What are you into?",
    intro: "Shown on your profile, so people know what to talk to you about.",
    isEmpty: (f) => !f.selectedTopics.length,
  },
  {
    title: "Anything you're proud of?",
    intro: "All optional, and you can add more later on your profile.",
  },
];

/** Profile setup, right after signing up: one short step at a time. */
function StudentProfile() {
  const navigate = useNavigate();
  const [start] = useState(() => getCached(DRAFT));
  const [form, setForm] = useState(start?.form || EMPTY);
  const [step, setStep] = useState(start?.step || 0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const heading = useRef(null);

  const { title, intro, fields = [], isEmpty } = STEPS[step];
  const isLast = step === STEPS.length - 1;

  const done = useRef(false);
  useEffect(() => {
    if (!done.current) setCached(DRAFT, { form, step });
  }, [form, step]);

  const set = (field) => (value) => {
    setError("");
    setForm((prev) => ({ ...prev, [field]: value }));
  };
  const typed = (field) => (e) => set(field)(e.target.value);

  const goTo = (next) => {
    setError("");
    setStep(next);
    window.scrollTo(0, 0);
    heading.current.focus({ preventScroll: true }); // read out by screen readers
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = fields.map((field) => problemWith(field, form[field])).find(Boolean);
    if (found) {
      setError(found);
      return;
    }
    if (!isLast) {
      goTo(step + 1);
      return;
    }

    setSaving(true);
    setError("");
    const { avatar, ...profile } = form;
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const { error: failed } = await createProfile({
      ...profile,
      firstName,
      lastName,
      bio: form.bio.trim(),
      school: form.school.trim(),
      major: form.major.trim(),
      gpa: form.gpa.trim(),
      avatarStyle: avatar?.style,
      avatarSeed: avatar?.seed,
    });
    if (failed) {
      setError(failed);
      setSaving(false);
      return;
    }
    // PrivateRoute reads this: without it you'd be sent back here.
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    localStorage.setItem("user", JSON.stringify({ ...user, first_name: firstName, last_name: lastName, profile_completed: true }));
    done.current = true;
    invalidateCached(DRAFT, "profile:");
    navigate("/home", { replace: true });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[color:var(--desk)] text-gray-800">
      <header className="mx-auto flex w-full max-w-xl items-center justify-between px-5 pt-5 sm:pt-8">
        <span className="flex items-center gap-2 text-green-800">
          <BookOpen className="h-6 w-6" aria-hidden="true" />
          <span className="font-display text-2xl font-semibold tracking-tight [font-variation-settings:'opsz'_72]">CourseHub</span>
        </span>
        <span className="text-sm text-gray-600">Step {step + 1} of {STEPS.length}</span>
      </header>

      <form onSubmit={handleSubmit} noValidate className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5">
        <div className="mt-5 flex gap-1.5" aria-hidden="true">
          {STEPS.map((s, i) => (
            <span key={s.title} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${i <= step ? "bg-green-700" : "bg-[color:var(--rule)]"}`} />
          ))}
        </div>

        <h1 ref={heading} tabIndex={-1} className="mt-10 font-display text-3xl font-semibold tracking-tight text-green-900 outline-none text-balance sm:mt-14 sm:text-4xl">
          {title}
        </h1>
        <p className="mt-2 text-gray-700">{intro}</p>

        <div key={step} className="mt-8 flex-1 space-y-7 pb-10 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-right-4 motion-safe:duration-300">
          {step === 0 && (
            <>
              <AvatarPicker
                value={form.avatar}
                url={form.avatar && avatarDataUrl(form.avatar)}
                fallback={<User className="h-10 w-10 text-gray-500" aria-hidden="true" />}
                onSelect={({ style, seed }) => set("avatar")({ style, seed })}
              />
              <div className="grid gap-7 sm:grid-cols-2 sm:gap-5">
                <div>
                  <label htmlFor="firstName" className={LABEL}>First name</label>
                  <div className="ink-field"><input id="firstName" autoComplete="given-name" maxLength={50} value={form.firstName} onChange={typed("firstName")} /></div>
                </div>
                <div>
                  <label htmlFor="lastName" className={LABEL}>Last name</label>
                  <div className="ink-field"><input id="lastName" autoComplete="family-name" maxLength={50} value={form.lastName} onChange={typed("lastName")} /></div>
                </div>
              </div>
              <div>
                <label htmlFor="bio" className={LABEL}>About you {optional}</label>
                <div className="ink-field">
                  <TextareaAutosize id="bio" minRows={2} maxLength={500} placeholder="A sentence or two" value={form.bio} onChange={typed("bio")} />
                </div>
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <EducationFields school={form.school} major={form.major} onSchool={set("school")} onMajor={set("major")} />
              <GraduationField value={form.graduationDate} onChange={set("graduationDate")} />
              <GpaField value={form.gpa} onChange={set("gpa")} />
            </>
          )}
          {step === 2 && <TopicPicker value={form.selectedTopics} onChange={set("selectedTopics")} />}
          {step === 3 && (
            <>
              <ListField id="awards" label="Awards" placeholder="Such as Dean's List" items={form.awards} onChange={set("awards")} />
              <ListField id="clubs" label="Clubs" placeholder="Such as Chess Club" items={form.clubs} onChange={set("clubs")} />
              <ListField id="certifications" label="Certifications" placeholder="Such as First Aid" items={form.certifications} onChange={set("certifications")} />
            </>
          )}
        </div>

        <div className="sticky bottom-0 -mx-5 border-t border-[color:var(--rule)] bg-[color:var(--desk)] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:pb-8">
          <p role="alert" className="pb-3 text-sm font-medium text-red-600 empty:hidden">{error}</p>
          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={saving}
              onClick={() => goTo(step - 1)}
              className={`h-12 pr-4 font-medium text-gray-600 hover:text-green-800 ${step ? "" : "invisible"}`}
            >
              Back
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-12 items-center rounded-xl bg-green-700 px-6 font-semibold text-snow transition-colors hover:bg-green-800 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2"
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {saving ? "Setting up your profile" : isLast ? "Finish" : isEmpty?.(form) ? "Skip for now" : "Continue"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export default StudentProfile;
