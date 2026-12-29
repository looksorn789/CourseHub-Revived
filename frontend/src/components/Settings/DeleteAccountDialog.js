import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { Loader2, Trash2 } from "lucide-react";
import Button from "../ui/Button";
import Input from "../ui/Input";
import Label from "../ui/Label";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/Dialog";
import { deleteAccount } from "../../services/authService";
import { clearSession } from "../../utils/signOut";

/** "Delete Account" card; you type your own email to confirm. */
export default function DeleteAccountDialog({ email }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const matches = Boolean(email) && typed.trim().toLowerCase() === email.toLowerCase();

  const onOpenChange = (next) => {
    if (deleting) return;
    setOpen(next);
    setTyped("");
    setError("");
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!matches) return;
    setDeleting(true);
    setError("");
    try {
      await deleteAccount(email);
      clearSession();
      toast.success("Your account has been deleted.");
      navigate("/");
    } catch (err) {
      setError(err.message || "Couldn't delete your account. Please try again.");
      setDeleting(false);
    }
  };

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-red-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-semibold text-gray-900">Delete account</h2>
        <p className="text-sm text-gray-500">This permanently deletes your account and everything in it. It can't be undone.</p>
      </div>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger asChild>
          <Button variant="outline" disabled={!email} className="shrink-0 border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700">
            <Trash2 className="mr-2 h-4 w-4" />
            Delete Account
          </Button>
        </DialogTrigger>
        <DialogContent className="w-[calc(100vw-2rem)] rounded-3xl bg-white sm:max-w-md sm:rounded-3xl">
          <DialogTitle className="text-xl font-bold text-gray-900">Delete your account?</DialogTitle>
          <DialogDescription className="text-sm text-gray-600 [overflow-wrap:anywhere]">
            Your profile, posts, comments, photos, friends and one-to-one chats will be gone for good, along with
            your messages in groups. Channels you own pass to another member, or are deleted if nobody else is in
            them. To confirm, type <span className="font-semibold text-gray-900">{email}</span> below.
          </DialogDescription>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label htmlFor="delete-email">Your email</Label>
              <Input
                id="delete-email"
                type="email"
                autoComplete="off"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="mt-1 h-11"
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={deleting}
                onClick={() => onOpenChange(false)}
                className="h-12 flex-1 rounded-full text-base"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!matches || deleting}
                className="h-12 flex-1 rounded-full bg-red-600 text-base text-white hover:bg-red-700"
              >
                {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Delete
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
