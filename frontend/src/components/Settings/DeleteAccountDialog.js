import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { Trash2 } from "lucide-react";
import Button from "../ui/Button";
import ConfirmDeleteDialog from "../ui/ConfirmDeleteDialog";
import { deleteAccount } from "../../services/authService";
import { clearSession } from "../../utils/signOut";
import Section, { ROW, ROW_BUTTON } from "./Section";

/** "Delete account" section; you type your own email to confirm. */
export default function DeleteAccountDialog({ email }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [deleteContent, setDeleteContent] = useState(false);

  const handleDelete = async () => {
    await deleteAccount(email, deleteContent);
    clearSession();
    toast.success("Your account has been deleted.");
    navigate("/");
  };

  return (
    <Section title="Delete account">
      <div className={ROW}>
        <p className="min-w-0 text-sm text-gray-600">Your profile becomes an empty "Deleted user" page. This can't be undone.</p>
        <Button
          variant="outline"
          disabled={!email}
          onClick={() => {
            setDeleteContent(false);
            setOpen(true);
          }}
          className={`${ROW_BUTTON} !border-red-300 !text-red-600 hover:!bg-red-50`}
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Delete account
        </Button>
      </div>
      <ConfirmDeleteDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete your account?"
        confirmText={email}
        label="Your email"
        onDelete={handleDelete}
        options={
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[color:var(--rule-strong)] p-3 text-sm font-medium text-gray-900">
            <input
              type="checkbox"
              checked={deleteContent}
              onChange={(e) => setDeleteContent(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-green-700"
            />
            Also delete my posts, comments and messages
          </label>
        }
      >
        <span className="mb-2 block">
          <b className="font-semibold text-gray-900">Deleted:</b> your name, picture, email, password, friends, saved posts and
          CourseAi chats{deleteContent && ", and all your posts, comments and messages"}.
        </span>
        <span className="mb-3 block">
          <b className="font-semibold text-gray-900">Stays:</b>{" "}
          {deleteContent
            ? "channels you own that still have members or posts by others."
            : "your posts, comments and messages, shown as written by \u201cDeleted user\u201d, and the channels you own."}{" "}
          Another member takes over your channels, or the next person to join. Private channels with nobody else in them are deleted.
        </span>
      </ConfirmDeleteDialog>
    </Section>
  );
}
