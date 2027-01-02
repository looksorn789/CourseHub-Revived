import { applyPostImageChanges } from "../components/posts/PostImages";
import PostService from "../services/postService";
import { invalidateCached } from "./queryCache";

/**
 * Publish what PostModal collected, photos included. Returns a message for
 * every photo that didn't upload.
 */
export async function createPost(channel, postData) {
  try {
    const response = await PostService.createPost(channel._id, postData);
    if (response.data.success === false) throw new Error(response.data.details || "Failed to create post");
    const created = response.data.data;
    const { errors } = await applyPostImageChanges(created._id || created.id, postData.imageChanges);
    invalidateCached("posts:");
    return errors;
  } catch (err) {
    throw new Error(err.response?.data?.details || err.message || "Failed to create post");
  }
}
