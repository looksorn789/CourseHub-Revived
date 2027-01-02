import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "react-toastify";
import Button from "./Button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./Dialog";
import { blockUser } from "../../services/safetyService";

/** Asks first, then blocks. Calls onBlocked() once it's done. */
export default function BlockUserDialog({ userId, name, open, onOpenChange, onBlocked }) {
  const [blocking, setBlocking] = useState(false);
  const [error, setError] = useState("");

  const change = (next) => {
    if (blocking) return;
    setError("");
    onOpenChange(next);
  };

  const confirm = async () => {
    setBlocking(true);
    setError("");
    try {
      await blockUser(userId);
    } catch (err) {
      setError(err.message);
      setBlocking(false);
      return;
    }
    setBlocking(false);
    onOpenChange(false);
    toast.success(`You blocked ${name}`);
    onBlocked?.();
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="w-[calc(100vw-2rem)] rounded-3xl bg-white sm:max-w-md sm:rounded-3xl">
        <DialogTitle className="text-xl font-bold text-gray-900 [overflow-wrap:anywhere]">Block {name}?</DialogTitle>
        <DialogDescription className="text-sm text-gray-600">
          You won't see each other's posts, comments or profiles, and can't message each other or be friends. You both
          stay in group chats you share. They aren't told. You can unblock them in Settings.
        </DialogDescription>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-3">
          <Button type="button" variant="outline" disabled={blocking} onClick={() => change(false)} className="h-12 flex-1 rounded-full text-base">
            Cancel
          </Button>
          <Button type="button" disabled={blocking} onClick={confirm} className="h-12 flex-1 rounded-full bg-red-600 text-base text-white hover:bg-red-700">
            {blocking && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Block
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
