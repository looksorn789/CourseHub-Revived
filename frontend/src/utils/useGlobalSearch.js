import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Hash, Users } from "lucide-react";
import SearchService from "../services/searchService";
import { fetchCached, getCached } from "./queryCache";
import { avatarDataUrl } from "./avatarUtils";

const fullName = (p) =>
  `${p.profile?.first_name || ""} ${p.profile?.last_name || ""}`.trim() || p.username;

function itemsFor(data, isQuery) {
  if (!data) return [];
  const people = (data.people || []).map((p) => ({
    key: `u-${p._id}`,
    section: isQuery ? "People" : "New people",
    to: `/profile/${p.username}`,
    title: fullName(p),
    subtitle: [`@${p.username}`, p.profile?.major].filter(Boolean).join(" · "),
    image: avatarDataUrl(p.profile?.avatar_config, p.username),
    round: true,
  }));
  const channels = (data.channels || []).map((c) => ({
    key: `c-${c._id}`,
    section: "Channels",
    to: `/channel/${c.slug}`,
    title: c.name,
    subtitle: [c.category, `${c.member_count || 0} member${c.member_count === 1 ? "" : "s"}`]
      .filter(Boolean)
      .join(" · "),
    image: c.avatar_url,
    initial: c.name?.[0]?.toUpperCase(),
  }));
  const posts = (data.posts || []).map((p) => ({
    key: `p-${p._id}`,
    section: "Posts",
    to: p.forum?.slug ? `/channel/${p.forum.slug}?post=${p._id}` : null,
    title: p.title,
    subtitle: [p.forum?.name && `in ${p.forum.name}`, p.author && `by ${fullName(p.author)}`]
      .filter(Boolean)
      .join(" · "),
    icon: FileText,
  }));
  return [...people, ...channels, ...posts].filter((i) => i.to);
}

export const SECTION_ICONS = { People: Users, "New people": Users, Channels: Hash, Posts: FileText };

/**
 * Search data shared by the header's SearchBar and the phone SearchOverlay.
 * Empty query: newest people + channels, reloaded each time `open` turns true.
 * 2+ letters: people, channels and posts, as you type.
 */
export function useGlobalSearch(open) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState(() => getCached("search:suggestions") ?? null);
  const [suggestError, setSuggestError] = useState(false);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);

  const trimmed = query.trim();
  const isQuery = trimmed.length >= 2;

  // Reload suggestions every time the box opens (new people/channels show up,
  // and a failed load is retried); the previous result stays while loading.
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setSuggestError(false);
    fetchCached("search:suggestions", () => SearchService.suggestions())
      .then((data) => !cancelled && setSuggestions(data))
      .catch(() => !cancelled && setSuggestError(true));
    return () => {
      cancelled = true;
    };
  }, [open]);

  // Debounced search; only the newest request may update results.
  useEffect(() => {
    if (!isQuery) {
      setResults(null);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const id = ++requestId.current;
    const timer = setTimeout(async () => {
      try {
        const data = await SearchService.search(trimmed);
        if (id === requestId.current) setResults(data);
      } catch {
        if (id === requestId.current) setResults({ people: [], channels: [], posts: [] });
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [trimmed, isQuery]);

  const items = useMemo(
    () => itemsFor(isQuery ? results : suggestions, isQuery),
    [isQuery, results, suggestions],
  );
  const waiting = isQuery ? loading && !results : !suggestions && !suggestError;

  return { query, setQuery, trimmed, isQuery, items, loading, waiting, suggestError };
}
