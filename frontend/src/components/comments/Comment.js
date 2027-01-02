import { useState } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { Edit2, Heart, MoreHorizontal, Trash2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/Avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/DropdownMenu";
import { avatarDataUrl } from "../../utils/avatarUtils";
import CommentBox from "./CommentBox";

const SHOWN_REPLIES = 2; // longer threads start folded

/**
 * A comment with its replies. onReply(parentId, text), onEdit(id, text) and
 * onDelete(id) throw when they fail. `parentId` is set on replies.
 */
export function Comment({ comment, parentId = null, currentUserId, onReply, onEdit, onDelete, onLike, onOpenProfile }) {
  const [editing, setEditing] = useState(false);
  const [replying, setReplying] = useState(false);
  const [deleting, setDeleting] = useState(false); // asking "are you sure?"
  const [busy, setBusy] = useState(false);
  const replies = comment.replies || [];
  const [showReplies, setShowReplies] = useState(replies.length <= SHOWN_REPLIES);

  const { username = "", profile = {} } = comment.user_info || {};
  const name = `${profile?.first_name || ""} ${profile?.last_name || ""}`.trim() || username || "Someone";
  const small = "inline-flex h-8 items-center gap-1.5 text-xs font-medium disabled:opacity-50";

  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch {
      // The parent said what went wrong.
    }
    setBusy(false);
  };

  return (
    <li className="flex gap-3">
      <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => onOpenProfile(username)} className="h-fit shrink-0 rounded-full">
        <Avatar className={`bg-green-100 ${parentId ? "h-7 w-7" : "h-9 w-9"}`}>
          <AvatarImage src={avatarDataUrl(profile?.avatar_config, username)} alt="" />
          <AvatarFallback>{name[0]}</AvatarFallback>
        </Avatar>
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex min-h-7 items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-sm">
            <button
              type="button"
              onClick={() => onOpenProfile(username)}
              className="font-semibold text-gray-900 underline-offset-2 hover:text-green-700 hover:underline"
            >
              {name}
            </button>
            <span className="ml-2 text-xs text-gray-500">
              {formatDistanceToNowStrict(new Date(comment.created_at), { addSuffix: true })}
              {comment.metadata?.edited && " · edited"}
            </span>
          </p>
          {currentUserId === comment.user_id && !editing && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label="Comment options" className="-my-1 rounded-full p-2 text-gray-500 hover:bg-[color:var(--hover)]">
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
              {/* Focus goes to the edit box, not back to this button. */}
              <DropdownMenuContent align="end" className="w-32" onCloseAutoFocus={(e) => e.preventDefault()}>
                <DropdownMenuItem onClick={() => setEditing(true)} className="cursor-pointer">
                  <Edit2 className="mr-2 h-4 w-4" />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setDeleting(true)} className="cursor-pointer text-red-600">
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {editing ? (
          <div className="mt-1">
            <CommentBox
              label="Edit your comment"
              sendLabel="Save"
              start={comment.content}
              onCancel={() => setEditing(false)}
              onSend={async (text) => {
                await onEdit(comment._id, text);
                setEditing(false);
              }}
            />
          </div>
        ) : (
          <p className="whitespace-pre-line text-[0.9375rem] leading-relaxed text-gray-700 [overflow-wrap:anywhere]">{comment.content}</p>
        )}

        {deleting ? (
          <div role="alert" className="flex flex-wrap items-center gap-x-4 text-xs">
            <span className="text-gray-700">Delete this {parentId ? "reply" : replies.length ? "comment and its replies" : "comment"}?</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => onDelete(comment._id)).then(() => setDeleting(false))}
              className={`${small} text-red-600 hover:underline`}
            >
              Delete
            </button>
            <button type="button" autoFocus disabled={busy} onClick={() => setDeleting(false)} className={`${small} text-gray-600 hover:underline`}>
              Keep it
            </button>
          </div>
        ) : (
          !editing && (
            <div className="flex items-center gap-5">
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => onLike(comment._id))}
                aria-label={comment.liked ? "Unlike comment" : "Like comment"}
                aria-pressed={Boolean(comment.liked)}
                className={`${small} ${comment.liked ? "text-red-600" : "text-gray-600 hover:text-green-800"}`}
              >
                <Heart className={`h-4 w-4 ${comment.liked ? "fill-current" : ""}`} />
                {comment.likes > 0 ? comment.likes : "Like"}
              </button>
              <button
                type="button"
                onClick={() => setReplying(true)}
                data-guide="comment-reply"
                className={`${small} text-gray-600 hover:text-green-800`}
              >
                Reply
              </button>
            </div>
          )
        )}

        {replying && (
          <div className="mt-1">
            <CommentBox
              label={`Reply to ${name}`}
              sendLabel="Send reply"
              start={`@${username} `}
              onCancel={() => setReplying(false)}
              onSend={async (text) => {
                await onReply(parentId || comment._id, text);
                setReplying(false);
                setShowReplies(true);
              }}
            />
          </div>
        )}

        {replies.length > 0 && !showReplies && (
          <button type="button" onClick={() => setShowReplies(true)} className={`${small} text-green-800 underline-offset-2 hover:underline`}>
            Show {replies.length} {replies.length === 1 ? "reply" : "replies"}
          </button>
        )}
        {replies.length > 0 && showReplies && (
          <ul className="mt-2 space-y-4 border-l-2 border-[color:var(--rule)] pl-4">
            {replies.map((reply) => (
              <Comment
                key={reply._id}
                comment={reply}
                parentId={comment._id}
                currentUserId={currentUserId}
                onReply={onReply}
                onEdit={onEdit}
                onDelete={onDelete}
                onLike={onLike}
                onOpenProfile={onOpenProfile}
              />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}
