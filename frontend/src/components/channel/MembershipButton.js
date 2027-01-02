import { useState } from "react";
import { ChevronDown, Loader2, LogOut } from "lucide-react";
import { toast } from "react-toastify";
import { forumService } from "../../services/forumService";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/DropdownMenu";

const BASE =
  "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2";

/** Join, or "Joined" with a menu to leave, so one stray click doesn't. onChange(isMember) runs once it's saved. */
export default function MembershipButton({ channel, isMember, onChange }) {
  const [busy, setBusy] = useState(false);

  const change = async (join) => {
    setBusy(true);
    const { error } = await (join ? forumService.joinForum(channel._id) : forumService.leaveForum(channel._id));
    setBusy(false);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success(join ? `Welcome to ${channel.name}!` : `You left ${channel.name}`);
    onChange(join);
  };

  if (!isMember) {
    return (
      <button
        type="button"
        data-guide="channel-join"
        aria-label={`Join ${channel.name}`}
        disabled={busy}
        onClick={() => change(true)}
        className={`${BASE} bg-green-700 text-snow hover:bg-green-800`}
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        Join
      </button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-guide="channel-leave"
        aria-label={`Joined ${channel.name}`}
        disabled={busy}
        className={`${BASE} border border-[color:var(--rule-strong)] text-green-800 hover:bg-[color:var(--hover)]`}
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        Joined
        <ChevronDown className="h-4 w-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => change(false)} className="cursor-pointer text-red-600">
          <LogOut className="mr-2 h-4 w-4" />
          Leave channel
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
