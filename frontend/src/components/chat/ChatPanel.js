import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Check, FileText, Loader2, Maximize2, Paperclip, Search, Send, SquarePen, X } from "lucide-react";
import ChatService, { getChatSocket } from "../../services/chatService";
import SearchService from "../../services/searchService";
import { getFriends } from "../../services/friendsService";
import { avatarDataUrl } from "../../utils/avatarUtils";
import { useChat } from "../../context/ChatContext";
import { getCached, setCached } from "../../utils/queryCache";
import { ACCEPT, MAX_ATTACHMENTS, prepareAttachment, releaseAttachment } from "../../utils/chatAttachments";
import { AttachmentTray } from "./Attachments";
import MessageList from "./MessageList";
import UnreadDot from "./UnreadDot";
import { Avatar, ConversationAvatar, myId, nameOf, others, previewOf, titleOf, when } from "./chatHelpers";

/* ---------------- New message ---------------- */

function PersonRow({ person, picked, onToggle }) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={() => onToggle(person)}
      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 active:bg-green-50"
    >
      <Avatar src={avatarDataUrl(person.profile?.avatar_config, person.username)} size="h-[52px] w-[52px]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-medium text-gray-900">{nameOf(person)}</span>
        <span className="mt-0.5 block truncate text-sm text-gray-500">
          {[`@${person.username}`, person.profile?.major].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
          picked ? "border-green-600 bg-green-600 text-white" : "border-gray-300"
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
          className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-gray-100 sm:h-9 sm:w-9"
        >
          <ArrowLeft className="h-6 w-6 sm:h-5 sm:w-5" />
        </button>
        <h3 className="text-2xl font-bold text-gray-900 sm:text-lg">New message</h3>
      </div>
      <div className="space-y-3 px-4 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            autoFocus
            data-guide="chat-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people by name or major"
            aria-label="Search people"
            className="h-11 w-full rounded-full bg-gray-100 pl-10 pr-4 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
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
                className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-green-100 px-3 py-1.5 text-sm font-medium text-green-800"
              >
                <span className="truncate">{nameOf(p)}</span> <X className="h-4 w-4 shrink-0" />
              </button>
            ))}
          </div>
        )}
        {picked.length > 1 && (
          <input
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            maxLength={60}
            placeholder="Group name (optional)"
            aria-label="Group name"
            className="h-11 w-full rounded-full border border-gray-200 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
          />
        )}
      </div>
      <div data-people-list className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-gray-100 pb-2">
        {sections.map(({ title, list }) => (
          <section key={title} aria-label={title}>
            <h4 className="px-4 pb-1 pt-4 text-sm font-semibold text-gray-500">{title}</h4>
            {list.map((p) => (
              <PersonRow key={p._id} person={p} picked={picked.some((x) => x._id === p._id)} onToggle={toggle} />
            ))}
          </section>
        ))}
        {!sections.length &&
          (loading ? (
            <Loader2 className="mx-auto mt-10 h-5 w-5 animate-spin text-gray-400" />
          ) : (
            <p className="px-4 py-10 text-center text-sm text-gray-500">
              {q.length === 1 ? "Keep typing to search everyone." : "No people found."}
            </p>
          ))}
      </div>
      {error && <p className="px-4 pb-2 text-xs text-red-600">{error}</p>}
      <div className="border-t border-gray-100 px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3">
        <button
          type="button"
          disabled={!picked.length || busy}
          onClick={start}
          className="flex h-12 w-full items-center justify-center rounded-full bg-green-600 text-base font-semibold text-white hover:bg-green-700 disabled:opacity-50"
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
  const [text, setText] = useState(initialDraft?.text || "");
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
      setMessages(data?.messages || []);
      setHasMore(Boolean(data?.has_more));
      setLoading(false);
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
    setMessages((prev) => [...(data?.messages || []), ...prev]);
    setHasMore(Boolean(data?.has_more));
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
    if (!err) setMessages((prev) => prev.map((x) => (x._id === id ? { ...x, deleted: true, content: "" } : x)));
  };

  const typingNames = Object.values(typing).filter(Boolean);
  const isGroup = conversation.type === "group";
  const person = isGroup ? null : others(conversation, me)[0];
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
        <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-green-500 bg-green-50/95 text-lg font-semibold text-green-800">
          Drop to attach
        </div>
      )}
      <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2.5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversations"
            className={`rounded-full p-1.5 hover:bg-gray-100 ${backOnlyOnPhone ? "sm:hidden" : ""}`}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
        <button
          type="button"
          disabled={!person?.username}
          onClick={openProfile}
          aria-label={person ? `${nameOf(person)}'s profile` : undefined}
          className="flex min-w-0 items-center gap-3 rounded-full pr-3 text-left enabled:hover:bg-gray-50"
        >
          <ConversationAvatar conversation={conversation} me={me} size="h-10 w-10" />
          <span className="min-w-0">
            <span className="block truncate font-semibold leading-tight text-gray-900">{titleOf(conversation, me)}</span>
            <span className={`block truncate text-xs ${typingLabel ? "text-green-700" : "text-gray-500"}`}>
              {typingLabel || (isGroup ? `${conversation.members?.length} people` : person && `@${person.username}`)}
            </span>
          </span>
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-gradient-to-b from-green-50/70 to-gray-50 dark:from-page dark:to-page px-3 pb-4 pt-1">
        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
          </div>
        ) : (
          <>
            {hasMore && (
              <button type="button" onClick={loadEarlier} className="mx-auto my-3 block rounded-full bg-white px-4 py-2 text-xs font-medium text-green-700 shadow-sm hover:bg-green-50">
                Load earlier messages
              </button>
            )}
            {!messages.length && (
              <div className="flex flex-col items-center px-4 py-12 text-center">
                <ConversationAvatar conversation={conversation} me={me} size="h-20 w-20" />
                <p className="mt-4 text-lg font-semibold text-gray-900">{titleOf(conversation, me)}</p>
                <p className="mt-1 text-sm text-gray-500">This is the start of your conversation.</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => {
                        setText(starter);
                        inputRef.current?.focus();
                      }}
                      className="rounded-full border border-green-200 bg-white px-4 py-2 text-sm text-green-800 hover:bg-green-50"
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

      {error && <p role="alert" className="px-3 py-1.5 text-xs text-red-600">{error}</p>}
      <AttachmentTray items={files} onRemove={removeFile} disabled={sending} />
      {attachedPost && (
        <div className="flex items-center gap-2 border-t border-gray-100 bg-green-50/60 px-3 py-2">
          {attachedPost.images?.[0] ? (
            <img src={attachedPost.images[0]} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-white text-green-700">
              <FileText className="h-5 w-5" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-gray-800">{attachedPost.title}</span>
            <span className="block truncate text-[11px] text-gray-500">Post attached · {attachedPost.author?.channel}</span>
          </span>
          <button
            type="button"
            onClick={() => setAttachedPost(null)}
            aria-label="Remove attached post"
            className="rounded-full p-1 text-gray-500 hover:bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <form
        className="flex items-end gap-2 border-t border-gray-100 bg-white px-3 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+0.625rem)]"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <button
          type="button"
          disabled={sending || preparing || files.length >= MAX_ATTACHMENTS}
          onClick={() => fileInputRef.current?.click()}
          aria-label="Add photos or files"
          title="Add photos or files"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-green-700 transition hover:bg-green-50 active:scale-90 disabled:opacity-40"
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
          className="min-h-[44px] min-w-0 flex-1 resize-none rounded-[22px] bg-gray-100 px-4 py-3 text-sm leading-5 focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-green-600 text-white transition hover:bg-green-700 active:scale-90 disabled:bg-gray-200 disabled:text-gray-400"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </form>
    </div>
  );
}

/* ---------------- Conversation list (shared) ---------------- */

export function ConversationList({ conversations, selectedId, onSelect, onNew, emptyText = "Start one with a classmate." }) {
  const me = myId();
  if (conversations === null) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
      </div>
    );
  }
  if (!conversations.length) {
    return (
      <div className="px-6 py-12 text-center">
        <p className="font-semibold text-gray-800">No conversations yet</p>
        <p className="mt-1 text-sm text-gray-500">{emptyText}</p>
        {onNew && (
          <button
            type="button"
            onClick={onNew}
            className="mt-4 rounded-full bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700"
          >
            New message
          </button>
        )}
      </div>
    );
  }
  return conversations.map((c) => {
    const unread = c.unread > 0;
    return (
      <button
        key={c._id}
        type="button"
        onClick={() => onSelect(c)}
        aria-current={c._id === selectedId ? "true" : undefined}
        className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors active:bg-green-50 ${
          c._id === selectedId ? "bg-green-50" : "hover:bg-gray-50"
        }`}
      >
        <span className="relative shrink-0">
          <ConversationAvatar conversation={c} me={me} size="h-[52px] w-[52px]" />
          {unread && <UnreadDot className="right-0 top-0" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-base text-gray-900 ${unread ? "font-bold" : "font-medium"}`}>{titleOf(c, me)}</span>
            <span className={`shrink-0 text-xs ${unread ? "font-semibold text-green-700" : "text-gray-400"}`}>
              {when(c.last_message?.created_at || c.created_at)}
            </span>
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span className={`truncate text-sm ${unread ? "font-medium text-gray-900" : "text-gray-500"}`}>{previewOf(c, me)}</span>
            {unread && (
              <span className="min-w-[20px] shrink-0 rounded-full bg-red-500 px-1.5 text-center text-[11px] font-semibold leading-5 text-white">
                {c.unread > 99 ? "99+" : c.unread}
              </span>
            )}
          </span>
        </span>
      </button>
    );
  });
}

/* ---------------- Small panel ---------------- */

const FILTERS = [
  { id: "all", label: "All", test: () => true },
  { id: "unread", label: "Unread", test: (c) => c.unread > 0 },
  { id: "group", label: "Groups", test: (c) => c.type === "group" },
];

/** The Messages tab: search, filters and every chat in one list. */
function Inbox({ conversations, onSelect, onNew, onClose }) {
  const me = myId();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const q = query.trim().toLowerCase();
  const { test } = FILTERS.find((f) => f.id === filter);
  const visible = conversations?.filter(
    (c) => test(c) && (!q || [titleOf(c, me), ...others(c, me).map(nameOf)].some((t) => t.toLowerCase().includes(q))),
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-[calc(env(safe-area-inset-top)+1rem)] sm:pt-3">
        <h3 className="text-2xl font-bold text-gray-900 sm:text-lg">Messages</h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onNew}
            data-guide="chat-new"
            aria-label="New message"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-green-600 text-white hover:bg-green-700 active:scale-95 sm:h-9 sm:w-9"
          >
            <SquarePen className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
          <Link
            to="/messages"
            onClick={onClose}
            aria-label="Open the full Messages page"
            title="Open the full Messages page"
            className="hidden rounded-full p-2 hover:bg-gray-100 sm:block"
          >
            <Maximize2 className="h-4 w-4" />
          </Link>
          {/* Phones leave with the bottom bar instead. */}
          <button type="button" onClick={onClose} aria-label="Close messages" className="hidden rounded-full p-2 hover:bg-gray-100 sm:block">
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
      {conversations?.length > 0 && (
        <div className="space-y-3 px-4 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search chats"
              aria-label="Search chats"
              className="h-11 w-full rounded-full bg-gray-100 pl-10 pr-4 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-500 sm:h-9"
            />
          </div>
          <div className="flex gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  filter === f.id ? "bg-green-600 text-white" : "bg-green-50 text-green-800 hover:bg-green-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {conversations?.length > 0 && !visible.length ? (
          <p className="px-6 py-12 text-center text-sm text-gray-500">
            {q ? `No chats match "${query.trim()}".` : filter === "unread" ? "You're all caught up." : "No group chats yet."}
          </p>
        ) : (
          <ConversationList conversations={conversations === null ? null : visible} onSelect={onSelect} onNew={onNew} />
        )}
      </div>
    </div>
  );
}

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
      className={`fixed inset-0 flex flex-col bg-white ${view.name === "list" ? "z-30 pb-24 sm:pb-0" : "z-50"} sm:z-50 sm:inset-auto sm:right-6 sm:top-20 sm:h-[680px] sm:max-h-[calc(100dvh-6.5rem)] sm:w-[460px] sm:rounded-2xl sm:overflow-hidden sm:border sm:border-gray-200 sm:shadow-2xl`}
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
