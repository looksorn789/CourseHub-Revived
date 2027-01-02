import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { Loader2 } from "lucide-react";
import { toast } from "react-toastify";
import BookLoader from "../ui/BookLoader";
import { Post } from "./Post";
import { FullPostModal } from "./FullPostModal";
import { applyPostImageChanges } from "./PostImages";
import PostService from "../../services/postService";
import { getUserProfile } from "../../services/profileService";
import { transformPost } from "../../utils/postTransform";
import { getCached, invalidateCached, setCached } from "../../utils/queryCache";

const PER_PAGE = 20;
export { PER_PAGE };

/**
 * A paginated list of post cards with the full post view, edit/delete for
 * the author and "Load more". `loadPage(page)` returns the API's
 * { posts, page, total_pages }. Pass sheet={false} when it's already on a card.
 */
export default function PostStream({ loadPage: fetchPage, empty = null, header = null, onTotal, cacheKey = null, sheet = true, showChannel = true }) {
  // With a cacheKey, start from the cached first page (instant), then refresh.
  const storeKey = cacheKey ? `posts:${cacheKey}` : null;
  const [cached] = useState(() => (storeKey ? getCached(storeKey) : undefined));
  const [posts, setPosts] = useState(cached?.posts || []);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(Boolean(cached?.hasMore));
  const [loading, setLoading] = useState(!cached);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [currentUserId, setCurrentUserId] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}").user_id || null;
    } catch {
      return null;
    }
  });
  const [selectedPost, setSelectedPost] = useState(null);
  // ?post=<id> (shared links) opens that post once the list has loaded.
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedPostId = searchParams.get("post");

  const loadPage = useCallback(async (pageNumber) => {
    const data = (await fetchPage(pageNumber)) || {};
    onTotal?.(data.total || 0);
    const transformed = await Promise.all((data.posts || []).map((p) => transformPost(p)));
    return {
      posts: transformed,
      hasMore: (data.page || 1) < (data.total_pages || 1),
      total: data.total || 0,
    };
  }, [fetchPage, onTotal]);

  useEffect(() => {
    if (cached && onTotal) onTotal(cached.total ?? cached.posts.length);
  }, [cached, onTotal]);

  // Keep the cached first page in step with local edits/deletes.
  const saveFirstPage = useCallback(
    (nextPosts, nextHasMore, total) => {
      if (storeKey) setCached(storeKey, { posts: nextPosts.slice(0, PER_PAGE), hasMore: nextHasMore, total });
    },
    [storeKey],
  );

  useEffect(() => {
    let cancelled = false;
    getUserProfile().then(({ data }) => {
      if (!cancelled && data?._id) setCurrentUserId(data._id);
    });
    loadPage(1)
      .then((result) => {
        if (cancelled) return;
        setPosts(result.posts);
        setHasMore(result.hasMore);
        setPage(1);
        saveFirstPage(result.posts, result.hasMore, result.total);
      })
      .catch((err) => !cancelled && setError(err.message || "Couldn't load your feed."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [loadPage, saveFirstPage]);

  useEffect(() => {
    if (!linkedPostId || loading) return undefined;
    let cancelled = false;
    (async () => {
      let post = posts.find((p) => p.id === linkedPostId);
      if (!post) {
        try {
          const res = await PostService.getPost(linkedPostId);
          if (res?.data) post = await transformPost(res.data);
        } catch {
          toast.error("That post is no longer available.");
        }
      }
      if (cancelled) return;
      if (post) setSelectedPost(post);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("post");
        return next;
      }, { replace: true });
    })();
    return () => {
      cancelled = true;
    };
  }, [linkedPostId, loading, posts, setSearchParams]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const next = page + 1;
      const result = await loadPage(next);
      setPosts((prev) => [...prev, ...result.posts.filter((p) => !prev.some((q) => q.id === p.id))]);
      setHasMore(result.hasMore);
      setPage(next);
    } catch (err) {
      toast.error(err.message || "Couldn't load more posts.");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleEditPost = async (postId, updatedData) => {
    const response = await PostService.updatePost(postId, updatedData);
    if (!response.success) throw new Error(response.details || "Failed to update post");
    const updated = response.data;
    const { images, errors } = await applyPostImageChanges(postId, updatedData.imageChanges);
    if (images) updated.images = images;
    errors.forEach((msg) => toast.error(`Photo change failed: ${msg}`));
    invalidateCached("posts:");
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, ...updatedFields(updated), images: updated.images || p.images } : p)),
    );
  };

  const handleDeletePost = async (postId) => {
    const response = await PostService.deletePost(postId);
    if (!response.success) throw new Error(response.error || "Failed to delete post");
    setPosts((prev) => {
      const next = prev.filter((p) => p.id !== postId);
      saveFirstPage(next, hasMore);
      return next;
    });
    invalidateCached("posts:");
    toast.success("Post deleted");
  };

  const setCommentCount = (postId, commentCount) =>
    setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, commentCount } : p)));

  const handleAuthorBlocked = (authorId) => setPosts((prev) => prev.filter((p) => p.author.id !== authorId));

  if (loading) {
    return (
      <div className="px-4 py-6 sm:py-8">
        {header}
        <BookLoader />
      </div>
    );
  }
  if (error) {
    return <p className="px-4 py-16 text-center text-sm text-red-600">{error}</p>;
  }
  if (!posts.length) {
    return (
      <div className="w-full px-4 py-6 sm:py-8">
        {header}
        {empty}
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-6 sm:py-8">
      {header}
      <div className={sheet ? "sheet" : "-mx-4"}>
        <AnimatePresence>
          {posts.map((post) => (
            <Post
              key={post.id}
              post={post}
              onClick={() => setSelectedPost(post)}
              onEdit={handleEditPost}
              onDelete={handleDeletePost}
              onAuthorBlocked={handleAuthorBlocked}
              currentUserId={currentUserId}
              showChannel={showChannel}
            />
          ))}
        </AnimatePresence>
      </div>

      {hasMore && (
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="inline-flex items-center rounded-xl border border-[color:var(--rule-strong)] px-5 py-2 text-sm font-medium text-green-800 hover:bg-[color:var(--hover)] disabled:opacity-60"
          >
            {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Load more posts
          </button>
        </div>
      )}

      <AnimatePresence>
        {selectedPost && (
          <FullPostModal
            post={selectedPost}
            isOpen={!!selectedPost}
            onClose={() => setSelectedPost(null)}
            currentUserId={currentUserId}
            onCommentCount={setCommentCount}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// Fields an edit can change (author/forum info stays as loaded).
function updatedFields(post) {
  return {
    title: post.title,
    content: post.content,
    tags: post.tags || [],
    type: post.type,
  };
}
