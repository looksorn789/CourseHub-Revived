import api from "./api";
import { invalidateCached } from "../utils/queryCache";

// These throw an Error with a message to show.

/** Emails the post to the CourseHub team. `reason` is a key of REASONS in ReportDialog. */
export const reportPost = (postId, reason, details) =>
  api.post("/api/safety/reports", { post_id: postId, reason, details });

/** Blocking works both ways and ends a friendship. Only you can undo it. */
export const blockUser = async (userId) => {
  await api.put(`/api/safety/blocks/${userId}`);
  invalidateCached(""); // their posts can be in any list
};

export const unblockUser = async (userId) => {
  await api.delete(`/api/safety/blocks/${userId}`);
  invalidateCached("");
};

/** The people you blocked, latest first. */
export const getBlockedPeople = async () => (await api.get("/api/safety/blocks")).data.people;
