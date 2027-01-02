import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { Bell, BellOff, Loader2 } from "lucide-react";
import Button from "../ui/Button";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/Popover";
import { Avatar, avatarOf, myId, titleOf, when } from "../chat/chatHelpers";
import { useChat } from "../../context/ChatContext";
import { usePendingFriendRequests } from "../Friends/PendingRequestsBadge";
import {
  acceptFriendRequest,
  declineFriendRequest,
  getPendingRequests,
} from "../../services/friendsService";

const MUTED_KEY = "notifications_muted";

/**
 * Header bell: friend requests waiting for an answer and unread chats.
 * There is no notifications API yet, so likes and comments don't show here.
 * Muting hides the red count on this device; the list still works.
 */
export default function NotificationBell() {
  const navigate = useNavigate();
  const { conversations, openPanel } = useChat();
  const pendingCount = usePendingFriendRequests();
  const [open, setOpen] = useState(false);
  const [requests, setRequests] = useState(null); // null: not loaded yet
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTED_KEY) === "1");

  const toggleMuted = () => {
    if (muted) localStorage.removeItem(MUTED_KEY);
    else localStorage.setItem(MUTED_KEY, "1");
    setMuted(!muted);
  };

  const me = myId();
  const unread = (conversations || []).filter((c) => c.unread > 0);
  const total = pendingCount + unread.length;

  // Load on every opening, and again if a request arrives while it's open.
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    getPendingRequests().then(({ data, error: err }) => {
      if (cancelled) return;
      if (data) setRequests(data);
      setError(err);
    });
    return () => {
      cancelled = true;
    };
  }, [open, pendingCount]);

  const go = (path) => {
    setOpen(false);
    navigate(path);
  };

  const openConversation = (conversation) => {
    // Same rule as the rest of the app: full page from sm up, panel on phones.
    if (window.matchMedia("(min-width: 640px)").matches) {
      go(`/messages/${conversation._id}`);
    } else {
      setOpen(false);
      openPanel({ conversation });
    }
  };

  const respond = async (request, accept) => {
    setBusyId(request.id);
    const result = await (accept ? acceptFriendRequest : declineFriendRequest)(request.id);
    setBusyId(null);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    setRequests((prev) => prev.filter((r) => r.id !== request.id));
    toast.success(accept ? `You and ${request.sender.name} are now friends` : "Request declined");
  };

  const loading = requests === null && !error;
  const empty = !loading && !error && !requests?.length && !unread.length;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={total ? `Notifications, ${total} new` : "Notifications"}
          data-guide="notifications-open"
          className={`relative h-10 w-10 p-2 text-gray-700 transition-colors hover:bg-[color:var(--hover)] hover:text-green-800 ${open ? "bg-[color:var(--hover)] text-green-800" : ""}`}
        >
          {muted ? <BellOff className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
          {!muted && total > 0 && (
            <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-[18px] text-white">
              {total > 9 ? "9+" : total}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        aria-label="Notifications"
        className="flex max-h-[min(32rem,var(--radix-popover-content-available-height))] w-[calc(100vw-1.5rem)] max-w-sm flex-col overflow-hidden rounded-2xl border-gray-100 bg-white p-0 shadow-xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-4 py-3">
          <h2 className="font-semibold text-gray-900">Notifications</h2>
          <button
            type="button"
            role="switch"
            aria-checked={!muted}
            aria-label="Show notification count"
            data-guide="notifications-mute"
            onClick={toggleMuted}
            className="inline-flex items-center gap-2 rounded-full text-xs font-medium text-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2"
          >
            {muted ? "Muted" : "On"}
            <span className={`flex h-6 w-11 items-center rounded-full px-0.5 transition-colors ${muted ? "bg-gray-300" : "bg-green-600"}`}>
              <span className={`h-5 w-5 rounded-full bg-snow shadow transition-transform ${muted ? "" : "translate-x-5"}`} />
            </span>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto py-1">
          {loading && (
            <div className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-gray-400" aria-label="Loading" />
            </div>
          )}
          {error && <p className="px-4 py-3 text-sm text-red-600">{error}</p>}
          {empty && (
            <div className="px-4 py-10 text-center">
              <Bell className="mx-auto mb-3 h-8 w-8 text-gray-300" />
              <p className="font-medium text-gray-800">You're all caught up</p>
              <p className="mt-1 text-sm text-gray-500">Friend requests and unread messages show up here.</p>
            </div>
          )}

          {requests?.map((r) => (
            <div key={r.id} className="flex gap-3 px-4 py-3">
              <Avatar src={r.sender.avatar} />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-gray-700">
                  <button
                    type="button"
                    onClick={() => go(`/profile/${r.sender.username}`)}
                    className="text-left font-semibold text-gray-900 hover:underline"
                  >
                    {r.sender.name}
                  </button>{" "}
                  sent you a friend request
                </p>
                <p className="text-xs text-gray-400">{when(r.created_at)}</p>
                <div className="mt-2 flex gap-2">
                  <Button
                    size="sm"
                    disabled={busyId === r.id}
                    onClick={() => respond(r, true)}
                    className="rounded-full bg-green-600 px-4 text-white hover:bg-green-700"
                  >
                    Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === r.id}
                    onClick={() => respond(r, false)}
                    className="rounded-full px-4"
                  >
                    Decline
                  </Button>
                </div>
              </div>
            </div>
          ))}

          {unread.map((c) => (
            <button
              key={c._id}
              type="button"
              onClick={() => openConversation(c)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-gray-50"
            >
              <Avatar src={avatarOf(c, me)} label={c.type === "group" ? null : titleOf(c, me)[0]} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-gray-900">{titleOf(c, me)}</span>
                <span className="block text-xs text-gray-500">
                  {c.unread} unread message{c.unread === 1 ? "" : "s"} · {when(c.last_message?.created_at || c.created_at)}
                </span>
              </span>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-500" />
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
