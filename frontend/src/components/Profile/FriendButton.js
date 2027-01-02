import { useState } from "react";
import { ChevronDown, Loader2, UserMinus, UserPlus, X } from "lucide-react";
import { toast } from "react-toastify";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  sendFriendRequest,
  unfriendUser,
} from "../../services/friendsService";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/DropdownMenu";

const BASE =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2";
export const SOLID = `${BASE} bg-green-700 text-snow hover:bg-green-800`;
export const OUTLINE = `${BASE} border border-[color:var(--rule-strong)] text-green-800 hover:bg-[color:var(--hover)]`;

/**
 * Friend actions for someone else's profile.
 * status: none | sent | received | friends. Calls onChanged() after any
 * change so the parent can reload the status (and friend count).
 */
export default function FriendButton({ userId, name, status, requestId, onChanged }) {
  const [busy, setBusy] = useState(false);

  const run = async (action, success) => {
    setBusy(true);
    const result = await action();
    setBusy(false);
    if (result?.error || result?.success === false) {
      toast.error(result.error || "Something went wrong");
      return;
    }
    if (success) toast.success(success);
    onChanged?.();
  };

  const spinner = busy && <Loader2 className="h-4 w-4 animate-spin" />;

  if (status === "received") {
    return (
      <>
        <button type="button" disabled={busy} onClick={() => run(() => acceptFriendRequest(requestId), `You and ${name} are now friends`)} className={SOLID}>
          {spinner}
          <span>Accept<span className="sr-only sm:not-sr-only"> request</span></span>
        </button>
        <button type="button" disabled={busy} onClick={() => run(() => declineFriendRequest(requestId))} className={OUTLINE}>
          Decline
        </button>
      </>
    );
  }

  // What you already have opens a menu, so a stray click doesn't undo it.
  if (status === "friends" || status === "sent") {
    const friends = status === "friends";
    const Icon = friends ? UserMinus : X;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger disabled={busy} className={OUTLINE}>
          {spinner}
          {friends ? "Friends" : "Request sent"}
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem
            className="cursor-pointer text-red-600"
            onSelect={() =>
              friends
                ? run(() => unfriendUser(userId), `${name} was removed from your friends`)
                : run(() => cancelFriendRequest(requestId), "Friend request cancelled")
            }
          >
            <Icon className="mr-2 h-4 w-4" />
            {friends ? "Remove friend" : "Cancel request"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <button type="button" disabled={busy} onClick={() => run(() => sendFriendRequest(userId), `Friend request sent to ${name}`)} className={SOLID}>
      {spinner || <UserPlus className="h-4 w-4" aria-hidden="true" />}
      Add friend
    </button>
  );
}
