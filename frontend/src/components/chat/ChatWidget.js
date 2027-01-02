import { useLocation } from "react-router-dom";
import ChatPanel from "./ChatPanel";
import { useChat } from "../../context/ChatContext";

const PUBLIC_PATHS = ["/", "/signin", "/signup", "/forgot-password", "/student-profile"];

/**
 * The small chat panel, opened from the top bar, or from the Messages tab in
 * BottomNav on phones. Hidden on public pages and on the full /messages page.
 */
export default function ChatWidget() {
  const { pathname } = useLocation();
  const { signedIn } = useChat();

  const hidden =
    !signedIn ||
    PUBLIC_PATHS.includes(pathname) ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/messages");
  if (hidden) return null;

  return <ChatPanel />;
}
