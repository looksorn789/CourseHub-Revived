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
          <div data-guide="saved-posts" className="mb-6 flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-100 text-green-700">
              <Bookmark className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Saved Posts</h1>
              <p className="text-sm text-gray-500">Only you can see these.</p>
            </div>
          </div>
        }
        empty={
          <div className="rounded-2xl border border-dashed border-green-200 bg-green-50/50 px-6 py-12 text-center">
            <p className="font-semibold text-gray-800">Nothing saved yet</p>
            <p className="mt-1 text-sm text-gray-500">
              Tap the <Bookmark className="inline h-4 w-4 align-text-bottom" aria-label="bookmark" /> on any post to keep it here.
            </p>
          </div>
        }
      />
    </MainLayout>
  );
}

export default SavedPostsPage;
