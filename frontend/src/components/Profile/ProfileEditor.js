import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import { toast } from "react-toastify";
import { editUserProfile } from "../../services/profileService";
import { avatarDataUrl } from "../../utils/avatarUtils";
import { getCached, invalidateCached, setCached } from "../../utils/queryCache";
import AvatarPicker from "./AvatarPicker";
import { EducationFields, GpaField, GraduationField, LABEL, ListField, TopicPicker, problemWith } from "./ProfileFields";

const DRAFT = "draft:edit-profile"; // what you changed, so leaving the page doesn't lose it
const LISTS = ["interests", "clubs", "awards", "certifications"];

// Form field -> where it's stored. The server checks the names on the left.
const STORED_AS = {
  firstName: "first_name", lastName: "last_name", bio: "bio", avatar_config: "avatar_config",
  school: "school", major: "major", graduationDate: "graduation_date", gpa: "gpa",
  selectedTopics: "interests", clubs: "clubs", awards: "awards", certifications: "certifications",
};

const toForm = (profile) =>
  Object.fromEntries(
    Object.entries(STORED_AS).map(([field, stored]) => {
      const value = profile[stored];
      if (LISTS.includes(stored)) return [field, Array.isArray(value) ? value.filter(Boolean) : []];
      if (field === "avatar_config" || field === "graduationDate") return [field, value || null];
      return [field, String(value ?? "")];
    }),
  );

/** Only what differs from what's saved: an untouched field can't block saving. */
const changesIn = (form, saved) =>
  Object.fromEntries(
    Object.entries(form)
      .map(([field, value]) => [field, typeof value === "string" && value !== saved[field] ? value.trim() : value])
      .filter(([field, value]) => JSON.stringify(value) !== JSON.stringify(saved[field])),
  );

/**
 * Your profile, turned into a form where it stands.
 *
 * @param profile    everything saved, including what others can't see
 * @param focusOn    id of the field to start in
 * @param onSaved    gets the changed fields, as stored
 */
