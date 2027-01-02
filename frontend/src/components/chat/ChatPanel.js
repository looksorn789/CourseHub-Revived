import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Check, FileText, Loader2, Maximize2, Paperclip, Search, Send, SquarePen, X } from "lucide-react";
import ChatService, { getChatSocket } from "../../services/chatService";
import SearchService from "../../services/searchService";
import { getFriends } from "../../services/friendsService";
import { avatarDataUrl } from "../../utils/avatarUtils";
import { useChat } from "../../context/ChatContext";
import { getCached, invalidateCached, setCached } from "../../utils/queryCache";
import { ACCEPT, MAX_ATTACHMENTS, prepareAttachment, releaseAttachment } from "../../utils/chatAttachments";
import { AttachmentTray } from "./Attachments";
import MessageList from "./MessageList";
import { Avatar, ConversationAvatar, myId, nameOf, others, previewOf, titleOf, when } from "./chatHelpers";

const BUTTON =
  "inline-flex items-center justify-center rounded-xl bg-green-700 font-semibold text-snow transition-colors hover:bg-green-800 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2";
const ICON =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-gray-700 transition-colors hover:bg-[color:var(--hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600";

/* ---------------- New message ---------------- */

function PersonRow({ person, picked, onToggle }) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={() => onToggle(person)}
      className="flex w-full items-center gap-3 border-b border-[color:var(--rule)] px-4 py-3 text-left hover:bg-[color:var(--hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-600"
    >
      <Avatar src={avatarDataUrl(person.profile?.avatar_config, person.username)} size="h-12 w-12" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-medium text-gray-900">{nameOf(person)}</span>
        <span className="mt-0.5 block truncate text-sm text-gray-600">
          {[`@${person.username}`, person.profile?.major].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
          picked ? "border-green-700 bg-green-700 text-snow" : "border-[color:var(--rule-strong)]"
        }`}
      >
        {picked && <Check className="h-4 w-4" />}
      </span>
    </button>
  );
}

/** Pick people to chat with: all your friends first, then everyone else. */
export function NewChat({ onBack, onStarted }) {
  const [query, setQuery] = useState("");
  const [friends, setFriends] = useState(null); // null until loaded
  const [people, setPeople] = useState(null);
  const [picked, setPicked] = useState([]);
  const [groupName, setGroupName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getFriends().then(({ data }) => {
      if (cancelled) return;
      const list = (data || []).map((f) => ({ _id: f.id, username: f.username, profile: f.profile }));
      setFriends(list.sort((a, b) => nameOf(a).localeCompare(nameOf(b))));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const q = query.trim();
    let cancelled = false;
    // One letter is too short to search everyone; friends still filter.
    if (q.length === 1) {
      setPeople([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const data = q ? await SearchService.search(q, 10) : await SearchService.suggestions();
        if (!cancelled) setPeople(data.people || []);
      } catch {
        if (!cancelled) setPeople([]);
      }
    }, q ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const me = myId();
  const q = query.trim().toLowerCase();
  const matching = (friends || []).filter(
    (f) => !q || [nameOf(f), f.username, f.profile?.major].some((t) => t?.toLowerCase().includes(q)),
  );
  const rest = (people || []).filter((p) => p._id !== me && !friends?.some((f) => f._id === p._id));
  const loading = friends === null || people === null;
  const sections = [
    { title: "Friends", list: matching },
    { title: q ? "More people" : "New on CourseHub", list: rest },
  ].filter((x) => x.list.length);
  const toggle = (p) =>
    setPicked((prev) => (prev.some((x) => x._id === p._id) ? prev.filter((x) => x._id !== p._id) : [...prev, p]));

  const start = async () => {
    setBusy(true);
    setError("");
    const { data, error: err } = await ChatService.startConversation(picked.map((p) => p._id), groupName);
    setBusy(false);
    if (err) setError(err);
    else onStarted(data);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 px-3 pb-2 pt-[calc(env(safe-area-inset-top)+1rem)] sm:pt-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className={ICON}
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h3 className="font-display text-2xl font-semibold tracking-tight text-green-900 sm:text-xl">New message</h3>
      </div>
      <div className="space-y-3 px-4 pb-3">
        <div className="ink-field flex items-center gap-2">
          <Search className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />
          <input
            autoFocus
            data-guide="chat-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people by name or major"
            aria-label="Search people"
          />
        </div>
        {picked.length > 0 && (
          <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto">
            {picked.map((p) => (
              <button
                key={p._id}
                type="button"
                onClick={() => toggle(p)}
                aria-label={`Remove ${nameOf(p)}`}
                className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-green-700 px-3 py-1.5 text-sm font-medium text-green-800"
              >
                <span className="truncate">{nameOf(p)}</span> <X className="h-4 w-4 shrink-0" />
              </button>
            ))}
          </div>
        )}
        {picked.length > 1 && (
          <div className="ink-field">
            <input
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              maxLength={60}
              placeholder="Group name (optional)"
              aria-label="Group name"
            />
          </div>
        )}
      </div>
      <div data-people-list className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2">
        {sections.map(({ title, list }) => (
          <section key={title} aria-label={title}>
            <h4 className="border-b border-[color:var(--rule)] px-4 pb-2 pt-4 font-display font-semibold text-gray-900">{title}</h4>
            {list.map((p) => (
              <PersonRow key={p._id} person={p} picked={picked.some((x) => x._id === p._id)} onToggle={toggle} />
            ))}
          </section>
        ))}
        {!sections.length &&
          (loading ? (
            <Loader2 className="mx-auto mt-10 h-5 w-5 animate-spin text-gray-400" />
          ) : (
            <p className="px-4 py-10 text-sm text-gray-600">
              {q.length === 1 ? "Keep typing to search everyone." : "No people found."}
            </p>
          ))}
      </div>
      {error && <p role="alert" className="px-4 pb-2 text-sm text-red-600">{error}</p>}
      <div className="border-t border-[color:var(--rule)] px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3">
        <button
          type="button"
          disabled={!picked.length || busy}
          onClick={start}
          className={`${BUTTON} h-12 w-full`}
        >
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {picked.length > 1 ? `Start group chat (${picked.length + 1})` : "Start chat"}
        </button>
      </div>
    </div>
  );
}

/* ---------------- Thread ---------------- */

const STARTERS = ["Hey! 👋", "Want to study together?", "How's the class going?"];

export function Thread({ conversation, onBack, onRead, backOnlyOnPhone = false, initialDraft = null }) {
  const me = myId();
  const navigate = useNavigate();
  const { closePanel } = useChat();
  // Messages are cached per conversation (latest 60): reopening a chat shows
  // them instantly while the newest load in the background.
  const cacheKey = `chat:messages:${conversation._id}`;
  const [messages, setMessagesState] = useState(() => getCached(cacheKey)?.messages || []);
  const setMessages = useCallback(
    (updater) =>
      setMessagesState((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        setCached(cacheKey, { messages: next.slice(-60) });
        return next;
      }),
    [cacheKey],
  );
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(() => !getCached(cacheKey));
  // What you were typing stays when you look at another chat.
  const draftKey = `draft:chat:${conversation._id}`;
  const [text, setText] = useState(() => initialDraft?.text || getCached(draftKey) || "");
  useEffect(() => {
    if (text) setCached(draftKey, text);
    else invalidateCached(draftKey);
  }, [draftKey, text]);
  // Post attached to the next message (from "Share to chat"); removable.
  const [attachedPost, setAttachedPost] = useState(initialDraft?.post || null);
  // Photos and files for the next message.
  const [files, setFiles] = useState([]);
  const [preparing, setPreparing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);
  const filesRef = useRef(files);
  filesRef.current = files;
  useEffect(() => () => filesRef.current.forEach(releaseAttachment), []);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [typing, setTyping] = useState({});
  const bottomRef = useRef(null);
  const typingTimer = useRef(null);
  const inputRef = useRef(null);

  // Grow the message box with its text (up to ~6 lines, then scroll), so
  // longer and prefilled messages stay readable.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    const max = 160;
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
    el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
  }, [text]);
  const cid = conversation._id;
  const membersById = useMemo(
    () => Object.fromEntries((conversation.members || []).map((m) => [m._id, m])),
    [conversation.members],
  );

  const scrollDown = () => setTimeout(() => bottomRef.current?.scrollIntoView({ block: "end" }), 0);

  useEffect(() => {
    let cancelled = false;
    if (!getCached(`chat:messages:${cid}`)) setLoading(true);
    ChatService.listMessages(cid).then(({ data }) => {
      if (cancelled) return;
      setLoading(false);
      setLoadFailed(!data);
      if (!data) return; // keep what we have
      setMessages(data.messages || []);
      setHasMore(Boolean(data.has_more));
      scrollDown();
      ChatService.markRead(cid).then(onRead);
    });

    const socket = getChatSocket();
    const join = () => socket?.emit("join_conversation", { conversation_id: cid });
    join();
    socket?.on("connect", join); // rejoin after reconnects
    const onMessage = (m) => {
      if (m.conversation_id !== cid) return;
      setMessages((prev) => (prev.some((x) => x._id === m._id) ? prev : [...prev, m]));
      setTyping((t) => ({ ...t, [m.sender_id]: undefined }));
      scrollDown();
      if (m.sender_id !== me) ChatService.markRead(cid).then(onRead);
    };
    const onDeleted = (m) =>
      m.conversation_id === cid &&
      setMessages((prev) => prev.map((x) => (x._id === m._id ? { ...x, deleted: true, content: "" } : x)));
    const onTyping = (t) => {
      if (t.conversation_id !== cid) return;
      setTyping((prev) => ({ ...prev, [t.user_id]: t.is_typing ? t.name : undefined }));
    };
    socket?.on("message", onMessage);
    socket?.on("message_deleted", onDeleted);
    socket?.on("typing", onTyping);
    return () => {
      cancelled = true;
      socket?.emit("leave_conversation", { conversation_id: cid });
      socket?.off("connect", join);
      socket?.off("message", onMessage);
      socket?.off("message_deleted", onDeleted);
      socket?.off("typing", onTyping);
    };
  }, [cid, me, onRead, setMessages]);

  const loadEarlier = async () => {
    const { data } = await ChatService.listMessages(cid, messages[0]?._id);
    if (!data) {
      setError("Couldn't load earlier messages. Please try again.");
      return;
    }
    setMessages((prev) => [...data.messages.filter((m) => !prev.some((x) => x._id === m._id)), ...prev]);
    setHasMore(Boolean(data.has_more));
  };

  const sendTyping = (isTyping) => getChatSocket()?.emit("typing", { conversation_id: cid, is_typing: isTyping });
  const onChange = (e) => {
    setText(e.target.value);
    sendTyping(true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => sendTyping(false), 2000);
  };

  const addFiles = async (list) => {
    const picked = Array.from(list || []);
    if (!picked.length || sending || preparing) return;
    const room = MAX_ATTACHMENTS - files.length;
    const problems = picked.length > room ? [`You can send up to ${MAX_ATTACHMENTS} attachments at once.`] : [];
    setError("");
    setPreparing(true);
    // One at a time: decoding several big photos together can run a phone out of memory.
    for (const file of picked.slice(0, room)) {
      const { item, error: problem } = await prepareAttachment(file);
      if (item) setFiles((prev) => [...prev, item]);
      else problems.push(problem);
    }
    setPreparing(false);
    setError(problems.join(" "));
    inputRef.current?.focus({ preventScroll: true });
  };
  const removeFile = (item) => {
    releaseAttachment(item);
    setFiles((prev) => prev.filter((f) => f.key !== item.key));
  };

  const canSend = (text.trim() || attachedPost || files.length > 0) && !sending && !preparing;
  const send = async () => {
    const content = text.trim();
    if (!canSend) return;
    setSending(true);
    setError("");
    const uploads = await Promise.all(files.map((f) => ChatService.uploadAttachment(cid, f)));
    const failed = uploads.find((u) => u.error);
    if (failed) {
      setSending(false);
      setError(failed.error);
      return;
    }
    const { data, error: err } = await ChatService.sendMessage(cid, content, attachedPost?.id, uploads.map((u) => u.data.id));
    setSending(false);
    if (err) {
      setError(err);
      return;
    }
    setText("");
    setAttachedPost(null);
    files.forEach(releaseAttachment);
    setFiles([]);
    clearTimeout(typingTimer.current);
    sendTyping(false);
    setMessages((prev) => (prev.some((x) => x._id === data._id) ? prev : [...prev, data]));
    scrollDown();
  };

  const remove = async (id) => {
    const { error: err } = await ChatService.deleteMessage(id);
    if (err) setError("Couldn't delete that message. Please try again.");
    else setMessages((prev) => prev.map((x) => (x._id === id ? { ...x, deleted: true, content: "" } : x)));
  };

  const typingNames = Object.values(typing).filter(Boolean);
  const isGroup = conversation.type === "group";
  const person = isGroup ? null : others(conversation, me)[0];
  const isGone = Boolean(person?.deleted);
  const typingLabel = typingNames.length
    ? `${typingNames.join(", ")} ${typingNames.length === 1 ? "is" : "are"} typing…`
    : "";
  const openProfile = () => {
    closePanel();
    navigate(`/profile/${person.username}`);
  };

  return (
    <div
      className="relative flex h-full flex-col"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setDragging(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragging(false);
        addFiles(e.dataTransfer.files);
      }}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-green-700 bg-[var(--sheet)] font-display text-lg font-semibold text-green-800">
          Drop to attach
        </div>
      )}
      <div className="flex items-center gap-2 border-b border-[color:var(--rule)] px-3 pb-2.5 pt-[calc(env(safe-area-inset-top)+0.625rem)] sm:pt-2.5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversations"
            className={`${ICON} ${backOnlyOnPhone ? "sm:!hidden" : ""}`}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
        <button
          type="button"
          disabled={!person?.username}
          onClick={openProfile}
          aria-label={person ? `${nameOf(person)}'s profile` : undefined}
          className="flex min-w-0 items-center gap-3 rounded-xl px-2 py-1 text-left enabled:hover:bg-[color:var(--hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
        >
          <ConversationAvatar conversation={conversation} me={me} size="h-10 w-10" />
          <span className="min-w-0">
            <span className="block truncate font-semibold leading-tight text-gray-900">{titleOf(conversation, me)}</span>
            <span className={`block truncate text-xs ${typingLabel ? "text-green-700" : "text-gray-600"}`}>
              {typingLabel || (isGroup ? `${conversation.members?.length} people` : isGone ? "This account no longer exists" : person && `@${person.username}`)}
            </span>
          </span>
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[color:var(--desk)] px-3 pb-4 pt-1">
        <div className="mx-auto max-w-3xl">
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
            </div>
          ) : (
            <>
              {hasMore && (
                <button type="button" onClick={loadEarlier} className="mx-auto my-3 block rounded-xl border border-[color:var(--rule-strong)] px-4 py-2 text-sm font-medium text-green-800 hover:bg-[color:var(--hover)]">
                  Load earlier messages
                </button>
              )}
              {loadFailed && (
                <p role="alert" className="py-8 text-center text-sm text-gray-700">Couldn't load the newest messages. Check your connection and open this chat again.</p>
              )}
              {!messages.length && !loadFailed && !isGone && (
                <div className="flex flex-col items-center px-4 py-12 text-center">
                  <ConversationAvatar conversation={conversation} me={me} size="h-20 w-20" />
                  <p className="mt-4 font-display text-xl font-semibold text-gray-900">{titleOf(conversation, me)}</p>
                  <p className="mt-1 text-sm text-gray-600">This is the start of your conversation.</p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {STARTERS.map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => {
                          setText(starter);
                          inputRef.current?.focus();
                        }}
                        className="rounded-xl border border-[color:var(--rule-strong)] px-4 py-2 text-sm font-medium text-green-800 hover:bg-[color:var(--hover)]"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <MessageList
                messages={messages}
                me={me}
                membersById={membersById}
                isGroup={isGroup}
                typingLabel={typingLabel}
                onDelete={remove}
              />
              <div ref={bottomRef} />
            </>
          )}
        </div>
      </div>

      {error && <p role="alert" className="px-4 py-2 text-sm text-red-600">{error}</p>}
      {isGone ? (
        <p className="border-t border-[color:var(--rule)] px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-4 text-center text-sm text-gray-600">
          You can read this chat, but not reply.
        </p>
      ) : (
        <>
          <AttachmentTray items={files} onRemove={removeFile} disabled={sending} />
          {attachedPost && (
            <div className="flex items-center gap-2 border-t border-[color:var(--rule)] px-3 py-2">
              {attachedPost.images?.[0] ? (
                <img src={attachedPost.images[0]} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-green-100 text-green-800">
                  <FileText className="h-5 w-5" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-gray-900">{attachedPost.title}</span>
                <span className="block truncate text-xs text-gray-600">Post attached · {attachedPost.author?.channel}</span>
              </span>
              <button
                type="button"
                onClick={() => setAttachedPost(null)}
                aria-label="Remove attached post"
                className="rounded-full p-2 text-gray-500 hover:text-gray-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <form
            className="border-t border-[color:var(--rule)] px-3 pb-[calc(env(safe-area-inset-bottom)+0.625rem)] pt-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <div className="mx-auto flex max-w-3xl items-end gap-2">
              <button
                type="button"
                disabled={sending || preparing || files.length >= MAX_ATTACHMENTS}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Add photos or files"
                title="Add photos or files"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-green-800 transition-colors hover:bg-[color:var(--hover)] disabled:opacity-40"
              >
                {preparing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Paperclip className="h-5 w-5" />}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPT}
                className="hidden"
                aria-label="Choose photos or files"
                onChange={(e) => {
                  // Copy first: clearing the input empties its live file list.
                  const picked = Array.from(e.target.files || []);
                  e.target.value = "";
                  addFiles(picked);
                }}
              />
              <textarea
                ref={inputRef}
                value={text}
                onChange={onChange}
                onPaste={(e) => {
                  if (!e.clipboardData.files.length || e.clipboardData.getData("text/plain")) return;
                  e.preventDefault();
                  addFiles(e.clipboardData.files);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                rows={1}
                maxLength={2000}
                placeholder="Write a message…"
                aria-label="Message"
                className="min-h-[44px] min-w-0 flex-1 resize-none rounded-xl border border-[color:var(--rule-strong)] bg-transparent px-4 py-[0.6875rem] text-[0.9375rem] leading-5 text-gray-900 placeholder:text-gray-500 focus:border-green-700 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!canSend}
                aria-label="Send"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-700 text-snow transition-colors hover:bg-green-800 disabled:bg-transparent disabled:text-gray-500"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}

/* ---------------- Conversation list (shared) ---------------- */

export function ConversationList({ conversations, selectedId, onSelect, onNew }) {
  const me = myId();
  if (conversations === null) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
      </div>
    );
  }
  if (!conversations.length) {
    return (
      <div className="px-4 py-10">
        <p className="font-display text-lg font-semibold text-gray-900">No chats yet</p>
        <p className="mt-1 text-sm text-gray-600">Write to a classmate, or pick a few people to start a group.</p>
        <button type="button" onClick={onNew} className={`mt-4 ${BUTTON} h-10 px-4 text-sm`}>
          New message
        </button>
      </div>
    );
  }
  return conversations.map((c) => {
    const unread = c.unread > 0;
    const selected = c._id === selectedId;
    return (
      <button
        key={c._id}
        type="button"
        onClick={() => onSelect(c)}
        aria-current={selected ? "true" : undefined}
        className={`relative flex w-full items-center gap-3 border-b border-[color:var(--rule)] px-4 py-3.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-600 ${
          selected
            ? "bg-[color:var(--hover)] before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-green-700"
            : "hover:bg-[color:var(--hover)]"
        }`}
      >
        <ConversationAvatar conversation={c} me={me} size="h-12 w-12" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-gray-900 ${unread ? "font-bold" : "font-medium"}`}>{titleOf(c, me)}</span>
            <span className={`shrink-0 text-xs ${unread ? "font-semibold text-green-700" : "text-gray-500"}`}>
              {when(c.last_message?.created_at || c.created_at)}
            </span>
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span className={`truncate text-sm ${unread ? "font-medium text-gray-900" : "text-gray-600"}`}>{previewOf(c, me)}</span>
            {unread && (
              <span className="min-w-[20px] shrink-0 rounded-full bg-green-700 px-1.5 text-center text-[11px] font-semibold leading-5 text-snow">
                <span className="sr-only">Unread: </span>
                {c.unread > 99 ? "99+" : c.unread}
              </span>
            )}
          </span>
        </span>
      </button>
    );
  });
}

/* ---------------- List with search (small panel and full page) ---------------- */

const FILTERS = [
  { id: "all", label: "All", test: () => true },
  { id: "unread", label: "Unread", test: (c) => c.unread > 0 },
  { id: "group", label: "Groups", test: (c) => c.type === "group" },
];

/** Every chat in one list, with search and filters. `onClose`: it's the small panel. */
export function Inbox({ conversations, selectedId, onSelect, onNew, onClose }) {
  const me = myId();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const q = query.trim().toLowerCase();
  const { test } = FILTERS.find((f) => f.id === filter);
  const visible = conversations?.filter(
    (c) => test(c) && (!q || [titleOf(c, me), ...others(c, me).map(nameOf)].some((t) => t.toLowerCase().includes(q))),
  );
  const Title = onClose ? "h3" : "h1";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-[calc(env(safe-area-inset-top)+1rem)] sm:pt-4">
        <Title className={`font-display text-3xl font-semibold tracking-tight text-green-900 ${onClose ? "sm:text-xl" : ""}`}>Messages</Title>
        <div className="flex items-center gap-1">
          <button type="button" onClick={onNew} data-guide="chat-new" aria-label="New message" title="New message" className={`${ICON} text-green-800`}>
            <SquarePen className="h-5 w-5" />
          </button>
          {onClose && (
            <>
              <Link to="/messages" onClick={onClose} aria-label="Open the full Messages page" title="Open the full Messages page" className={`${ICON} !hidden sm:!flex`}>
                <Maximize2 className="h-4 w-4" />
              </Link>
              {/* Phones leave with the bottom bar instead. */}
              <button type="button" onClick={onClose} aria-label="Close messages" className={`${ICON} !hidden sm:!flex`}>
                <X className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      </div>
      {conversations?.length > 0 && (
        <div className="border-b border-[color:var(--rule)] px-4">
          <div className="ink-field flex items-center gap-2">
            <Search className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search chats" aria-label="Search chats" />
          </div>
          <div className="flex gap-5 py-3">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`py-1 text-sm font-medium ${filter === f.id ? "ink-underline text-green-800" : "text-gray-600 hover:text-green-800"}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {conversations?.length > 0 && !visible.length ? (
          <p className="px-4 py-10 text-sm text-gray-600">
            {q ? `No chats match "${query.trim()}".` : filter === "unread" ? "You're all caught up." : "No group chats yet."}
          </p>
        ) : (
          <ConversationList conversations={conversations === null ? null : visible} selectedId={selectedId} onSelect={onSelect} onNew={onNew} />
        )}
      </div>
    </div>
  );
}

/* ---------------- Small panel ---------------- */

/**
 * Small chat: floating window on desktop (opened from the chat bubble), full
 * screen on phones (opened from BottomNav). All chats in one list (no
 * direct/group tabs). State comes from ChatContext, shared with /messages.
 */
export default function ChatPanel() {
  const { panelOpen, closePanel, conversations, refresh, startWith, clearStartWith } = useChat();
  const [view, setView] = useState({ name: "list" });

  const openConversation = useCallback((conv) => setView({ name: "thread", conversation: conv }), []);

  useEffect(() => {
    if (!panelOpen || !startWith) return;
    const { userId, conversation, draft } = startWith;
    clearStartWith();
    if (conversation) {
      setView({ name: "thread", conversation, draft });
      return;
    }
    ChatService.startConversation([userId]).then(({ data }) => {
      if (data) {
        setView({ name: "thread", conversation: data, draft });
        refresh();
      }
    });
  }, [panelOpen, startWith, refresh, clearStartWith]);

  // The Messages tab on phones always starts at the list.
  useEffect(() => {
    if (!panelOpen && window.matchMedia("(max-width: 639px)").matches) setView({ name: "list" });
  }, [panelOpen]);

  if (!panelOpen) return null;

  return (
    <div
      role="dialog"
      aria-label="Messages"
      // On phones the list sits under BottomNav (z-40); a conversation covers it.
      className={`fixed inset-0 flex flex-col bg-[var(--sheet)] ${view.name === "list" ? "z-30 pb-24 sm:pb-0" : "z-50"} sm:z-50 sm:inset-auto sm:right-6 sm:top-20 sm:h-[680px] sm:max-h-[calc(100dvh-6.5rem)] sm:w-[460px] sm:rounded-2xl sm:overflow-hidden sm:border sm:border-[color:var(--rule)] sm:shadow-2xl`}
    >
      {view.name === "thread" ? (
        <Thread
          key={view.conversation._id}
          conversation={view.conversation}
          initialDraft={view.draft}
          onBack={() => {
            setView({ name: "list" });
            refresh();
          }}
          onRead={refresh}
        />
      ) : view.name === "new" ? (
        <NewChat
          onBack={() => setView({ name: "list" })}
          onStarted={(conv) => {
            refresh();
            openConversation(conv);
          }}
        />
      ) : (
        <Inbox
          conversations={conversations}
          onSelect={openConversation}
          onNew={() => setView({ name: "new" })}
          onClose={closePanel}
        />
      )}
    </div>
  );
}
