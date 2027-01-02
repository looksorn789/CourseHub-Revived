import { useState } from "react";
import { Loader2 } from "lucide-react";
import Button from "./Button";
import Input from "./Input";
import Label from "./Label";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./Dialog";

/**
 * For deletions that can't be undone: you type `confirmText` to confirm.
 *
 * @param {ReactNode} options - choices, shown above the field you type in.
 * @param {() => Promise<void>} onDelete - throws to keep the dialog open with its message.
 */
export default function ConfirmDeleteDialog({ open, onOpenChange, title, children, options, confirmText, label, onDelete }) {
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const matches = Boolean(confirmText) && typed.trim().toLowerCase() === confirmText.trim().toLowerCase();

  const change = (next) => {
    if (deleting) return;
    setTyped("");
    setError("");
    onOpenChange(next);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!matches || deleting) return;
    setDeleting(true);
    setError("");
    try {
      await onDelete();
    } catch (err) {
      setError(err.message || "Couldn't delete this. Please try again.");
      setDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="w-[calc(100vw-2rem)] rounded-3xl bg-white sm:max-w-md sm:rounded-3xl">
        <DialogTitle className="text-xl font-bold text-gray-900">{title}</DialogTitle>
        <DialogDescription className="text-sm text-gray-600 [overflow-wrap:anywhere]">
          {children} To confirm, type <span className="font-semibold text-gray-900">{confirmText}</span> below.
        </DialogDescription>
        <form onSubmit={submit} className="space-y-4">
          {options}
          <div>
            <Label htmlFor="confirm-delete">{label}</Label>
            <Input
              id="confirm-delete"
              autoComplete="off"
              autoCapitalize="none"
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
              onClick={() => change(false)}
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
  );
}
