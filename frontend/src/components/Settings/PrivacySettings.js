import { useState } from "react";
import { toast } from "react-toastify";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/Select";
import { updatePrivacy } from "../../services/profileService";
import Section, { ROW } from "./Section";

// Keys and values match backend/utils/privacy.py.
const SECTIONS = [
  { key: "bio", label: "Bio" },
  { key: "education", label: "Education", hint: "School, major and graduation date" },
  { key: "activities", label: "Interests and achievements", hint: "Interests, awards, clubs and certifications" },
  { key: "friend_count", label: "Number of friends" },
];
const AUDIENCES = [
  { value: "everyone", label: "Everyone" },
  { value: "friends", label: "Friends" },
  { value: "only_me", label: "Only me" },
];

/** Who can see what on your profile. Each change saves right away. */
export default function PrivacySettings({ initial }) {
  const [settings, setSettings] = useState(initial);
  const [saving, setSaving] = useState(null); // the setting being saved

  const change = async (key, value) => {
    const previous = settings[key];
    setSaving(key);
    setSettings((s) => ({ ...s, [key]: value }));
    const { error } = await updatePrivacy({ [key]: value });
    setSaving(null);
    if (error) {
      setSettings((s) => ({ ...s, [key]: previous }));
      toast.error(`Your privacy setting wasn't saved: ${error}`);
    } else {
      toast.success("Privacy setting saved");
    }
  };

  return (
    <Section
      id="privacy"
      data-guide="privacy-card"
      title="Privacy"
      intro="Choose who can see each part of your profile. Your name, username and avatar are always visible. Your email and GPA are never shown to anyone else."
    >
        {SECTIONS.map(({ key, label, hint }) => (
          <div key={key} data-guide={`privacy-${key}`} className={ROW}>
            <div className="min-w-0">
              <p id={`privacy-${key}`} className="text-sm font-medium text-gray-900">{label}</p>
              {hint && <p className="text-sm text-gray-600">{hint}</p>}
            </div>
            <Select value={settings[key]} onValueChange={(value) => change(key, value)} disabled={saving !== null}>
              <SelectTrigger aria-labelledby={`privacy-${key}`} className="h-10 w-32 shrink-0 rounded-xl border-[color:var(--rule-strong)] shadow-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AUDIENCES.map((a) => (
                  <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
        <div data-guide="privacy-search" className={ROW}>
          <div className="min-w-0">
            <p id="privacy-searchable" className="text-sm font-medium text-gray-900">Show me in search</p>
            <p className="text-sm text-gray-600">When this is off, only friends find you in search and suggestions.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.searchable}
            aria-labelledby="privacy-searchable"
            disabled={saving !== null}
            onClick={() => change("searchable", !settings.searchable)}
            className="shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2"
          >
            <span className={`flex h-6 w-11 items-center rounded-full px-0.5 transition-colors ${settings.searchable ? "bg-green-700" : "bg-gray-300"}`}>
              <span className={`h-5 w-5 rounded-full bg-snow shadow transition-transform ${settings.searchable ? "translate-x-5" : ""}`} />
            </span>
          </button>
        </div>
    </Section>
  );
}
