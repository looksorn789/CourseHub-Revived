import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import Button from "../ui/Button";
import Label from "../ui/Label";
import TextareaAutosize from "react-textarea-autosize";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/Select";
import { Dialog, DialogContent, DialogTitle } from "../ui/Dialog";
import { forumService } from "../../services/forumService";
import { CHANNEL_CATEGORIES } from "./constants";
import {
  ChannelImagePicker,
  applyChannelImageChanges,
  emptyImageChange,
} from "./ChannelImagePicker";

/**
 * Owner-only dialog for editing a channel. The backend enforces the same rule
 * (PATCH /api/forums/:id returns 403 for anyone who isn't the channel admin).
 *
 * @param {object} channel - the channel (name, description, category, rules).
 * @param {(updated: object) => void} onSaved - receives the server's updated forum.
 * @param {() => void} [onDelete] - opens the delete confirmation; only passed to the owner.
 */
export function EditChannelModal({ channel, open, onOpenChange, onSaved, onDelete }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [rules, setRules] = useState("");
  const [avatar, setAvatar] = useState(emptyImageChange);
  const [banner, setBanner] = useState(emptyImageChange);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  // Start from the current values each time the dialog opens.
  useEffect(() => {
    if (open && channel) {
      setName(channel.name || "");
      setDescription(channel.description || "");
      setCategory(channel.category || "");
      setRules(channel.rules || "");
      setAvatar(emptyImageChange());
      setBanner(emptyImageChange());
      setError("");
    }
    // Not on `channel`: a refresh in the background would undo what you typed.
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    // Only send what changed (the API rejects a no-op update).
    const original = {
      name: channel.name || "",
      description: channel.description || "",
      category: channel.category || "",
      rules: channel.rules || "",
    };
    const next = {
      name: name.trim(),
      description: description.trim(),
      category,
      rules: rules.trim(),
    };
    const updates = Object.fromEntries(
      Object.entries(next).filter(([k, v]) => v !== original[k]),
    );
    const imageChanged = Boolean(avatar.file || avatar.removed || banner.file || banner.removed);
    if (!Object.keys(updates).length && !imageChanged) {
      onOpenChange(false);
      return;
    }

    setIsSaving(true);
    let saved = {};
    if (Object.keys(updates).length) {
      const { data, error: saveError } = await forumService.updateForum(channel._id, updates);
      if (saveError || !data) {
        setIsSaving(false);
        setError(saveError || "Couldn't save your changes.");
        return;
      }
      saved = data;
    }
    const { urls, errors } = imageChanged
      ? await applyChannelImageChanges(channel._id, { avatar, banner })
      : { urls: {}, errors: [] };
    setIsSaving(false);

    onSaved({ ...saved, ...urls });
    if (errors.length) {
      // Text changes (if any) are saved; keep the dialog open for the images.
      setError(errors.join("\n"));
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !isSaving && onOpenChange(o)}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-[560px] max-h-[90dvh] overflow-y-auto rounded-2xl border-0 bg-[var(--sheet)] pb-0 sm:rounded-2xl">
        <DialogTitle className="font-display text-3xl font-semibold tracking-tight text-green-900">Edit channel</DialogTitle>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="edit-name">Channel Name</Label>
            <div className="ink-field">
              <input
                id="edit-name"
                data-guide="channel-edit-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={3}
                maxLength={50}
                pattern="[A-Za-z0-9 \-]+"
                title="Letters, numbers, spaces and hyphens only"
              />
            </div>
            {name.trim() !== (channel?.name || "") && (
              <p className="text-xs text-amber-700">
                Renaming also changes the channel's link.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-description">Description</Label>
            <div className="ink-field">
              <TextareaAutosize
                id="edit-description"
                minRows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                minLength={10}
                maxLength={500}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-category">Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="edit-category">
                <SelectValue placeholder="Select a category" />
              </SelectTrigger>
              <SelectContent>
                {CHANNEL_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-rules">Rules (one per line, optional)</Label>
            <div className="ink-field">
              <TextareaAutosize
                id="edit-rules"
                value={rules}
                onChange={(e) => setRules(e.target.value)}
                maxLength={1000}
                minRows={4}
                placeholder={"Be respectful\nNo sharing exam answers"}
              />
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <ChannelImagePicker
              kind="avatar"
              label="Channel icon"
              currentUrl={channel?.avatar_url}
              value={avatar}
              onChange={setAvatar}
              disabled={isSaving}
            />
            <ChannelImagePicker
              kind="banner"
              label="Banner"
              currentUrl={channel?.banner_url}
              value={banner}
              onChange={setBanner}
              disabled={isSaving}
            />
          </div>

          {onDelete && (
            <div className="flex items-center justify-between gap-4 rounded-xl border border-red-200 p-4">
              <p className="text-sm text-gray-600">Delete this channel and everything in it.</p>
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={onDelete}
                className="shrink-0 border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete
              </Button>
            </div>
          )}

          {error && (
            <p role="alert" className="whitespace-pre-line rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          {/* Sticky, so Cancel and Save are always in view while the form scrolls. */}
          <div className="sticky bottom-0 z-10 -mx-6 border-t border-[color:var(--rule)] bg-[var(--sheet)] px-6 py-4 flex gap-3 sm:justify-end">
            <Button
              type="button"
              disabled={isSaving}
              onClick={() => onOpenChange(false)}
              className="h-12 flex-1 bg-white text-base text-gray-700 border border-gray-300 hover:bg-gray-50 sm:h-10 sm:flex-none sm:text-sm"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              data-guide="channel-save"
              disabled={isSaving}
              className="h-12 flex-1 rounded-xl bg-green-700 text-base hover:bg-green-800 text-white sm:h-10 sm:flex-none sm:text-sm"
            >
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
