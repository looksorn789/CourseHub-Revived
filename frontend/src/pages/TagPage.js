import { useCallback, useState } from "react";
import { useParams } from "react-router-dom";
import { MainLayout } from "../components/layout/MainLayout";
import PostStream, { PER_PAGE } from "../components/posts/PostStream";
import PostService from "../services/postService";

/** /tags/:tag - every post (you can see) with this tag. */
function TagPage() {
  const { tag } = useParams();
  const [total, setTotal] = useState(null);
  const loadPage = useCallback(
    async (page) => (await PostService.getTagPosts(tag, page, PER_PAGE)).data,
    [tag],
  );

  const header = (
    <div data-guide="tag-posts" className="mb-6 pt-2">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-green-900 [overflow-wrap:anywhere] sm:text-4xl"># {tag}</h1>
      {total > 0 && <p className="mt-2 text-gray-700">{total.toLocaleString()} {total === 1 ? "post" : "posts"} with this tag</p>}
    </div>
  );

  return (
    <MainLayout>
      {/* key: start fresh when the tag changes */}
      <PostStream
        key={tag}
        cacheKey={`tag:${tag.toLowerCase()}`}
        loadPage={loadPage}
        onTotal={setTotal}
        header={header}
        empty={
          <p className="border-t border-[color:var(--rule)] pt-6 text-gray-700">
            No posts with this tag yet. Add it to a post of yours to start it.
          </p>
        }
      />
    </MainLayout>
  );
}

export default TagPage;
