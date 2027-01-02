import { applyPostImageChanges } from "../components/posts/PostImages";
import PostService from "../services/postService";
import { transformPost } from "./postTransform";
import { invalidateCached } from "./queryCache";

/**
 * Publish what PostModal collected, photos included. Returns the post in the
 * shape <Post> uses, and a message for every photo that didn't upload.
 */
export async function createPost(channel, postData) {
  try {
    const response = await PostService.createPost(channel._id, postData);
    if (response.data.success === false) throw new Error(response.data.details || "Failed to create post");
    const created = response.data.data;
    const { images, errors } = await applyPostImageChanges(created._id || created.id, postData.imageChanges);
    if (images) created.images = images;
    const post = await transformPost(created, channel.name, channel.slug);
    invalidateCached("posts:", "channelposts:");
    return { post, photoErrors: errors };
  } catch (err) {
    throw new Error(err.response?.data?.details || err.message || "Failed to create post");
  }
}
