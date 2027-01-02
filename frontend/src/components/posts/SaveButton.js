import { useEffect, useState } from "react";
import { Bookmark } from "lucide-react";
import { toast } from "react-toastify";
import Button from "../ui/Button";
import PostService from "../../services/postService";
import { invalidateCached } from "../../utils/queryCache";
import { cn } from "../../lib/utils";
import { myId } from "../chat/chatHelpers";

// What was saved/unsaved since the page loaded, so the card, the full post and
// cached lists all agree. Keyed by user too, in case the account changes.
const changes = new Map();
const EVENT = "coursehub:post-saved";
const keyOf = (postId) => `${myId()}:${postId}`;
const isSavedNow = (post) => changes.get(keyOf(post.id)) ?? Boolean(post.isSaved);

/** Bookmark toggle; saved posts are listed on /saved. */
export default function SaveButton({ post, className, iconClassName = "h-4 w-4" }) {
  const [saved, setSaved] = useState(() => isSavedNow(post));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sync = () => setSaved(isSavedNow(post));
    sync();
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, [post]);

  const apply = (value) => {
    changes.set(keyOf(post.id), value);
    window.dispatchEvent(new Event(EVENT));
  };

  const toggle = async (e) => {
    e.stopPropagation();
    if (busy) return;
    const next = !saved;
    setBusy(true);
    apply(next); // show it right away, undo if the server says no
    try {
      await (next ? PostService.savePost(post.id) : PostService.unsavePost(post.id));
      invalidateCached("posts:saved");
      toast.success(next ? "Added to Saved Posts" : "Removed from Saved Posts");
    } catch {
      apply(!next);
      toast.error(next ? "Couldn't save this post." : "Couldn't remove this post.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={saved ? "Remove from saved posts" : "Save post"}
      aria-pressed={saved}
      data-guide="post-save"
      onClick={toggle}
      className={cn("rounded-full transition-colors duration-200 hover:text-green-600", saved ? "text-green-600" : "text-gray-600", className)}
    >
      <Bookmark className={cn(iconClassName, saved && "fill-current")} />
    </Button>
  );
}
