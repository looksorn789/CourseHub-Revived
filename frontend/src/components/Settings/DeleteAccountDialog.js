import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { Trash2 } from "lucide-react";
import Button from "../ui/Button";
import ConfirmDeleteDialog from "../ui/ConfirmDeleteDialog";
import { deleteAccount } from "../../services/authService";
import { clearSession } from "../../utils/signOut";

/** "Delete Account" card; you type your own email to confirm. */
export default function DeleteAccountDialog({ email }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const handleDelete = async () => {
    await deleteAccount(email);
    clearSession();
    toast.success("Your account has been deleted.");
    navigate("/");
  };

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-red-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-semibold text-gray-900">Delete account</h2>
        <p className="text-sm text-gray-500">This permanently deletes your account and everything in it. It can't be undone.</p>
      </div>
      <Button
        variant="outline"
        disabled={!email}
        onClick={() => setOpen(true)}
        className="shrink-0 border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700"
      >
        <Trash2 className="mr-2 h-4 w-4" />
        Delete Account
      </Button>
      <ConfirmDeleteDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete your account?"
        confirmText={email}
        label="Your email"
        onDelete={handleDelete}
      >
        Your profile, posts, comments, photos, friends and one-to-one chats will be gone for good, along with your
        messages in groups. Channels you own pass to another member, or are deleted if nobody else is in them.
      </ConfirmDeleteDialog>
    </section>
  );
}
