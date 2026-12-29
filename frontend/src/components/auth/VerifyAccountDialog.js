import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { resendVerification, saveSession } from "../../services/authService";
import Button from "../ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/Dialog";

/** Shown when the email and password are right but the email isn't verified. */
function VerifyAccountDialog({
  open,
  onOpenChange,
  email,
  password,
  onCodeSent,
}) {
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleOpenChange = (next) => {
    if (isSending) return;
    setError("");
    onOpenChange(next);
  };

  const handleSend = async () => {
    setIsSending(true);
    setError("");
    try {
      const data = await resendVerification(email, password);
      if (data?.jwt_token) {
        // Verified in the meantime, e.g. in another tab.
        saveSession(data);
        navigate("/home", { replace: true });
        return;
      }
      onOpenChange(false);
      onCodeSent();
    } catch (err) {
      setError(err.message || "Could not send the code. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="bg-white sm:max-w-md">
        <DialogHeader>
          <DialogTitle>You already have an account</DialogTitle>
          <DialogDescription className="pt-2 text-gray-600">
            Your account for <strong className="break-all">{email}</strong> was
            created, but the email isn&apos;t verified yet. Want us to send you
            a verification code?
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-red-500">
            {error}
          </p>
        )}
        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            disabled={isSending}
            onClick={() => handleOpenChange(false)}
          >
            Not now
          </Button>
          <Button
            type="button"
            disabled={isSending}
            onClick={handleSend}
            className="bg-green-600 text-white hover:bg-green-700"
          >
            {isSending ? "Sending..." : "Send verification code"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default VerifyAccountDialog;
