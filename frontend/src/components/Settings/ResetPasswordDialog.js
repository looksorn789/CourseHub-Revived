import { useState } from "react";
import { KeyRound, Loader2, MailCheck } from "lucide-react";
import Button from "../ui/Button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/Dialog";
import { requestResetPassword } from "../../services/authService";

/** "Reset Password" button: confirms, then emails the signed-in user a link. */
export default function ResetPasswordDialog({ email }) {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const onOpenChange = (next) => {
    if (sending) return;
    setOpen(next);
    if (next) {
      setSent(false);
      setError("");
    }
  };

  const send = async () => {
    setSending(true);
    setError("");
    try {
      await requestResetPassword(email);
      setSent(true);
    } catch (err) {
      setError(err.message || "Couldn't send the email. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const Icon = sent ? MailCheck : KeyRound;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" disabled={!email} className="border-green-600 text-green-700 hover:bg-green-50">
          <KeyRound className="mr-2 h-4 w-4" />
          Reset Password
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100vw-2rem)] rounded-3xl bg-white text-center sm:max-w-md sm:rounded-3xl">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-green-100 text-green-700">
          <Icon className="h-7 w-7" />
        </span>
        <DialogTitle className="text-xl font-bold text-gray-900">
          {sent ? "Check your email" : "Reset your password?"}
        </DialogTitle>
        <DialogDescription className="text-sm text-gray-600 [overflow-wrap:anywhere]">
          {sent ? "We sent a reset link to " : "We'll send a link to set a new password to "}
          <span className="font-semibold text-gray-900">{email}</span>.
          {sent && " It works for one hour. If you don't see it, check your spam folder."}
        </DialogDescription>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        {sent ? (
          <Button onClick={() => onOpenChange(false)} className="h-12 rounded-full bg-green-600 text-base text-white hover:bg-green-700">
            Done
          </Button>
        ) : (
          <div className="flex gap-3">
            <Button
              variant="outline"
              disabled={sending}
              onClick={() => onOpenChange(false)}
              className="h-12 flex-1 rounded-full text-base"
            >
              Cancel
            </Button>
            <Button
              disabled={sending}
              onClick={send}
              className="h-12 flex-1 rounded-full bg-green-600 text-base text-white hover:bg-green-700"
            >
              {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Send link
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
