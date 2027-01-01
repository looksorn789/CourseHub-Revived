import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Compass, Home, LogOut, MessageCircle, User, Users } from "lucide-react";
import Button from "../ui/Button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "../ui/Sheet";
import Sidebar from "./SideBar";
import UnreadDot from "../chat/UnreadDot";
import DarkModeLabel from "./DarkModeLabel";
import { useDarkMode } from "../../utils/theme";
import { useChat } from "../../context/ChatContext";
import { usePendingFriendRequests } from "../Friends/PendingRequestsBadge";
import { getUserProfile } from "../../services/profileService";
import { avatarDataUrl } from "../../utils/avatarUtils";
import { clearSession } from "../../utils/signOut";

const PUBLIC_PATHS = ["/", "/signin", "/signup", "/forgot-password", "/student-profile"];
const YOU_PATHS = ["/settings", "/help", "/courseai", "/saved"];

function Tab({ icon: Icon, label, active, badge = 0, badgeLabel, dot = false, ...props }) {
  return (
    <button
      type="button"
      aria-label={badge ? `${label}, ${badge} ${badgeLabel}` : label}
      aria-current={active ? "page" : undefined}
      className={`flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 ${
        active ? "bg-green-100 text-green-800" : "text-gray-600 active:bg-gray-100"
      }`}
      {...props}
    >
      <span className="relative">
        <Icon className="h-5 w-5" />
        {badge > 0 && dot && <UnreadDot className="-right-1.5 -top-1 !h-3 !w-3" />}
        {badge > 0 && !dot && (
          <span className="absolute -right-2.5 -top-1.5 min-w-[16px] rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-4 text-white">
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </span>
      {label}
    </button>
  );
}

function PhoneNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { unreadTotal, panelOpen, openPanel, closePanel } = useChat();
  const pendingRequests = usePendingFriendRequests();
  const [youOpen, setYouOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [darkMode, setDarkMode] = useDarkMode();

  useEffect(() => {
    if (!youOpen) return undefined;
    let cancelled = false;
    getUserProfile().then(({ data }) => {
      if (!cancelled && data) setUser(data);
    });
    return () => {
      cancelled = true;
    };
  }, [youOpen]);

  const go = (path) => {
    setYouOpen(false);
    closePanel();
    navigate(path);
  };

  const signOut = () => {
    setYouOpen(false);
    clearSession();
    navigate("/signin");
  };

  const name = `${user?.profile?.first_name || ""} ${user?.profile?.last_name || ""}`.trim();
  const onMessagesPage = pathname.startsWith("/messages");
  // The Messages tab is a panel over the current page, not a page of its own.
  const onPage = (path) => !panelOpen && pathname === path;

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-40 mx-auto flex max-w-md rounded-full border border-gray-200 bg-white/95 p-1 shadow-xl backdrop-blur sm:hidden"
      >
        <Tab icon={Home} label="Home" active={onPage("/home")} onClick={() => go("/home")} data-guide="nav-home" />
        <Tab icon={Compass} label="Explore" active={onPage("/explore")} onClick={() => go("/explore")} data-guide="nav-explore" />
        <Tab
          icon={MessageCircle}
          data-guide="chat-open"
          label="Messages"
          active={panelOpen || onMessagesPage}
          badge={unreadTotal}
          badgeLabel="unread"
          dot
          onClick={() => (onMessagesPage ? go("/messages") : openPanel())}
        />
        <Tab
          icon={Users}
          data-guide="nav-friends"
          label="Friends"
          active={onPage("/friends")}
          badge={pendingRequests}
          badgeLabel="pending requests"
          onClick={() => go("/friends")}
        />
        <Tab
          icon={User}
          data-guide="menu-open"
          label="You"
          active={youOpen || (!panelOpen && YOU_PATHS.includes(pathname))}
          aria-haspopup="dialog"
          onClick={() => setYouOpen(true)}
        />
      </nav>

      <Sheet open={youOpen} onOpenChange={setYouOpen}>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          className="flex max-h-[85dvh] flex-col gap-0 overflow-y-auto rounded-t-3xl p-0 pb-[env(safe-area-inset-bottom)]"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>You</SheetTitle>
          </SheetHeader>
          <button
            type="button"
            disabled={!user?.username}
            data-guide="nav-profile"
            onClick={() => go(`/profile/${user.username}`)}
            className="flex items-center gap-3 border-b border-gray-100 py-4 pl-6 pr-12 text-left"
          >
            {user ? (
              <img
                src={avatarDataUrl(user.profile?.avatar_config, user.username)}
                alt=""
                className="h-12 w-12 shrink-0 rounded-full bg-green-50"
              />
            ) : (
              <span className="h-12 w-12 shrink-0 rounded-full bg-gray-100" />
            )}
            <span className="min-w-0">
              <span className="block truncate font-semibold text-gray-900">{name || user?.username || "Your profile"}</span>
              <span className="block text-sm text-green-700">View profile</span>
            </span>
          </button>
          <Sidebar className="h-auto" inPhoneSheet onNavigate={() => setYouOpen(false)} />
          <div className="px-4 pb-4">
            <Button
              variant="ghost"
              role="switch"
              aria-checked={darkMode}
              data-guide="nav-dark-mode"
              className="w-full justify-start text-gray-700 hover:bg-gray-100"
              onClick={() => setDarkMode(!darkMode)}
            >
              <DarkModeLabel on={darkMode} />
            </Button>
            <Button
              variant="ghost"
              className="w-full justify-start text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={signOut}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

/**
 * Floating tab bar on phones (below sm); it replaces the header's menu there.
 * Hidden on public pages and inside a full-page conversation.
 */
export default function BottomNav() {
  const { pathname } = useLocation();
  const { signedIn } = useChat();
  if (
    !signedIn ||
    PUBLIC_PATHS.includes(pathname) ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/messages/")
  ) {
    return null;
  }
  return <PhoneNav />;
}
