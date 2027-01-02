import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen,
  MessageSquare,
  User,
  Menu,
  LogOut,
} from "lucide-react";
import Button from "../ui/Button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuItem,
} from "../ui/DropdownMenu";
import { Avatar, AvatarImage, AvatarFallback } from "../ui/Avatar";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "../ui/Sheet";
import Sidebar from "./SideBar";
import { usePendingFriendRequests } from "../Friends/PendingRequestsBadge";
import DarkModeLabel from "./DarkModeLabel";
import { useDarkMode } from "../../utils/theme";
import SearchBar from "./SearchBar";
import SearchOverlay from "./SearchOverlay";
import { LessonButton } from "../assistant/LessonMode";
import NotificationBell from "./NotificationBell";
import { useChat } from "../../context/ChatContext";
import { clearSession } from "../../utils/signOut";
import { getUserProfile } from "../../services/profileService";
import { generateAvatarSvg } from "../../utils/avatarUtils";

function Header() {
  const navigate = useNavigate();
  const location = useLocation();
  const [darkMode, setDarkMode] = useDarkMode();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const pendingRequests = usePendingFriendRequests();
  const { unreadTotal: unreadMessages, panelOpen, togglePanel } = useChat();
  const onMessagesPage = location.pathname.startsWith("/messages");
  const [user, setUser] = useState({
    name: "",
    username: "",
    avatarUrl: "",
  });

  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const token = localStorage.getItem("jwt_token");
        if (!token) {
          navigate("/signin");
          return;
        }

        const { data, error } = await getUserProfile();
        if (data && data.profile) {
          const { first_name, last_name, avatar_config } = data.profile;
          const fullName = `${first_name} ${last_name}`;
          const username = data.username;
          let avatarUrl = "";

          if (avatar_config) {
            const { style, seed, options } = avatar_config;
            const svg = generateAvatarSvg(style, seed, options);
            avatarUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
          }

          setUser({
            name: fullName,
            username: username,
            avatarUrl: avatarUrl,
          });
        } else if (error) {
          console.error("Failed to fetch user data:", error);
          if (error.status === 401) {
            navigate("/signin");
          }
        }
      } catch (error) {
        console.error("Error fetching user data:", error);
        navigate("/signin");
      }
    };

    fetchUserData();
    window.addEventListener("profile-saved", fetchUserData); // you edited it on your profile
    return () => window.removeEventListener("profile-saved", fetchUserData);
  }, [navigate]);

  const handleSignOut = async () => {
    try {
      clearSession();
      navigate("/signin");
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  const ProfileContent = ({ inMenu = false }) => (
    <div
      className={`flex ${inMenu ? "flex-row items-center" : "flex-col items-center"} ${!inMenu && "space-y-2"} mb-4`}
    >
      <Avatar className={inMenu ? "h-10 w-10 mr-3" : "h-16 w-16"}>
        {user.avatarUrl ? (
          <AvatarImage src={user.avatarUrl} alt={`${user.name}'s Avatar`} />
        ) : (
          <AvatarFallback>
            {user.name ? user.name.charAt(0) : "U"}
          </AvatarFallback>
        )}
      </Avatar>
      <div className={inMenu ? "" : "text-center"}>
        <p className="font-semibold text-base">{user.name || "User"}</p>
        <p className="text-sm text-gray-500">{user.username || "No Email"}</p>
      </div>
    </div>
  );


  return (
    <header className="sticky top-0 z-10 border-b border-[color:var(--rule)] bg-[color:var(--desk)]">
      <div className="mx-auto w-full max-w-[90rem] px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          <Link to="/home" className="flex items-center gap-2 rounded-lg text-green-800">
            <BookOpen className="h-6 w-6" aria-hidden="true" />
            <span className="font-display text-xl font-semibold tracking-tight [font-variation-settings:'opsz'_72] sm:text-2xl">
              CourseHub
            </span>
          </Link>
          <div className="flex-1 max-w-xl mx-4 hidden md:block">
            <SearchBar onNavigate={() => setIsMenuOpen(false)} />
          </div>
          <div className="flex items-center space-x-1 sm:space-x-4">
            {/* Below md there is no room for the search box; this opens it full screen. */}
            <SearchOverlay />
            <LessonButton />
            <Button
              variant="ghost"
              size="icon"
              aria-label={unreadMessages ? `Messages, ${unreadMessages} unread` : "Messages"}
              aria-expanded={onMessagesPage ? undefined : panelOpen}
              data-guide={panelOpen ? undefined : "chat-open"}
              onClick={() => (onMessagesPage ? navigate("/messages") : togglePanel())}
              className={`relative hidden h-10 w-10 p-2 text-gray-700 transition-colors hover:bg-[color:var(--hover)] hover:text-green-800 sm:flex ${onMessagesPage || panelOpen ? "bg-[color:var(--hover)] text-green-800" : ""}`}
            >
              <MessageSquare className="h-5 w-5" />
              {unreadMessages > 0 && (
                <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-[18px] text-white">
                  {unreadMessages > 99 ? "99+" : unreadMessages}
                </span>
              )}
            </Button>
            <NotificationBell />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  data-guide="account-menu"
                  aria-label="Your account"
                  className="p-1 hidden sm:flex items-center space-x-2"
                >
                  <Avatar className="h-8 w-8 transition-transform duration-200 hover:scale-110">
                    {user.avatarUrl ? (
                      <AvatarImage src={user.avatarUrl} alt="User Avatar" />
                    ) : (
                      <AvatarFallback>
                        {user.name ? user.name.charAt(0) : "U"}
                      </AvatarFallback>
                    )}
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 p-4">
                <ProfileContent />
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full mt-2"
                  data-guide="nav-profile"
                  disabled={!user.username}
                  onClick={() => navigate(`/profile/${user.username}`)}
                >
                  View Profile
                </Button>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="cursor-pointer py-2 px-3 hover:bg-green-50 rounded-md transition-colors duration-200"
                onClick={() => navigate("/settings")}>
                  <User className="mr-2 h-4 w-4" />
                  Account
                </DropdownMenuItem>
                <DropdownMenuItem
                  role="menuitemcheckbox"
                  aria-checked={darkMode}
                  data-guide="nav-dark-mode"
                  className="cursor-pointer py-2 px-3 hover:bg-green-50 rounded-md transition-colors duration-200"
                  onSelect={(e) => {
                    e.preventDefault(); // keep the menu open to see the change
                    setDarkMode(!darkMode);
                  }}
                >
                  <DarkModeLabel on={darkMode} />
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer py-2 hover:bg-red-50 rounded-md transition-colors duration-200"
                  onClick={handleSignOut}
                >
                  <div className="flex items-center text-red-600">
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign out
                  </div>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Sheet open={isMenuOpen} onOpenChange={setIsMenuOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  data-guide="menu-open"
                  aria-label={pendingRequests ? `Open menu (${pendingRequests} friend requests)` : "Open menu"}
                  className="relative hidden sm:inline-flex lg:hidden text-gray-700 transition-colors hover:bg-[color:var(--hover)] hover:text-green-800"
                >
                  <Menu className="h-6 w-6" />
                  {pendingRequests > 0 && (
                    <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="flex w-[85vw] max-w-xs flex-col gap-0 overflow-y-auto p-0"
              >
                <SheetHeader className="sr-only">
                  <SheetTitle>Menu</SheetTitle>
                </SheetHeader>
                <div className="border-b border-gray-100 px-4 pb-4 pt-6">
                  <button
                    type="button"
                    className="w-full rounded-lg text-left hover:bg-gray-50"
                    disabled={!user.username}
                    onClick={() => {
                      setIsMenuOpen(false);
                      navigate(`/profile/${user.username}`);
                    }}
                  >
                    <ProfileContent inMenu={true} />
                  </button>
                  <SearchBar onNavigate={() => setIsMenuOpen(false)} />
                </div>
                <Sidebar
                  className="h-auto flex-1"
                  onNavigate={() => setIsMenuOpen(false)}
                />
                <div className="border-t border-gray-100 p-4">
                  <Button
                    variant="ghost"
                    className="w-full justify-start text-red-600 hover:bg-red-100 transition-colors duration-200"
                    onClick={handleSignOut}
                  >
                    <LogOut className="mr-2 h-5 w-5" />
                    Sign Out
                  </Button>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Header;
