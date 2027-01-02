import { GUIDES } from "./guideRunner";

/** Questions to start with, a mix per set. "Other suggestions" shows the next set. */
export const QUESTION_SETS = [
  ["How do I create a channel?", "Which channels can I join?", "Quiz me on photosynthesis", "Help me plan a week of studying"],
  ["Who can see my profile?", "Find posts about finals", "Explain recursion with a simple example", "How do I take better notes?"],
  ["How do I save a post for later?", "Find a study group I can join", "Walk me through the quadratic formula", "How can I remember what I read?"],
  ["How do I find my friends here?", "Find posts about homework", "Explain supply and demand", "Help me outline an essay"],
];

/** What to ask next about an answer. Something new belongs in a chat of its own. */
export const FOLLOW_UPS = [
  ["Explain it more simply", "Give me an example", "Quiz me on this"],
  ["Sum it up in three points", "What do people often get wrong?", "What should I learn next?"],
];

// The first match wins. Lessons are the "Show me" guides in data/guides.json.
const LESSONS_BY_PAGE = [
  ["/explore", ["join_channel", "create_channel", "search", "pin_channel"]],
  ["/channel", ["write_post", "pin_channel", "edit_channel", "leave_channel"]],
  ["/friends", ["find_friends", "friend_requests", "send_message", "remove_friend"]],
  ["/messages", ["send_message", "find_friends", "block_someone", "notifications"]],
  ["/profile", ["edit_profile", "change_avatar", "privacy", "edit_post"]],
  ["/settings", ["privacy", "dark_mode", "notifications", "block_someone"]],
  ["/saved", ["save_post", "share_post", "browse_tags", "react"]],
  ["/tag", ["browse_tags", "search", "save_post", "react"]],
  ["/help", ["help_center", "create_channel", "write_post", "find_friends"]],
  ["/", ["write_post", "comment", "save_post", "browse_tags"]],
];

/** Every lesson, those for this page first. */
export function lessonsFor(pathname) {
  const [, first] = LESSONS_BY_PAGE.find(([start]) => pathname.startsWith(start));
  // You're already in lesson mode when you see the list.
  const rest = Object.keys(GUIDES).filter((name) => name !== "lesson_mode" && !first.includes(name));
  return [...first, ...rest];
}
