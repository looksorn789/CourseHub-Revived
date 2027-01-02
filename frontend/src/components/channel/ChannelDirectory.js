import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Search } from "lucide-react";
import { toast } from "react-toastify";
import { forumService } from "../../services/forumService";
import { getCached, orThrow, setCached } from "../../utils/queryCache";
import BookLoader from "../ui/BookLoader";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/Select";
import { ChannelIcon } from "./ChannelArt";
import MembershipButton from "./MembershipButton";
import { CHANNEL_CATEGORIES } from "./constants";

const ALL = "all";
const CACHE = "forums:directory"; // the first page, without filters

function ChannelRow({ channel, onMembership }) {
  const count = channel.member_count || 0;
  return (
    <li className="flex items-center gap-3 border-b border-[color:var(--rule)] pr-4 last:border-b-0 sm:pr-6">
      <Link
        to={`/channel/${channel.slug}`}
        data-guide="channel-card"
        className="group flex min-w-0 flex-1 items-center gap-4 rounded-xl py-5 pl-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 sm:pl-6"
      >
        <ChannelIcon channel={channel} className="h-12 w-12 rounded-xl text-lg sm:h-14 sm:w-14 sm:text-xl" />
        <span className="min-w-0">
          <span className="block font-display text-lg font-semibold leading-snug text-gray-900 group-hover:text-green-800">{channel.name}</span>
          {channel.description && <span className="mt-0.5 line-clamp-2 text-sm text-gray-700 sm:line-clamp-1">{channel.description}</span>}
          <span className="mt-1 block text-xs text-gray-500">
            {channel.category && `${channel.category} · `}
            {count.toLocaleString()} {count === 1 ? "member" : "members"}
            {channel.is_owner && (
              <span data-guide="channel-own" className="font-semibold text-green-800"> · You own this</span>
            )}
          </span>
        </span>
      </Link>
      {!channel.is_owner && <MembershipButton channel={channel} isMember={channel.is_member} onChange={(joined) => onMembership(channel, joined)} />}
    </li>
  );
}

/** Every channel you may see, with the most members first. Search and categories are looked up on the server. */
export default function ChannelDirectory() {
  const [text, setText] = useState("");
  const [search, setSearch] = useState(""); // `text`, once typing pauses
  const [category, setCategory] = useState(ALL);
  const [list, setList] = useState(() => getCached(CACHE) ?? null); // { channels, page, hasMore }
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const latest = useRef(0); // only the last request may change the list
  const filtered = Boolean(search) || category !== ALL;

  const load = async (page) => {
    const request = ++latest.current;
    setBusy(true);
    setFailed(false);
    try {
      const data = await orThrow(
        forumService.getForums({ page, search: search || undefined, category: category === ALL ? undefined : category }),
      );
      if (request !== latest.current) return;
      const next = (before) => ({
        channels: [...before, ...data.forums.filter((f) => !before.some((b) => b._id === f._id))],
        page,
        hasMore: page < data.total_pages,
      });
      setList((prev) => next(page === 1 ? [] : prev.channels));
      if (page === 1 && !filtered) setCached(CACHE, next([]));
    } catch (err) {
      if (request !== latest.current) return;
      if (page === 1) setFailed(true);
      else toast.error("Couldn't load more channels.");
    }
    setBusy(false);
  };

  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    load(1);
    return () => {
      latest.current += 1;
    };
  }, [search, category]); // eslint-disable-line react-hooks/exhaustive-deps

  const setMembership = (channel, joined) =>
    setList((prev) => ({
      ...prev,
      channels: prev.channels.map((c) =>
        c._id === channel._id ? { ...c, is_member: joined, member_count: Math.max(0, (c.member_count || 0) + (joined ? 1 : -1)) } : c,
      ),
    }));

  return (
    <div className="px-4 pb-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-6">
        <div className="ink-field flex flex-1 items-center gap-3">
          <Search className="h-5 w-5 shrink-0 text-green-700" strokeWidth={1.75} aria-hidden="true" />
          <input
            type="search"
            aria-label="Find a channel"
            placeholder="Find a channel"
            autoComplete="off"
            maxLength={50}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger aria-label="Category" className="h-11 w-full gap-2 border-[color:var(--rule-strong)] bg-transparent shadow-none sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All categories</SelectItem>
            {CHANNEL_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {failed ? (
        <p role="alert" className="py-12 text-center text-sm text-gray-700">
          Couldn't load the channels.{" "}
          <button type="button" onClick={() => load(1)} className="font-semibold text-green-800 underline underline-offset-2">Try again</button>
        </p>
      ) : !list ? (
        <BookLoader />
      ) : list.channels.length ? (
        <ul aria-busy={busy} className={`sheet transition-opacity ${busy ? "opacity-60" : ""}`}>
          {list.channels.map((channel) => (
            <ChannelRow key={channel._id} channel={channel} onMembership={setMembership} />
          ))}
        </ul>
      ) : (
        !busy && (
          <div className="py-12 text-center">
            <p className="font-display text-lg font-semibold text-gray-900">{filtered ? "No channels match" : "No channels yet"}</p>
            <p className="mt-1 text-sm text-gray-600">
              {filtered ? "Try another word or category, or start one yourself." : "Be the first: press + to start one."}
            </p>
          </div>
        )
      )}

      {!failed && list?.hasMore && (
        <div className="mt-5 text-center">
          <button
            type="button"
            disabled={busy}
            onClick={() => load(list.page + 1)}
            className="inline-flex h-10 items-center rounded-xl border border-[color:var(--rule-strong)] px-5 text-sm font-medium text-green-800 hover:bg-[color:var(--hover)] disabled:opacity-60"
          >
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Show more channels
          </button>
        </div>
      )}
    </div>
  );
}
