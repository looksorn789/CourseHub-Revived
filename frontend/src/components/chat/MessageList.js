import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { format, isSameDay, isToday, isYesterday } from "date-fns";
import { Trash2 } from "lucide-react";
import { useChat } from "../../context/ChatContext";
import { MessageAttachments } from "./Attachments";
import { Avatar, DELETED_USER, avatarFor, nameOf, withoutShareText } from "./chatHelpers";

const GROUP_GAP_MS = 5 * 60 * 1000;
const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/g;
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f|\s){1,12}$/u;

const dayLabel = (d) =>
  isToday(d) ? "Today" : isYesterday(d) ? "Yesterday" : format(d, d.getFullYear() === new Date().getFullYear() ? "EEE, MMM d" : "MMM d, yyyy");

/** Message text with working links; links into CourseHub open in the app. */
function RichText({ text, mine }) {
  const navigate = useNavigate();
  const chat = useChat();
  return text.split(URL_RE).map((part, i) => {
    if (i % 2 === 0) return part;
    const internal = part.startsWith(`${window.location.origin}/`);
    return (
      <a
        key={i}
        href={part}
        target={internal ? undefined : "_blank"}
        rel="noreferrer"
        onClick={(e) => {
          e.stopPropagation();
          if (!internal) return;
          e.preventDefault();
          chat?.closePanel();
          navigate(part.slice(window.location.origin.length));
        }}
        className={`underline underline-offset-2 ${mine ? "text-snow" : "text-green-800"}`}
      >
        {part}
      </a>
    );
  });
}

/** Miniature post inside a chat message; opens the post on click. */
function SharedPostCard({ post }) {
  const navigate = useNavigate();
  const chat = useChat();
  const slug = post.forum?.slug;
  const open = () => {
    if (!slug) return;
    chat?.closePanel();
    navigate(`/channel/${slug}?post=${post.post_id}`);
  };
  return (
    <button
      type="button"
      onClick={open}
      aria-label={`Open shared post: ${post.title}`}
      className="block w-64 max-w-full overflow-hidden rounded-xl border border-[color:var(--rule)] bg-[var(--sheet)] text-left transition-colors hover:border-green-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
    >
      {post.image && <img src={post.image} alt="" className="h-32 w-full object-cover" />}
      <span className="block px-3.5 py-3">
        <span className="block truncate text-xs font-medium text-green-700">{post.forum?.name}</span>
        <span className="mt-0.5 block font-display font-semibold leading-snug text-gray-900 line-clamp-2">{post.title}</span>
        {post.excerpt && <span className="mt-1 block text-sm text-gray-600 line-clamp-2">{post.excerpt}</span>}
        <span className="mt-2 flex items-center justify-between gap-2 text-xs">
          <span className="truncate text-gray-600">by {post.author?.name}</span>
          <span className="shrink-0 font-semibold text-green-700">View post</span>
        </span>
      </span>
    </button>
  );
}

function TypingBubble({ label }) {
  return (
    <div role="status" aria-label={label} className="ml-10 mt-3 flex w-fit gap-1 rounded-2xl border border-[color:var(--rule)] bg-[var(--sheet)] px-4 py-3.5">
      {[0, 150, 300].map((delay) => (
        <span key={delay} style={{ animationDelay: `${delay}ms` }} className="h-2 w-2 animate-bounce rounded-full bg-gray-400" />
      ))}
    </div>
  );
}

/**
 * The messages of a conversation: split by day, with messages sent close
 * together by one person grouped. Tap a message for its time (and Delete, on
 * your own).
 */
export default function MessageList({ messages, me, membersById, isGroup, typingLabel, onDelete }) {
  const [openId, setOpenId] = useState(null);

  return (
    <>
      {messages.map((m, i) => {
        const at = new Date(m.created_at);
        const prev = messages[i - 1];
        const next = messages[i + 1];
        const joins = (a, b) =>
          a && b && a.sender_id === b.sender_id &&
          isSameDay(new Date(a.created_at), new Date(b.created_at)) &&
          new Date(b.created_at) - new Date(a.created_at) < GROUP_GAP_MS;
        const first = !joins(prev, m);
        const last = !joins(m, next);
        const newDay = !prev || !isSameDay(new Date(prev.created_at), at);
        const mine = m.sender_id === me;
        const sender = membersById[m.sender_id] || DELETED_USER;
        const open = openId === m._id;
        const text = m.deleted ? "" : withoutShareText(m);
        const bigEmoji = text && !m.shared_post && EMOJI_ONLY.test(text) && /\p{Extended_Pictographic}/u.test(text);

        return (
          <div key={m._id}>
            {newDay && (
              <p className="py-4 text-center font-display text-sm font-semibold text-gray-600">{dayLabel(at)}</p>
            )}
            <div className={`flex items-end gap-2 ${mine ? "justify-end" : ""} ${first && !newDay ? "mt-3" : "mt-0.5"}`}>
              {!mine && (last ? <Avatar src={avatarFor(sender)} size="h-8 w-8" /> : <span className="w-8 shrink-0" />)}
              <div className={`flex min-w-0 max-w-[78%] flex-col gap-1 ${m.attachments?.length ? "w-full" : ""} ${mine ? "items-end" : "items-start"}`}>
                {isGroup && !mine && first && (
                  <p className="ml-3 text-xs font-medium text-gray-600">{nameOf(sender)}</p>
                )}
                {!m.deleted && m.attachments?.length > 0 && <MessageAttachments attachments={m.attachments} />}
                {(m.deleted || text) && (
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => !window.getSelection()?.toString() && setOpenId(open ? null : m._id)}
                    className={`max-w-full select-text whitespace-pre-wrap text-left [overflow-wrap:anywhere] focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 ${
                      m.deleted
                        ? "rounded-2xl border border-dashed border-[color:var(--rule-strong)] px-3.5 py-2 text-sm italic text-gray-500"
                        : bigEmoji
                          ? "rounded-2xl px-1 text-4xl leading-tight"
                          : `rounded-[20px] px-3.5 py-2 text-[15px] leading-snug ${
                              mine
                                ? `bg-green-700 text-snow ${last ? "rounded-br-md" : ""}`
                                : `border border-[color:var(--rule)] bg-[var(--sheet)] text-gray-900 ${last ? "rounded-bl-md" : ""}`
                            }`
                    }`}
                  >
                    {m.deleted ? "Message deleted" : <RichText text={text} mine={mine && !bigEmoji} />}
                  </button>
                )}
                {!m.deleted && m.shared_post && <SharedPostCard post={m.shared_post} />}
                {(last || open || (mine && !m.deleted && !text)) && (
                  <p className="flex items-center gap-3 px-1.5 text-xs text-gray-500">
                    <time dateTime={m.created_at}>{format(at, "h:mm a")}</time>
                    {/* A post, photo or file without text has no bubble to tap, so its Delete always shows. */}
                    {mine && !m.deleted && (open || !text) && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenId(null);
                          onDelete(m._id);
                        }}
                        className="-my-2 inline-flex items-center gap-1 py-2 text-xs font-medium text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      })}
      {typingLabel && <TypingBubble label={typingLabel} />}
    </>
  );
}
