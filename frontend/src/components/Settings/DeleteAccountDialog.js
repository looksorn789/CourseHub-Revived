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

  const handleDelete = async () => {
    await deleteAccount(email);
    clearSession();
    toast.success("Your account has been deleted.");
    navigate("/");
  };

  return (
    <Section title="Delete account">
      <div className={ROW}>
        <p className="min-w-0 text-sm text-gray-600">This permanently deletes your account and everything in it. It can't be undone.</p>
        <Button
          variant="outline"
          disabled={!email}
          onClick={() => setOpen(true)}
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
      >
        Your profile, posts, comments, photos, friends and one-to-one chats will be gone for good, along with your
        messages in groups. Channels you own pass to another member, or are deleted if nobody else is in them.
      </ConfirmDeleteDialog>
    </Section>
  );
}
