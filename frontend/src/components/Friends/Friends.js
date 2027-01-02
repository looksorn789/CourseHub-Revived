import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, MessageSquare, MoreHorizontal, Search, UserMinus, X } from "lucide-react";
import { toast } from "react-toastify";
import { searchUsers } from "../../services/profileService";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  getFriends,
  getPendingRequests,
  getSentRequests,
  sendFriendRequest,
  unfriendUser,
} from "../../services/friendsService";
import SearchService from "../../services/searchService";
import { openChatWith } from "../../services/chatService";
import { useChat } from "../../context/ChatContext";
import { avatarDataUrl } from "../../utils/avatarUtils";
import { orThrow, useCachedQuery } from "../../utils/queryCache";
import UnreadDot from "../chat/UnreadDot";
import { OUTLINE, SOLID } from "../Profile/FriendButton";
import BookLoader from "../ui/BookLoader";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/DropdownMenu";

const toPerson = (u) => ({
  id: u._id,
  name: `${u.profile?.first_name || ""} ${u.profile?.last_name || ""}`.trim() || u.username,
  username: u.username,
  avatar: avatarDataUrl(u.profile?.avatar_config, u.username),
  profile: u.profile,
});

/** One person; the buttons go in as children. `stack` puts them below the name on phones. */
function PersonRow({ person, unread = false, stack = false, children }) {
  const { major, school } = person.profile || {};
  return (
    <li className={`flex items-center gap-x-4 gap-y-3 border-b border-[color:var(--rule)] py-4 ${stack ? "flex-wrap sm:flex-nowrap" : ""}`}>
      <Link
        to={`/profile/${person.username}`}
        className={`group flex min-w-0 flex-1 items-center gap-4 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 ${stack ? "basis-full sm:basis-0" : ""}`}
      >
        <span className="relative shrink-0">
          <img src={person.avatar} alt="" className="h-12 w-12 rounded-full bg-green-100" />
          {unread && <UnreadDot className="right-0 top-0" />}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-gray-900 group-hover:text-green-800">{person.name}</span>
          <span className="block truncate text-sm text-gray-600">{[major, school].filter(Boolean).join(" · ") || `@${person.username}`}</span>
          {unread && <span className="sr-only">Unread messages</span>}
        </span>
      </Link>
      <div className={`flex shrink-0 items-center gap-2 ${stack ? "pl-16 sm:pl-0" : ""}`}>{children}</div>
    </li>
  );
}

function PeopleList({ title, count, children }) {
  return (
    <section className="mt-10">
      <h2 className="border-b border-[color:var(--rule)] pb-3 font-display text-xl font-semibold text-gray-900">
        {title}
        {count > 0 && <span className="ml-2 font-sans text-base font-normal text-gray-500">{count}</span>}
      </h2>
      <ul>{children}</ul>
    </section>
  );
}

