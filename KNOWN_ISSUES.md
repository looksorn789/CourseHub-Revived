# Known issues

Found while building CourseAi and its "Show me" guides. None are fixed yet.
Remove an entry in the pull request that fixes it.

## Fix before launch

### Report and Block User do nothing
Both are in the ••• menu on every post, but pressing them only closes the menu.
People will believe their report was sent or that the person is blocked.

- **Where:** `frontend/src/components/posts/Post.js`. The two menu items have no
  click handler, and the backend has no report or block feature.
- **Fix:** build both features, or hide the two items until they exist.

## Smaller problems

### The heart on comments does nothing
It shows the number of likes, but pressing it doesn't add one.

- **Where:** `frontend/src/components/comments/Comment.js`. The button has no
  click handler.
- **Fix:** connect it to `CommentService.toggleLike`. The backend route,
  `POST /<comment_id>/like` in `backend/routes/comments.py`, already exists.

### The Help Center doesn't say how to change your password while signed in
It only covers a forgotten password, so CourseAi can't answer this well either.

- **Where:** `frontend/src/data/faq.json` and its copy, `backend/ai/faq.json`.
- **Fix:** add a question that points to **Reset Password** in Settings, which
  emails a link. Keep the two files identical; a test checks this.

## Not tested yet

- Voice chat with a real microphone, and CourseAi's real voice. Only simulated
  ones were used.
- Sending a real "Send Inquiry" email, and whether it stays out of spam.
