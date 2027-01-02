import { useCallback } from "react";
import { Bookmark } from "lucide-react";
import { MainLayout } from "../components/layout/MainLayout";
import PostStream, { PER_PAGE } from "../components/posts/PostStream";
import PostService from "../services/postService";

/** /saved - posts the user bookmarked, most recently saved first. */
function SavedPostsPage() {
  const loadPage = useCallback(async (page) => (await PostService.getSavedPosts(page, PER_PAGE)).data, []);

  return (
    <MainLayout>
      <PostStream
        cacheKey="saved"
        loadPage={loadPage}
        header={
          <div data-guide="saved-posts" className="mb-6 pt-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-green-900 [overflow-wrap:anywhere] sm:text-4xl">Saved Posts</h1>
            <p className="mt-2 text-gray-700">Posts to come back to. Only you can see this page.</p>
          </div>
        }
        empty={
          <p className="border-t border-[color:var(--rule)] pt-6 text-gray-700">
            Nothing saved yet. Press <Bookmark className="inline h-4 w-4 align-text-bottom" aria-label="the bookmark" /> on any post to keep it here.
          </p>
        }
      />
    </MainLayout>
  );
}

export default SavedPostsPage;
