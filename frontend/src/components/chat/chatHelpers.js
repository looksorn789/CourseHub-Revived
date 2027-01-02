import { differenceInCalendarDays, format, isToday, isYesterday } from "date-fns";
import { Users } from "lucide-react";
import { avatarDataUrl } from "../../utils/avatarUtils";

export const myId = () => {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}").user_id || null;
  } catch {
    return null;
  }
};
export const nameOf = (u) =>
  `${u?.profile?.first_name || ""} ${u?.profile?.last_name || ""}`.trim() || u?.username || "Someone";
/** Writers who are no longer in the group; the server (utils/account_deletion.py) does the same. */
export const DELETED_USER = {
  profile: { first_name: "Deleted", last_name: "user", avatar_config: { style: "initials", seed: "Deleted User" } },
};
export const others = (conv, me) => (conv?.members || []).filter((m) => m._id !== me);
export const titleOf = (conv, me) =>
  conv?.type === "group" && conv.name ? conv.name : others(conv, me).map(nameOf).join(", ") || "Just you";
export const avatarFor = (u) => (u ? avatarDataUrl(u.profile?.avatar_config, u.username) : null);
export const avatarOf = (conv, me) => {
  const o = others(conv, me);
  return o.length === 1 ? avatarFor(o[0]) : null;
};
export const when = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isToday(d)) return format(d, "h:mm a");
  if (isYesterday(d)) return "Yesterday";
  if (differenceInCalendarDays(new Date(), d) < 7) return format(d, "EEE");
  return format(d, d.getFullYear() === new Date().getFullYear() ? "MMM d" : "MMM d, yyyy");
};

// "Share to chat" used to send this text along with the post card, which says
// the same thing. Hide it in chats that already have it.
const SHARE_TEXT = /^Check out "[\s\S]+?"(?: in [\s\S]+?)? on CourseHub:\s*https?:\/\/\S+\s*/;
// Previews are cut at 200 characters, so only the start can be relied on.
const SHARE_PREVIEW = /^Check out "([\s\S]+?)"(?= in | on CourseHub)/;
export const withoutShareText = (m) =>
  m.shared_post ? (m.content || "").replace(SHARE_TEXT, "") : m.content || "";

/** One-line preview of a conversation's last message. */
export const previewOf = (conv, me) => {
  const last = conv.last_message;
  if (!last) return "No messages yet";
  const shared = SHARE_PREVIEW.exec(last.content || "");
  const text = shared ? `Shared a post: ${shared[1]}` : last.content || "Message deleted";
  if (last.sender_id === me) return `You: ${text}`;
  const sender = conv.type === "group" && conv.members?.find((m) => m._id === last.sender_id);
  return sender ? `${sender.profile?.first_name || nameOf(sender)}: ${text}` : text;
};

export function Avatar({ src, label, size = "h-10 w-10" }) {
  return src ? (
    <img src={src} alt="" className={`${size} shrink-0 rounded-full bg-green-100`} />
  ) : (
    <span className={`${size} flex shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700`}>
      {label ? <span className="text-sm font-semibold">{label}</span> : <Users className="h-5 w-5" />}
    </span>
  );
}

/** A person's avatar, or two overlapping ones for a group. */
export function ConversationAvatar({ conversation, me, size = "h-12 w-12" }) {
  const people = others(conversation, me);
  if (people.length < 2) return <Avatar src={avatarOf(conversation, me)} size={size} />;
  return (
    <span className={`relative block shrink-0 ${size}`}>
      <img src={avatarFor(people[0])} alt="" className="absolute right-0 top-0 h-[68%] w-[68%] rounded-full bg-green-100" />
      <img src={avatarFor(people[1])} alt="" className="absolute bottom-0 left-0 h-[68%] w-[68%] rounded-full bg-green-100 ring-2 ring-[color:var(--desk)]" />
    </span>
  );
}
