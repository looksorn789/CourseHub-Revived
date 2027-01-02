import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "react-toastify";
import Button from "../ui/Button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/Dialog";
import { reportPost } from "../../services/safetyService";

// The same list as in backend/routes/safety.py.
const REASONS = [
  { value: "spam", label: "Spam or scam" },
  { value: "harassment", label: "Harassment or bullying" },
  { value: "inappropriate", label: "Inappropriate or harmful content" },
  { value: "cheating", label: "Cheating or sharing exam answers" },
  { value: "other", label: "Something else" },
];

export default function ReportDialog({ postId, open, onOpenChange }) {
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const change = (next) => {
    if (sending) return;
    setReason("");
    setDetails("");
    setError("");
    onOpenChange(next);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!reason || sending) return;
    setSending(true);
    setError("");
    try {
      await reportPost(postId, reason, details);
      toast.success("Thanks, your report was sent");
      onOpenChange(false);
      setReason("");
      setDetails("");
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="w-[calc(100vw-2rem)] rounded-3xl bg-white sm:max-w-md sm:rounded-3xl">
        <DialogTitle className="text-xl font-bold text-gray-900">Report this post</DialogTitle>
        <DialogDescription className="text-sm text-gray-600">
          We'll look at the post and may contact you by email. The author isn't told who reported it.
        </DialogDescription>
        <form onSubmit={submit} className="space-y-4">
          <fieldset className="space-y-1">
            <legend className="mb-1 text-sm font-medium text-gray-900">What's wrong with it?</legend>
            {REASONS.map(({ value, label }) => (
              <label key={value} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm text-gray-700 hover:bg-gray-50">
                <input
                  type="radio"
                  name="report-reason"
                  value={value}
                  checked={reason === value}
                  onChange={() => setReason(value)}
                  className="h-4 w-4 accent-green-600"
                />
                {label}
              </label>
            ))}
          </fieldset>
          <div>
            <label htmlFor="report-details" className="text-sm font-medium text-gray-900">
              Details (optional)
            </label>
            <textarea
              id="report-details"
              rows={3}
              maxLength={500}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="mt-1 w-full resize-none rounded-lg border border-gray-200 bg-white p-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-500"
            />
          </div>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-3">
            <Button type="button" variant="outline" disabled={sending} onClick={() => change(false)} className="h-12 flex-1 rounded-full text-base">
              Cancel
            </Button>
            <Button type="submit" disabled={!reason || sending} className="h-12 flex-1 rounded-full bg-red-600 text-base text-white hover:bg-red-700">
              {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Send report
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
