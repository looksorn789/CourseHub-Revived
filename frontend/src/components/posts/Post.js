import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import {
  MessageCircle,
  Share2,
  MoreHorizontal,
  Edit,
  Trash2,
  Flag,
  UserX,
} from "lucide-react";
import { toast } from "react-toastify";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/Avatar";
import Button from "../ui/Button";
import { motion } from "framer-motion";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/DropdownMenu";
import { PostImageGrid } from "./PostImages";
import { channelPathFor } from "../../utils/postTransform";
import TagLink from "./TagLink";
import ShareModal from "./ShareModal";
import { PostModal } from "./PostModal";
import { DeletePostConfirmation } from "./DeletePostConfirmation";
import ReactionBar from "./ReactionBar";
import SaveButton from "./SaveButton";
import ReportDialog from "./ReportDialog";
import BlockUserDialog from "../ui/BlockUserDialog";

export function Post({
  post,
  onClick,
  showChannel = true,
  onEdit,
  onDelete,
  onAuthorBlocked,
  currentUserId,
}) {
  const navigate = useNavigate();
  const [isExpanded, setIsExpanded] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const text = useRef(null);
  const [isCut, setIsCut] = useState(false);
  const isAuthor = currentUserId === post.author.id;
  // Stable object so the edit dialog doesn't reset (and drop picked photos)
  // whenever this card re-renders.
  const editInitialData = useMemo(
    () => ({
      type: post.type,
      title: post.title,
      content: post.content,
      tags: post.tags,
      images: post.images || [],
    }),
    [post.type, post.title, post.content, post.tags, post.images],
  );


  // Offer "Read more" only when some of the text is really hidden.
  useLayoutEffect(() => {
    if (!isExpanded) setIsCut(text.current.scrollHeight > text.current.clientHeight + 1);
  }, [post.content, isExpanded]);

  const handleEdit = (e) => {
    e.stopPropagation();
    setIsEditMode(true);
  };

  const handleEditComplete = async (updatedData) => {
    try {
      await onEdit(post.id, updatedData);
      setIsEditMode(false);
    } catch (error) {
      console.error("Error updating post:", error);
      toast.error("Failed to update post");
    }
  };

  const handleDelete = async () => {
    try {
      if (!post.id) {
        toast.error("Cannot delete post: Missing post ID");
        return;
      }

      await onDelete(post.id);
    } catch (error) {
      toast.error(error.message || "Failed to delete post");
    }
  };

  // Author avatar/name -> their profile.
  const openAuthor = (e) => {
    e.stopPropagation();
    if (post.author.username && post.author.username !== "anonymous") {
      navigate(`/profile/${post.author.username}`);
    }
  };

  const handleChannelClick = (e) => {
    e.stopPropagation();
    const path = channelPathFor(post);
    if (path) navigate(path);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
      className="w-full border-b border-[color:var(--rule)] last:border-b-0"
    >
      <article className="cursor-pointer px-4 py-6 sm:px-8 sm:py-7" onClick={onClick}>
        <div className="flex items-center justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={openAuthor}
              aria-label={`${post.author.name}'s profile`}
              className="shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500"
            >
              <Avatar className="h-10 w-10 bg-green-100">
                <AvatarImage src={post.author.image} alt="" />
                <AvatarFallback>{post.author.name[0]}</AvatarFallback>
              </Avatar>
            </button>
            <div className="min-w-0">
              <button
                type="button"
                onClick={openAuthor}
                className="block text-left text-sm font-semibold text-gray-900 hover:text-green-700 hover:underline underline-offset-2"
              >
                {post.author.name}
              </button>
              <div className="flex flex-wrap items-center text-xs text-gray-500">
                {showChannel && (
                  <>
                    <button
                      type="button"
                      onClick={handleChannelClick}
                      className="min-w-0 max-w-[12rem] truncate text-left font-medium text-green-700 hover:underline underline-offset-2"
                    >
                      {post.author.channel}
                    </button>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                  </>
                )}
                <span className="whitespace-nowrap">
                  {formatDistanceToNow(new Date(post.timestamp), {
                    addSuffix: true,
                  })}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="rounded-full"
                  data-guide={isAuthor ? "post-own-menu" : "post-menu"}
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="sr-only">Open menu</span>
                  <MoreHorizontal className="h-5 w-5 text-gray-500" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                {isAuthor ? (
                  <>
                    <DropdownMenuItem
                      onClick={handleEdit}
                      data-guide="post-edit"
                      className="flex items-center text-green-600 hover:text-green-700 hover:bg-green-50 cursor-pointer"
                    >
                      <Edit className="h-4 w-4 mr-2" />
                      Edit Post
                    </DropdownMenuItem>
                    <div
                      data-guide="post-delete"
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center text-red-600 hover:text-red-700 hover:bg-red-50 cursor-pointer w-full px-2 py-1.5"
                    >
                      <DeletePostConfirmation
                        onConfirm={handleDelete}
                        postTitle={post.title}
                        trigger={
                          <div className="flex items-center w-full">
                            <Trash2 className="h-4 w-4 mr-2" />
                            <span className="text-sm">Delete Post</span>
                          </div>
                        }
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <DropdownMenuItem
                      onClick={(e) => {
                        e.stopPropagation();
                        setReportOpen(true);
                      }}
                      data-guide="post-report"
                      className="flex items-center text-red-600 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Flag className="h-4 w-4 mr-2" />
                      Report
                    </DropdownMenuItem>
                    {post.author.id && (
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          setBlockOpen(true);
                        }}
                        data-guide="post-block"
                        className="flex items-center text-gray-600 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                      >
                        <UserX className="h-4 w-4 mr-2" />
                        Block User
                      </DropdownMenuItem>
                    )}
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <div className="mt-4">
          <h2 className="mb-2 font-display text-xl font-semibold leading-snug text-gray-900 transition-colors hover:text-green-800 sm:text-[1.375rem]">
            {post.title}
          </h2>
          <p
            ref={text}
            className={`whitespace-pre-line text-[0.9375rem] leading-relaxed text-gray-700 ${!isExpanded ? "line-clamp-3" : ""}`}
          >
            {post.content}
          </p>
          {(isCut || isExpanded) && (
            <button
              type="button"
              aria-expanded={isExpanded}
              className="mt-1 text-sm font-semibold text-green-700 underline-offset-2 hover:underline"
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded(!isExpanded);
              }}
            >
              {isExpanded ? "Show less" : "Read more"}
            </button>
          )}
          <PostImageGrid images={post.images} className="mt-4" />
          {post.tags && post.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5">
              {post.tags.map((tag, index) => (
                <TagLink
                  key={index}
                  tag={tag}
                  className="text-sm text-gray-600"
                />
              ))}
            </div>
          )}
        </div>
        <div className="-mx-2.5 mt-4 flex flex-wrap items-center justify-between">
          <div className="flex items-center space-x-2 sm:space-x-4">
            <ReactionBar post={post} />
            <Button
              variant="ghost"
              size="sm"
              className="h-auto rounded-full px-2.5 py-1 text-gray-600 hover:bg-[color:var(--hover)] hover:text-green-700"
              onClick={(e) => {
                e.stopPropagation();
                onClick && onClick();
              }}
              data-guide="post-comments"
            >
              <MessageCircle className="mr-1 h-4 w-4" />
              <span className="text-xs">{post.comments.length || "Comment"}</span>
              {post.comments.length > 0 && <span className="sr-only">comments</span>}
            </Button>
          </div>
          <div className="flex items-center space-x-2">
            <Button
              variant="ghost"
              size="sm"
              className="text-gray-600 hover:text-green-600 transition-colors duration-200"
              aria-label="Share post"
              data-guide="post-share"
              onClick={(e) => {
                e.stopPropagation();
                setShareOpen(true);
              }}
            >
              <Share2 className="h-4 w-4" />
            </Button>
            <SaveButton post={post} />
          </div>
        </div>
      </article>
      {/* Outside the article so clicks in the dialog don't open the post. */}
      <ShareModal post={post} open={shareOpen} onOpenChange={setShareOpen} />
      <ReportDialog postId={post.id} open={reportOpen} onOpenChange={setReportOpen} />
      <BlockUserDialog
        userId={post.author.id}
        name={post.author.name}
        open={blockOpen}
        onOpenChange={setBlockOpen}
        onBlocked={() => onAuthorBlocked?.(post.author.id)}
      />
      <PostModal
        isOpen={isEditMode}
        onClose={() => setIsEditMode(false)}
        onSubmit={handleEditComplete}
        initialData={editInitialData}
        channel={{ name: post.author.channel }}
      />
    </motion.div>
  );
}
