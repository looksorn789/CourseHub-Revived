import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { Loader2, Share2 } from "lucide-react";
import { toast } from "react-toastify";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/Dialog";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/Avatar";
import BookLoader from "../ui/BookLoader";
import { Comment } from "../comments/Comment";
import CommentBox from "../comments/CommentBox";
import CommentService from "../../services/commentService";
import { channelPathFor } from "../../utils/postTransform";
import { getCached, invalidateCached, setCached } from "../../utils/queryCache";
import { useMe } from "../../utils/useMe";
import { PostImageGrid } from "./PostImages";
import ReactionBar from "./ReactionBar";
import SaveButton from "./SaveButton";
import ShareModal from "./ShareModal";
import TagLink from "./TagLink";

/** Changes the comment or reply with this id, wherever it is in the list. */
const updateById = (comments, id, change) =>
  comments.map((c) => (c._id === id ? change(c) : { ...c, replies: (c.replies || []).map((r) => (r._id === id ? change(r) : r)) }));

/** A post on its own, with its comments. onCommentCount(postId, n) keeps the list behind it right. */
export function FullPostModal({ post, isOpen, onClose, currentUserId, onCommentCount }) {
  const navigate = useNavigate();
  const location = useLocation();
  const me = useMe();
  const [shareOpen, setShareOpen] = useState(false);
  const [comments, setComments] = useState([]);
  const [total, setTotal] = useState(post.commentCount || 0);
  const [page, setPage] = useState(0); // the last one loaded
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const scroller = useRef(null);
  const commentsTop = useRef(null);
  const draftKey = `draft:comment:${post.id}`;

  const loadPage = useCallback(
    async (next, isGone = () => false) => {
      setLoading(true);
      setFailed(false);
      try {
        const { data } = await CommentService.getComments(post.id, next);
        if (isGone()) return;
        // Skip what we have: new comments push older ones to the next page.
        setComments((prev) => [...prev, ...data.comments.filter((c) => !prev.some((p) => p._id === c._id))]);
        setTotal(data.total);
        setPage(next);
        setHasMore(next < data.total_pages);
      } catch {
        if (!isGone()) setFailed(true);
      }
      if (!isGone()) setLoading(false);
    },
    [post.id],
  );

  useEffect(() => {
    let gone = false;
    setComments([]);
    loadPage(1, () => gone);
    return () => {
      gone = true;
    };
  }, [loadPage]);

  // Tell the list once the real number is known or changes.
  const report = useRef(onCommentCount);
  report.current = onCommentCount;
  useEffect(() => {
    if (page) report.current?.(post.id, total);
  }, [page, post.id, total]);

  // Says what went wrong, then lets the comment know so it keeps the words.
  const attempt = async (request, problem) => {
    try {
      return (await request).data;
    } catch (error) {
      toast.error(problem);
      throw error;
    }
  };

  const addComment = async (content) => {
    const added = await attempt(CommentService.createComment(post.id, { content }), "Couldn't post your comment. Please try again.");
    setComments((prev) => [added, ...prev]);
    setTotal((n) => n + 1);
    commentsTop.current?.scrollIntoView({ block: "nearest" });
  };
  const addReply = async (parentId, content) => {
    const added = await attempt(CommentService.createReply(parentId, { content }), "Couldn't post your reply. Please try again.");
    setComments((prev) => updateById(prev, parentId, (c) => ({ ...c, replies: [...(c.replies || []), added] })));
  };
  const editComment = async (id, content) => {
    const saved = await attempt(CommentService.updateComment(id, content), "Couldn't save your change. Please try again.");
    setComments((prev) => updateById(prev, id, (c) => ({ ...c, ...saved })));
  };
  const deleteComment = async (id) => {
    await attempt(CommentService.deleteComment(id), "Couldn't delete it. Please try again.");
    if (comments.some((c) => c._id === id)) setTotal((n) => Math.max(0, n - 1));
    setComments((prev) =>
      prev.filter((c) => c._id !== id).map((c) => ({ ...c, replies: (c.replies || []).filter((r) => r._id !== id) })),
    );
  };
  const likeComment = async (id) => {
    const like = await attempt(CommentService.toggleLike(id), "Couldn't save your like. Please try again.");
    setComments((prev) => updateById(prev, id, (c) => ({ ...c, ...like })));
  };

  const openProfile = (username) => {
    if (!username || username === "anonymous") return;
    onClose();
    navigate(`/profile/${username}`);
  };
  const openChannel = () => {
    const path = channelPathFor(post);
    onClose();
    if (path && location.pathname !== path) navigate(path); // just close if we're already there
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        // Start at the post itself, without a ring around the first button.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          scroller.current?.focus();
        }}
        // While replying or editing, Escape only closes that box.
        onEscapeKeyDown={(e) => e.target.closest?.("[data-cancels]") && e.preventDefault()}
        className="flex h-[100dvh] max-w-none flex-col gap-0 overflow-hidden border-0 bg-[var(--sheet)] p-0 shadow-2xl sm:h-auto sm:max-h-[92dvh] sm:max-w-[46rem] sm:rounded-2xl [&>button:last-child]:right-4 [&>button:last-child]:top-4 [&>button:last-child]:rounded-full [&>button:last-child]:p-2.5 [&>button:last-child]:opacity-100 [&>button:last-child]:hover:bg-[color:var(--hover)]"
      >
        <header className="flex shrink-0 items-center gap-3 border-b border-[color:var(--rule)] py-3.5 pl-5 pr-16 sm:pl-10">
          <button type="button" onClick={() => openProfile(post.author.username)} aria-label={`${post.author.name}'s profile`} className="shrink-0 rounded-full">
            <Avatar className="h-10 w-10 bg-green-100">
              <AvatarImage src={post.author.image} alt="" />
              <AvatarFallback>{post.author.name[0]}</AvatarFallback>
            </Avatar>
          </button>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => openProfile(post.author.username)}
              className="block max-w-full truncate text-left text-sm font-semibold text-gray-900 underline-offset-2 hover:text-green-700 hover:underline"
            >
              {post.author.name}
            </button>
            <p className="flex text-xs text-gray-500">
              <button type="button" onClick={openChannel} className="min-w-0 truncate font-medium text-green-700 underline-offset-2 hover:underline">
                {post.author.channel}
              </button>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <time className="shrink-0" dateTime={new Date(post.timestamp).toISOString()}>
                {formatDistanceToNow(new Date(post.timestamp), { addSuffix: true })}
              </time>
            </p>
          </div>
        </header>

        <div ref={scroller} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto px-5 pb-8 pt-6 outline-none sm:px-10 sm:pt-8">
          <DialogTitle className="font-display text-2xl font-semibold leading-tight tracking-tight text-gray-900 [overflow-wrap:anywhere] sm:text-[2rem]">
            {post.title}
          </DialogTitle>
          <DialogDescription className="sr-only">The post and its comments</DialogDescription>
          <p className="mt-4 whitespace-pre-line text-base leading-7 text-gray-700 [overflow-wrap:anywhere] sm:text-[1.0625rem] sm:leading-8">
            {post.content}
          </p>
          <PostImageGrid images={post.images} className="mt-6" />
          {post.tags?.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-x-4 gap-y-1.5">
              {post.tags.map((tag) => (
                <TagLink key={tag} tag={tag} onNavigate={onClose} className="text-sm text-gray-600" />
              ))}
            </div>
          )}

          <div className="-mx-2.5 mt-5 flex items-center justify-between">
            <ReactionBar post={post} />
            <div className="flex items-center">
              <button
                type="button"
                aria-label="Share post"
                onClick={() => setShareOpen(true)}
                className="rounded-full p-2.5 text-gray-600 hover:bg-[color:var(--hover)] hover:text-green-700"
              >
                <Share2 className="h-4 w-4" />
              </button>
              <SaveButton post={post} />
            </div>
          </div>
          <ShareModal post={post} open={shareOpen} onOpenChange={setShareOpen} />

          <section aria-label="Comments" className="mt-5 border-t border-[color:var(--rule)] pt-6">
            <h3 ref={commentsTop} className="scroll-mt-6 font-display text-lg font-semibold text-gray-900">
              {total ? `${total} ${total === 1 ? "comment" : "comments"}` : "Comments"}
            </h3>
            {comments.length > 0 && (
              <ul className="mt-5 space-y-6">
                {comments.map((comment) => (
                  <Comment
                    key={comment._id}
                    comment={comment}
                    currentUserId={currentUserId}
                    onReply={addReply}
                    onEdit={editComment}
                    onDelete={deleteComment}
                    onLike={likeComment}
                    onOpenProfile={openProfile}
                  />
                ))}
              </ul>
            )}
            {loading && page === 0 && <BookLoader className="py-8" />}
            {!loading && !failed && !comments.length && <p className="mt-2 text-sm text-gray-600">Nobody has replied yet. Start the conversation below.</p>}
            {failed && (
              <p role="alert" className="mt-4 text-sm text-gray-700">
                Couldn't load the comments.{" "}
                <button type="button" onClick={() => loadPage(page + 1)} className="font-semibold text-green-800 underline underline-offset-2">
                  Try again
                </button>
              </p>
            )}
            {hasMore && !failed && (
              <button
                type="button"
                disabled={loading}
                onClick={() => loadPage(page + 1)}
                className="mt-6 inline-flex h-10 items-center text-sm font-semibold text-green-800 underline-offset-2 hover:underline disabled:opacity-60"
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Show more comments
              </button>
            )}
          </section>
        </div>

        <footer className="flex shrink-0 items-end gap-3 border-t border-[color:var(--rule)] px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-10">
          <Avatar className="mb-0.5 h-10 w-10 bg-green-100 max-sm:hidden">
            <AvatarImage src={me.avatar} alt="" />
            <AvatarFallback>{me.name?.[0]}</AvatarFallback>
          </Avatar>
          <CommentBox
            label="Write a comment"
            sendLabel="Post comment"
            guide={{ text: "comment-text", send: "comment-send" }}
            start={getCached(draftKey) || ""}
            onType={(text) => (text ? setCached(draftKey, text) : invalidateCached(draftKey))}
            onSend={addComment}
          />
        </footer>
      </DialogContent>
    </Dialog>
  );
}
