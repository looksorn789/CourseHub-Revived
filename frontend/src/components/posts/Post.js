import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import {
  MessageCircle,
  Share2,
  MoreHorizontal,
  Hash,
  Edit,
  Trash2,
  Flag,
  UserX,
} from "lucide-react";
import { toast } from "react-toastify";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/Avatar";
import { Card, CardFooter, CardHeader } from "../ui/Card";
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
  showChannelHash = true,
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
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="w-full"
    >
      <Card
        className="mb-6 bg-gradient-to-br from-white via-green-50 to-blue-50 shadow-md hover:shadow-lg transition-all duration-300 rounded-xl overflow-hidden border-none cursor-pointer"
        onClick={onClick}
      >
        <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4 pb-3 sm:px-6">
          <div className="flex min-w-0 items-center space-x-3 sm:space-x-4">
            <button
              type="button"
              onClick={openAuthor}
              aria-label={`${post.author.name}'s profile`}
              className="shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500"
            >
              <div className="p-0.5 rounded-full bg-gradient-to-r from-green-400 to-green-600">
                <Avatar className="h-10 w-10 border-2 border-white">
                  <AvatarImage src={post.author.image} alt={post.author.name} />
                  <AvatarFallback>{post.author.name[0]}</AvatarFallback>
                </Avatar>
              </div>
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
                {showChannelHash && <Hash className="h-3 w-3 mr-1" />}
                <button
                  onClick={handleChannelClick}
                  className="min-w-0 max-w-[12rem] truncate text-left hover:text-green-600 transition-colors duration-200"
                >
                  {post.author.channel}
                </button>
                <span className="mx-1">•</span>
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
        </CardHeader>
        <div className="px-4 py-2 sm:px-6">
          <h2 className="text-lg font-semibold text-gray-900 leading-tight mb-2 transition-colors duration-200 hover:text-green-600">
            {post.title}
          </h2>
          <p
            className={`text-sm text-gray-700 ${!isExpanded ? "line-clamp-3" : ""}`}
          >
            {post.content}
          </p>
          <PostImageGrid images={post.images} className="mt-3" />
          {post.content.length > 150 && (
            <Button
              variant="link"
              className="p-0 h-auto text-sm text-green-600 hover:text-green-700"
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded(!isExpanded);
              }}
            >
              {isExpanded ? "See less" : "See more"}
            </Button>
          )}
          {post.tags && post.tags.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {post.tags.map((tag, index) => (
                <TagLink
                  key={index}
                  tag={tag}
                  className="px-2 py-1 text-xs font-medium bg-green-100 text-green-800 rounded-full hover:bg-green-200"
                />
              ))}
            </div>
          )}
        </div>
        <CardFooter className="flex flex-wrap justify-between items-center pt-2 px-4 pb-4 sm:px-6">
          <div className="flex items-center space-x-2 sm:space-x-4">
            <ReactionBar post={post} />
            <Button
              variant="ghost"
              size="sm"
              className="p-0 h-auto text-gray-600 hover:text-green-600 transition-colors duration-200"
              onClick={(e) => {
                e.stopPropagation();
                onClick && onClick();
              }}
              data-guide="post-comments"
            >
              <MessageCircle className="mr-1 h-4 w-4" />
              <span className="text-xs">{post.comments.length}</span>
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
        </CardFooter>
      </Card>
      {/* Outside the Card so clicks in the dialog don't open the post. */}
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
      />
    </motion.div>
  );
}