export default function ProfileEditor({ username, profile, focusOn, onSaved, onClose }) {
  const [saved] = useState(() => toForm(profile));
  const [form, setForm] = useState(() => ({ ...saved, ...getCached(DRAFT) }));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false); // asking whether to drop the changes
  const title = useRef(null);

  const changes = changesIn(form, saved);
  const changed = Object.keys(changes).length > 0;

  const closed = useRef(false);
  useEffect(() => {
    if (!closed.current) setCached(DRAFT, changesIn(form, saved));
  }, [form, saved]);

  useEffect(() => {
    const field = focusOn && document.getElementById(focusOn);
    if (field) {
      field.scrollIntoView({ block: "center" });
      field.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, 0);
      title.current.focus({ preventScroll: true });
    }
  }, [focusOn]);

  const set = (field) => (value) => {
    setError("");
    setLeaving(false);
    setForm((prev) => ({ ...prev, [field]: value }));
  };
  const typed = (field) => (e) => set(field)(e.target.value);

  const finish = (result) => {
    closed.current = true;
    invalidateCached(DRAFT);
    if (result) onSaved(result);
    onClose();
  };

  const save = async (e) => {
    e.preventDefault();
    if (!changed) {
      finish();
      return;
    }
    for (const field of Object.keys(changes)) {
      const problem = problemWith(field, changes[field]);
      if (problem) {
        setError(problem);
        document.getElementById(field)?.focus();
        return;
      }
    }
    setSaving(true);
    setError("");
    const { error: failed } = await editUserProfile(changes);
    setSaving(false);
    if (failed) {
      setError(failed);
      return;
    }
    toast.success("Profile saved");
    finish(Object.fromEntries(Object.entries(changes).map(([field, value]) => [STORED_AS[field], value])));
  };

  return (
    <form onSubmit={save} noValidate aria-label="Edit profile" className="px-4 pb-16">
      {/* Always in reach, also with a phone's keyboard open. */}
      <div className="sticky top-[4.5rem] z-20 -mx-4 border-b border-[color:var(--rule)] bg-[color:var(--desk)] px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <h2 ref={title} tabIndex={-1} className="font-display text-lg font-semibold text-gray-900 outline-none">
            {leaving ? "Discard your changes?" : "Edit profile"}
          </h2>
          <div className="flex shrink-0 items-center gap-1">
            {leaving ? (
              <>
                <button type="button" onClick={() => setLeaving(false)} className="h-10 rounded-xl px-3 text-sm font-medium text-gray-600 hover:text-green-800">Keep editing</button>
                <button type="button" onClick={() => finish()} className="h-10 rounded-xl border border-red-300 px-4 text-sm font-semibold text-red-600 hover:bg-red-50">Discard</button>
              </>
            ) : (
              <>
                <button type="button" disabled={saving} onClick={() => (changed ? setLeaving(true) : finish())} className="h-10 rounded-xl px-3 text-sm font-medium text-gray-600 hover:text-green-800">Cancel</button>
                <button
                  type="submit"
                  data-guide="profile-save"
                  disabled={saving}
                  className="inline-flex h-10 items-center rounded-xl bg-green-700 px-5 text-sm font-semibold text-snow transition-colors hover:bg-green-800 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2"
                >
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Save
                </button>
              </>
            )}
          </div>
        </div>
        <p role="alert" className="pt-2 text-sm font-medium text-red-600 empty:hidden">{error}</p>
      </div>

      <fieldset disabled={saving} className="min-w-0 space-y-8 pt-6">
        <div className="flex items-start gap-5 sm:gap-7">
          <AvatarPicker
            badge
            value={form.avatar_config}
            url={avatarDataUrl(form.avatar_config, username)}
            onSelect={({ style, seed }) => set("avatar_config")({ style, seed })}
          />
          <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-2 sm:gap-5 sm:pt-4">
            <div>
              <label htmlFor="firstName" className={LABEL}>First name</label>
              <div className="ink-field"><input id="firstName" autoComplete="given-name" maxLength={50} value={form.firstName} onChange={typed("firstName")} className="font-display !text-2xl font-semibold !text-green-900" /></div>
            </div>
            <div>
              <label htmlFor="lastName" className={LABEL}>Last name</label>
              <div className="ink-field"><input id="lastName" autoComplete="family-name" maxLength={50} value={form.lastName} onChange={typed("lastName")} className="font-display !text-2xl font-semibold !text-green-900" /></div>
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="bio" className={LABEL}>About you</label>
          <div className="ink-field">
            <TextareaAutosize id="bio" data-guide="profile-bio" minRows={2} maxLength={500} placeholder="A sentence or two" value={form.bio} onChange={typed("bio")} />
          </div>
        </div>

        <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2">
          <EducationFields school={form.school} major={form.major} onSchool={set("school")} onMajor={set("major")} />
          <GraduationField value={form.graduationDate} onChange={set("graduationDate")} />
          <GpaField value={form.gpa} onChange={set("gpa")} />
        </div>

        <section aria-labelledby="interests-title">
          <h3 id="interests-title" className={`mb-3 ${LABEL}`}>Interests</h3>
          <TopicPicker value={form.selectedTopics} onChange={set("selectedTopics")} />
        </section>

        <ListField id="clubs" label="Clubs" placeholder="Such as Chess Club" items={form.clubs} onChange={set("clubs")} />
        <ListField id="awards" label="Awards" placeholder="Such as Dean's List" items={form.awards} onChange={set("awards")} />
        <ListField id="certifications" label="Certifications" placeholder="Such as First Aid" items={form.certifications} onChange={set("certifications")} />

        <p className="text-sm text-gray-600">
          Choose who sees each part under <Link to="/settings" className="font-semibold text-green-800 underline underline-offset-2">Privacy in Settings</Link>. What you typed here is kept while you look.
        </p>
      </fieldset>
    </form>
  );
}