/** Everyone you know and could know, on one page: requests first, then friends, then new people. */
export default function Friends() {
  const { conversations } = useChat();
  const friendsQuery = useCachedQuery("friends:list", () => orThrow(getFriends()));
  const receivedQuery = useCachedQuery("friends:received", () => orThrow(getPendingRequests()));
  const sentQuery = useCachedQuery("friends:sent", () => orThrow(getSentRequests()));
  const friends = friendsQuery.data || [];
  const received = receivedQuery.data || [];
  const sent = sentQuery.data || [];

  const [query, setQuery] = useState("");
  const [found, setFound] = useState(null); // { people } or { error }; null while searching
  const [suggested, setSuggested] = useState([]);
  const [busy, setBusy] = useState(null); // id of the person whose button is working
  const typed = query.trim();

  useEffect(() => {
    setFound(null);
    if (!typed) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const { data, error } = await searchUsers(typed);
      if (!cancelled) setFound(error ? { error } : { people: data.map(toPerson) });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [typed]);

  useEffect(() => {
    SearchService.suggestions()
      .then((data) => setSuggested((data.people || []).map(toPerson)))
      .catch(() => {}); // the rest of the page works without them
  }, []);

  // Friends whose one-to-one chat has something unread.
  const unreadFrom = new Set(
    (conversations || [])
      .filter((c) => c.type === "direct" && c.unread > 0)
      .flatMap((c) => c.members?.map((m) => m._id) || []),
  );

  const run = async (person, action, onDone) => {
    setBusy(person.id);
    const { success, data, error } = await action();
    setBusy(null);
    if (success) onDone(data);
    else toast.error(error);
  };
  const without = (id) => (list) => (list || []).filter((item) => item.id !== id);

  const add = (person) =>
    run(person, () => sendFriendRequest(person.id), (data) =>
      sentQuery.mutate((list) => [...(list || []), { id: data.request_id, receiver: person, created_at: new Date().toISOString() }]));
  const cancel = (request) =>
    run(request.receiver, () => cancelFriendRequest(request.id), () => sentQuery.mutate(without(request.id)));
  const accept = (request) =>
    run(request.sender, () => acceptFriendRequest(request.id), () => {
      friendsQuery.mutate((list) => [...(list || []), request.sender]);
      receivedQuery.mutate(without(request.id));
      toast.success(`You and ${request.sender.name} are now friends`);
    });
  const decline = (request) =>
    run(request.sender, () => declineFriendRequest(request.id), () => receivedQuery.mutate(without(request.id)));
  const remove = (person) =>
    run(person, () => unfriendUser(person.id), () => {
      friendsQuery.mutate(without(person.id));
      toast.success(`${person.name} was removed from your friends`);
    });

  const friendRow = (person) => (
    <PersonRow key={person.id} person={person} unread={unreadFrom.has(person.id)}>
      <button type="button" aria-label={`Message ${person.name}`} onClick={() => openChatWith(person.id)} className={`${OUTLINE} !px-3 sm:!px-4`}>
        <MessageSquare className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Message</span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          data-guide="friend-menu"
          aria-label={`More options for ${person.name}`}
          disabled={busy === person.id}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-gray-600 hover:bg-[color:var(--hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 disabled:opacity-60"
        >
          <MoreHorizontal className="h-5 w-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem data-guide="friend-remove" onSelect={() => remove(person)} className="cursor-pointer text-red-600">
            <UserMinus className="mr-2 h-4 w-4" />
            Remove friend
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </PersonRow>
  );

  const requestRow = (request) => (
    <PersonRow key={request.id} person={request.sender} stack>
      <button
        type="button"
        data-guide="request-accept"
        aria-label={`Accept ${request.sender.name}`}
        disabled={busy === request.sender.id}
        onClick={() => accept(request)}
        className={SOLID}
      >
        Accept
      </button>
      <button type="button" aria-label={`Decline ${request.sender.name}`} disabled={busy === request.sender.id} onClick={() => decline(request)} className={OUTLINE}>
        Decline
      </button>
    </PersonRow>
  );

  const sentRow = (request) => (
    <PersonRow key={request.id} person={request.receiver}>
      <button
        type="button"
        aria-label={`Cancel request to ${request.receiver.name}`}
        disabled={busy === request.receiver.id}
        onClick={() => cancel(request)}
        className={`${OUTLINE} !text-gray-600`}
      >
        Cancel
      </button>
    </PersonRow>
  );

  /** Anyone, with the button that fits how you know them. */
  const anyRow = (person) => {
    const request = received.find((r) => r.sender.id === person.id);
    const waiting = sent.find((r) => r.receiver.id === person.id);
    if (friends.some((f) => f.id === person.id)) return friendRow(person);
    if (request) return requestRow(request);
    if (waiting) return sentRow(waiting);
    return (
      <PersonRow key={person.id} person={person}>
        <button type="button" data-guide="friend-add" aria-label={`Add ${person.name}`} disabled={busy === person.id} onClick={() => add(person)} className={OUTLINE}>
          Add friend
        </button>
      </PersonRow>
    );
  };

  // Your own friends show while the rest is still being looked up.
  const text = typed.toLowerCase();
  const matching = friends.filter((f) => [f.name, f.username].some((t) => t?.toLowerCase().includes(text)));
  const others = (found?.people || []).filter((p) => !matching.some((f) => f.id === p.id));
  const known = new Set([...friends, ...received.map((r) => r.sender), ...sent.map((r) => r.receiver)].map((p) => p.id));
  const newPeople = suggested.filter((p) => !known.has(p.id));
  const failed = [friendsQuery, receivedQuery, sentQuery].some((q) => q.error && !q.data);

  return (
    <div className="px-4 pb-16 pt-8 sm:pt-10">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-green-900 sm:text-4xl">Friends</h1>

      <div className="ink-field mt-6 flex items-center gap-3">
        <Search className="h-5 w-5 shrink-0 text-gray-500" aria-hidden="true" />
        <input
          data-guide="friends-search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Find people by name"
          aria-label="Find people by name or username"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        />
        {query && (
          <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="shrink-0 rounded p-2 text-gray-500 hover:text-gray-800">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {typed ? (
        <div aria-live="polite">
          {matching.length > 0 && <PeopleList title="Your friends">{matching.map(friendRow)}</PeopleList>}
          {others.length > 0 && <PeopleList title={matching.length ? "More people" : "People"}>{others.map(anyRow)}</PeopleList>}
          {!found && (
            <p role="status" className="flex items-center gap-2 pt-8 text-sm text-gray-600">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Searching
            </p>
          )}
          {found?.error && <p role="alert" className="pt-8 text-sm text-red-600">{found.error}</p>}
          {found?.people && !matching.length && !others.length && (
            <p className="pt-8 text-gray-700">Nobody found for "{typed}". Check the spelling, or try their username.</p>
          )}
        </div>
      ) : (
        <>
          {failed && <p role="alert" className="mt-8 text-sm text-red-600">Some of this page couldn't be loaded. Check your connection and refresh.</p>}
          {received.length > 0 && <PeopleList title="Wants to be friends" count={received.length}>{received.map(requestRow)}</PeopleList>}
          {!friendsQuery.data && !failed && <BookLoader />}
          {friends.length > 0 && <PeopleList title="Your friends" count={friends.length}>{friends.map(friendRow)}</PeopleList>}
          {friendsQuery.data && !friends.length && (
            <p className="mt-8 text-gray-700">No friends here yet. Look up a classmate above, or say hello to someone new below.</p>
          )}
          {sent.length > 0 && <PeopleList title="Waiting for an answer" count={sent.length}>{sent.map(sentRow)}</PeopleList>}
          {newPeople.length > 0 && <PeopleList title="New on CourseHub">{newPeople.map(anyRow)}</PeopleList>}
        </>
      )}
    </div>
  );
}
