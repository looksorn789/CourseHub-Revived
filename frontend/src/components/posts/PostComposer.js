import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Compass, PenLine } from "lucide-react";
import { toast } from "react-toastify";
import { forumService, FORUMS_CHANGED_EVENT } from "../../services/forumService";
import { createPost } from "../../utils/createPost";
import { fetchCached, getCached, orThrow } from "../../utils/queryCache";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "../ui/DropdownMenu";
import { PostModal } from "./PostModal";

const LINE =
  "flex w-full items-center gap-3 border-b-[1.5px] border-[color:var(--rule-strong)] pb-3 pt-1 text-left text-lg text-gray-600 transition-colors hover:border-green-700 hover:text-green-800 focus:outline-none focus-visible:border-green-700 focus-visible:text-green-800 focus-visible:ring-2 focus-visible:ring-green-600";

/** A line to press and write a post: in `channel`, or in one of your channels if that's not given. */
export default function PostComposer({ channel: fixed = null, onPosted }) {
  const [mine, setMine] = useState(() => getCached("forums:mine") ?? null);
  const [channel, setChannel] = useState(null); // the one being written in
  const channels = fixed ? [fixed] : mine;

  const anyChannel = !fixed;
  useEffect(() => {
    if (!anyChannel) return undefined;
    let cancelled = false;
    const load = () =>
      fetchCached("forums:mine", () => orThrow(forumService.getMyForums()))
        .then((list) => !cancelled && setMine(list))
        .catch(() => {});
    load();
    window.addEventListener(FORUMS_CHANGED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(FORUMS_CHANGED_EVENT, load);
    };
  }, [anyChannel]);

  // Every post lives in a channel.
  if (channels?.length === 0) {
    return (
      <Link to="/explore" className={LINE}>
        <Compass className="h-5 w-5 shrink-0 text-green-700" strokeWidth={1.75} aria-hidden="true" />
        Join a channel to start posting
      </Link>
    );
  }

  const publish = async (postData) => {
    const photoErrors = await createPost(channel, postData);
    photoErrors.forEach((msg) => toast.error(`Photo upload failed: ${msg}`));
    onPosted();
  };

  const prompt = (
    <>
      <PenLine className="h-5 w-5 shrink-0 text-green-700" strokeWidth={1.75} aria-hidden="true" />
      Ask or share something…
    </>
  );

  return (
    <>
      {!channels || channels.length === 1 ? (
        <button type="button" data-guide={fixed ? "post-new" : undefined} disabled={!channels} className={LINE} onClick={() => setChannel(channels[0])}>
          {prompt}
        </button>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger className={LINE}>{prompt}</DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-72 w-64 overflow-y-auto">
            <DropdownMenuLabel className="text-gray-500">Where should it go?</DropdownMenuLabel>
            {channels.map((c) => (
              <DropdownMenuItem key={c._id} className="cursor-pointer py-2" onSelect={() => setChannel(c)}>
                <span className="truncate">{c.name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <PostModal
        isOpen={channel !== null}
        onClose={() => setChannel(null)}
        onSubmit={publish}
        channel={channel}
        channels={channels || []}
        onChannelChange={setChannel}
      />
    </>
  );
}
