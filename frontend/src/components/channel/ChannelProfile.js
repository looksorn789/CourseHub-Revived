import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, Lock, Pencil, Pin } from "lucide-react";
import { toast } from "react-toastify";
import { forumService } from "../../services/forumService";
import PostService from "../../services/postService";
import { useCachedQuery } from "../../utils/queryCache";
import PostComposer from "../posts/PostComposer";
import PostStream, { PER_PAGE } from "../posts/PostStream";
import BookLoader from "../ui/BookLoader";
import ConfirmDeleteDialog from "../ui/ConfirmDeleteDialog";
import { ChannelCover, ChannelIcon } from "./ChannelArt";
import { ChannelImageHoverEdit } from "./ChannelImagePicker";
import { EditChannelModal } from "./EditChannelModal";
import MembershipButton from "./MembershipButton";

const QUIET =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[color:var(--rule-strong)] px-3 text-sm font-semibold text-green-800 transition-colors hover:bg-[color:var(--hover)] disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 sm:px-4";

const rulesOf = (channel) => (channel.rules || "").split("\n").filter((rule) => rule.trim());

/** A channel: what it is, then its posts. Give it a key per slug. */
export function ChannelProfile({ slug }) {
  const navigate = useNavigate();
  const { data, error, refresh, mutate } = useCachedQuery(`channel:page:${slug}`, () => forumService.getForumBySlug(slug));
  // Joining, pinning and editing drop the cached copy; keep showing the last one meanwhile.
  const last = useRef(null);
  last.current = data ?? last.current;
  const channel = last.current;

  const [posted, setPosted] = useState(0);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pinning, setPinning] = useState(false);

  // The posts of one channel come without its name.
  const { _id: id, name } = channel || {};
  const loadPage = useCallback(
    async (page) => {
      const { data: found } = await PostService.getForumPosts(id, page, PER_PAGE);
      return { ...found, posts: found.posts.map((post) => ({ ...post, forum: { name, slug } })) };
    },
    [id, name, slug],
  );

  if (!channel) {
    if (!error) return <BookLoader className="min-h-[60vh]" />;
    const missing = error.status === 404;
    return (
      <div className="px-4 py-24 text-center">
        <h1 className="font-display text-xl font-semibold text-gray-900">{missing ? "This channel isn't available" : "Couldn't load this channel"}</h1>
        <p className="mt-2 text-sm text-gray-600">{missing ? "It may have been deleted, or it's private." : "Check your connection and try again."}</p>
        {!missing && (
          <button type="button" onClick={refresh} className={`${QUIET} mt-5`}>Try again</button>
        )}
      </div>
    );
  }

  const viewer = channel.viewer || {};
  const count = channel.member_count || 0;
  const rules = rulesOf(channel);

  const togglePin = async () => {
    setPinning(true);
    const { error: problem } = await forumService.setPinned(channel._id, !viewer.is_pinned);
    setPinning(false);
    if (problem) {
      toast.error(problem);
      return;
    }
    mutate({ ...channel, viewer: { ...viewer, is_pinned: !viewer.is_pinned } });
    toast.success(viewer.is_pinned ? "Unpinned" : "Pinned to the side of Home");
  };

  const handleSaved = (updated) => {
    toast.success("Channel updated");
    // Renaming changes the channel's address.
    if (updated.slug && updated.slug !== slug) {
      navigate(`/channel/${updated.slug}`, { replace: true });
      return;
    }
    const fields = ["name", "description", "category", "rules", "avatar_url", "banner_url"].filter((f) => f in updated);
    mutate({ ...channel, ...Object.fromEntries(fields.map((f) => [f, updated[f]])) });
  };

  const handleDelete = async () => {
    const { error: problem } = await forumService.deleteForum(channel._id);
    if (problem) throw new Error(problem);
    toast.success(`${channel.name} was deleted`);
    navigate("/home", { replace: true });
  };

  return (
    <>
      <header className="px-4 pt-4 sm:pt-6">
        <div className="relative">
          <ChannelCover channel={channel} className="h-28 rounded-2xl sm:h-44" />
          {viewer.can_edit && <ChannelImageHoverEdit kind="banner" channelId={channel._id} onSaved={handleSaved} className="rounded-2xl" />}
        </div>

        <div className="relative -mt-9 flex items-end justify-between gap-3 pl-3 sm:-mt-11 sm:pl-5">
          <div className="relative shrink-0 rounded-[1.35rem] bg-[color:var(--desk)] p-1">
            <ChannelIcon channel={channel} className="h-[4.5rem] w-[4.5rem] rounded-2xl text-3xl sm:h-[5.5rem] sm:w-[5.5rem] sm:text-4xl" />
            {viewer.can_edit && <ChannelImageHoverEdit kind="avatar" channelId={channel._id} onSaved={handleSaved} className="m-1 rounded-2xl" />}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              data-guide="channel-pin"
              aria-pressed={Boolean(viewer.is_pinned)}
              aria-label={viewer.is_pinned ? "Unpin this channel" : "Pin this channel"}
              disabled={pinning}
              onClick={togglePin}
              className={QUIET}
            >
              <Pin className={`h-4 w-4 ${viewer.is_pinned ? "fill-current" : ""}`} aria-hidden="true" />
              <span className="max-sm:hidden">{viewer.is_pinned ? "Pinned" : "Pin"}</span>
            </button>
            {viewer.can_edit && (
              <button type="button" data-guide="channel-edit" aria-label="Edit channel" onClick={() => setEditing(true)} className={QUIET}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Edit</span>
              </button>
            )}
            {!viewer.is_owner && !viewer.can_edit && (
              <MembershipButton
                channel={channel}
                isMember={viewer.is_member}
                onChange={(joined) =>
                  mutate({ ...channel, member_count: Math.max(0, count + (joined ? 1 : -1)), viewer: { ...viewer, is_member: joined } })
                }
              />
            )}
          </div>
        </div>

        <h1 className="mt-4 font-display text-3xl font-semibold leading-tight tracking-tight text-green-900 [overflow-wrap:anywhere] sm:text-4xl">{channel.name}</h1>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-sm text-gray-600">
          {channel.visibility === "private" && (
            <span className="inline-flex items-center gap-1"><Lock className="h-3.5 w-3.5" aria-hidden="true" />Private ·</span>
          )}
          {channel.category && <span>{channel.category} ·</span>}
          <span>{count.toLocaleString()} {count === 1 ? "member" : "members"}</span>
          {viewer.is_owner && <span className="font-semibold text-green-800">· You own this</span>}
        </p>
        {channel.description && <p className="mt-3 whitespace-pre-line leading-relaxed text-gray-700 [overflow-wrap:anywhere]">{channel.description}</p>}

        {rules.length > 0 && (
          <details className="group mt-3">
            <summary className="inline-flex h-9 cursor-pointer list-none items-center gap-1.5 rounded text-sm font-semibold text-green-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 [&::-webkit-details-marker]:hidden">
              Channel rules
              <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <ol className="mt-1 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-gray-700 marker:text-gray-500">
              {rules.map((rule) => <li key={rule}>{rule}</li>)}
            </ol>
          </details>
        )}

        <div className="mt-7">
          <PostComposer channel={channel} onPosted={() => setPosted((n) => n + 1)} />
        </div>
      </header>

      <PostStream
        key={posted}
        cacheKey={`channel:${channel._id}`}
        loadPage={loadPage}
        showChannel={false}
        empty={<p className="py-12 text-center text-sm text-gray-600">No posts yet. Yours could be the first.</p>}
      />

      <EditChannelModal
        channel={channel}
        open={editing}
        onOpenChange={setEditing}
        onSaved={handleSaved}
        onDelete={viewer.is_owner ? () => {
          setEditing(false);
          setDeleting(true);
        } : undefined}
      />
      <ConfirmDeleteDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this channel?"
        confirmText={channel.name}
        label="Channel name"
        onDelete={handleDelete}
      >
        Every post, comment and photo in it will be gone for good, for all its members. Posts shared from it also
        disappear from chats.
      </ConfirmDeleteDialog>
    </>
  );
}
