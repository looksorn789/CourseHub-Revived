import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Loader2 } from "lucide-react";
import Button from "../ui/Button";
import Label from "../ui/Label";
import TextareaAutosize from "react-textarea-autosize";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/Select";
import { Dialog, DialogContent, DialogTitle } from "../ui/Dialog";
import { forumService } from "../../services/forumService";
import { CHANNEL_CATEGORIES, CREATION_STEPS } from "./constants";
import { toast } from "react-toastify";
import {
  ChannelImagePicker,
  applyChannelImageChanges,
  emptyImageChange,
} from "./ChannelImagePicker";

export function CreateChannelModal({ onCreated }) {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [channelName, setChannelName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [avatar, setAvatar] = useState(emptyImageChange);
  const [banner, setBanner] = useState(emptyImageChange);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const isLastStep = currentStep === CREATION_STEPS.length - 1;

  const reset = () => {
    setCurrentStep(0);
    setChannelName("");
    setDescription("");
    setCategory("");
    setAvatar(emptyImageChange());
    setBanner(emptyImageChange());
    setError("");
    setStatus("");
  };

  const handleOpenChange = (open) => {
    if (isSubmitting) return;
    setIsOpen(open);
    if (!open) reset();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (currentStep === 1 && !category) {
      setError("Pick a category for your channel.");
      return;
    }
    if (!isLastStep) {
      setCurrentStep((s) => s + 1);
      return;
    }

    setIsSubmitting(true);
    setStatus("Creating channel…");
    const { data, error: createError } = await forumService.createForum({
      name: channelName.trim(),
      description: description.trim(),
      category,
      tags: [category.toLowerCase()],
      visibility: "public",
    });

    if (createError || !data?.forum) {
      setIsSubmitting(false);
      setStatus("");
      setError(createError || "Couldn't create the channel. Please try again.");
      return;
    }

    // Images need the new channel's id, so they go up after it exists.
    if (avatar.file || banner.file) {
      setStatus("Uploading images…");
      const { errors } = await applyChannelImageChanges(data.forum.id, { avatar, banner });
      errors.forEach((msg) => toast.error(`${msg}. You can try again with the Edit button.`));
    }
    setIsSubmitting(false);

    setIsOpen(false);
    reset();
    onCreated?.(data.forum);
    if (data.forum.slug) navigate(`/channel/${data.forum.slug}`);
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <Button
        data-guide="channel-new"
        variant="ghost"
        size="icon"
        aria-label="Create a channel"
        title="Create a channel"
        className="h-10 w-10 shrink-0 text-green-800 hover:bg-[color:var(--hover)] hover:text-green-800"
        onClick={() => setIsOpen(true)}
      >
        <Plus className="h-5 w-5" />
      </Button>
      <DialogContent className="w-[calc(100vw-2rem)] max-h-[90dvh] overflow-y-auto rounded-2xl border-0 bg-[var(--sheet)] pb-0 sm:max-w-[500px] sm:rounded-2xl">
        {/* Wider phones scale the form up so it keeps the proportions it has on a 393px one. */}
        <div className="grid min-w-0 gap-4 min-[400px]:max-sm:[zoom:1.05] min-[425px]:max-sm:[zoom:1.1]">
        <DialogTitle className="font-display text-3xl font-semibold tracking-tight text-green-900">
          New channel
        </DialogTitle>
        <p className="text-sm text-gray-600">You'll own it, and can change everything later.</p>

        <div>
          <p className="text-sm font-medium text-gray-700">
            Step {currentStep + 1} of {CREATION_STEPS.length}: {CREATION_STEPS[currentStep].description}
          </p>
          <div className="mt-2 flex gap-1.5" aria-hidden="true">
            {CREATION_STEPS.map((step, index) => (
              <span key={step.title} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${index <= currentStep ? "bg-green-700" : "bg-[color:var(--rule)]"}`} />
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {currentStep === 0 && (
            <>
              <div className="space-y-2">
                <Label htmlFor="channelName">Channel Name</Label>
                <div className="ink-field">
                  <input
                    id="channelName"
                    data-guide="channel-name"
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value)}
                    placeholder="e.g. CS 101 Study Group"
                    required
                    minLength={3}
                    maxLength={50}
                    pattern="[A-Za-z0-9 \-]+"
                    title="Letters, numbers, spaces and hyphens only"
                  />
                </div>
                <p className="text-xs text-gray-500">3–50 characters: letters, numbers, spaces, hyphens.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <div className="ink-field">
                  <TextareaAutosize
                    id="description"
                    minRows={3}
                    data-guide="channel-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What will people discuss here?"
                    required
                    minLength={10}
                    maxLength={500}
                  />
                </div>
                <p className="text-xs text-gray-500">{description.trim().length}/500 (at least 10)</p>
              </div>
            </>
          )}

          {currentStep === 1 && (
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger
                  id="category"
                  data-guide="channel-category"
                  className="h-11 border-[color:var(--rule-strong)] bg-transparent shadow-none"
                >
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {CHANNEL_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c} data-guide="channel-category-option">
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {currentStep === 2 && (
            <div data-guide="channel-images" className="space-y-5">
              <ChannelImagePicker
                kind="avatar"
                label="Channel icon"
                value={avatar}
                onChange={setAvatar}
                disabled={isSubmitting}
              />
              <ChannelImagePicker
                kind="banner"
                label="Banner"
                value={banner}
                onChange={setBanner}
                disabled={isSubmitting}
              />
              <p className="text-xs text-gray-500">
                Skip this and your channel gets its own color and pattern.
              </p>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="sticky bottom-0 z-10 -mx-5 border-t border-[color:var(--rule)] bg-[var(--sheet)] px-5 py-4 flex justify-between">
            {currentStep > 0 && (
              <Button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setError("");
                  setCurrentStep((s) => s - 1);
                }}
                variant="ghost"
                className="h-11 px-2 text-gray-600 hover:bg-transparent hover:text-green-800"
              >
                Back
              </Button>
            )}
            <Button
              type="submit"
              data-guide={isLastStep ? "channel-create" : "channel-next"}
              disabled={isSubmitting}
              className="ml-auto h-11 rounded-xl bg-green-700 px-5 font-semibold text-snow hover:bg-green-800"
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isSubmitting && status ? status : isLastStep ? "Create Channel" : "Next"}
            </Button>
          </div>
        </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
