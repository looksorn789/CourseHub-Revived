import { Avatar, AvatarFallback, AvatarImage } from "../ui/Avatar";
import { useMe } from "../../utils/useMe";
import { PostImageGrid } from "./PostImages";

const waiting = "text-gray-400";

/** How the post will look in the feed, while it's being written. Same styles as <Post>. */
export default function PostPreview({ title, content, tags, images, channelName }) {
  const me = useMe();
  return (
    <article>
      <div className="flex items-center gap-3">
        <Avatar className="h-10 w-10 bg-green-100">
          <AvatarImage src={me.avatar} alt="" />
          <AvatarFallback>{me.name?.[0]}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-gray-900">{me.name || "You"}</p>
          <p className="truncate text-xs text-gray-500">
            {channelName && <span className="font-medium text-green-700">{channelName} · </span>}
            just now
          </p>
        </div>
      </div>
      <h3 className={`mb-2 mt-4 font-display text-xl font-semibold leading-snug ${title ? "text-gray-900" : waiting}`}>
        {title || "Your title"}
      </h3>
      <p className={`whitespace-pre-line text-[0.9375rem] leading-relaxed ${content ? "text-gray-700" : waiting}`}>
        {content || "Your words appear here as you write."}
      </p>
      {/* Only a picture of the post: its photos don't open. */}
      <div inert="">
        <PostImageGrid images={images} className="mt-4" />
      </div>
      {tags.length > 0 && (
        <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-gray-600">
          {tags.map((tag) => (
            <span key={tag}># {tag}</span>
          ))}
        </p>
      )}
    </article>
  );
}
