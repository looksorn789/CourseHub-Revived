import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Home,
  TrendingUp,
  Users,
  Settings,
  HelpCircle,
  ChevronDown,
  Compass,
  Loader2,
  Pin,
  Sparkles,
  Bookmark,
} from "lucide-react";
import Button from "../ui/Button";
import { cn } from "../../lib/utils";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "../ui/Collapsible";
import { Separator } from "../ui/Separator";
import { ChannelIcon } from "../channel/ChannelArt";
import { CreateChannelModal } from "../channel/CreateChannelModal";
import { forumService, FORUMS_CHANGED_EVENT } from "../../services/forumService";
import { fetchCached, getCached, orThrow } from "../../utils/queryCache";
import { useAssistant } from "../../context/AssistantContext";
import { ChatList } from "../assistant/PastChats";
import PendingRequestsBadge, { usePendingFriendRequests } from "../Friends/PendingRequestsBadge";

const courseAi = { name: "CourseAi", icon: Sparkles, path: "/courseai" };
const savedPosts = { name: "Saved Posts", icon: Bookmark, path: "/saved" };
const navItems = [
  { name: "Home", icon: Home, path: "/home" },
  savedPosts,
  { name: "Explore", icon: TrendingUp, path: "/explore" },
  { name: "Friends", icon: Users, path: "/friends" },
  courseAi,
];
// The other pages already have a tab in BottomNav.
const phoneItems = [courseAi, savedPosts];

/**
 * Main navigation. Rendered as the desktop left column by MainLayout and
 * inside the tablet menu sheet by Header (which passes onNavigate to close it).
 * inPhoneSheet: leaves out the pages that already have a tab in BottomNav.
 */
function Sidebar({ onNavigate, className, inPhoneSheet = false }) {
  const { lessonMode } = useAssistant();
  // Lesson mode has its own chat, so the CourseAi page is closed meanwhile.
  const items = (inPhoneSheet ? phoneItems : navItems).filter((item) => !(lessonMode && item === courseAi));
  const navigate = useNavigate();
  const location = useLocation();
  // In the left column of the CourseAi page your chats take the place of your channels.
  const showChats = location.pathname === "/courseai" && !onNavigate;
  const [isChannelsOpen, setIsChannelsOpen] = useState(true);
  const pendingRequests = usePendingFriendRequests();
  // Start from the cache (instant), then refresh.
  const [myChannels, setMyChannels] = useState(() => getCached("forums:mine") || []);
  const [isLoadingChannels, setIsLoadingChannels] = useState(() => getCached("forums:mine") === undefined);
  const [pinnedChannels, setPinnedChannels] = useState(() => getCached("forums:pinned") || []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [mine, pins] = await Promise.all([
          fetchCached("forums:mine", () => orThrow(forumService.getMyForums())),
          fetchCached("forums:pinned", () => orThrow(forumService.getPinnedForums())),
        ]);
        if (!cancelled) {
          setMyChannels(mine);
          setPinnedChannels(pins);
        }
      } catch {
        // keep what we have (cached) on errors
      } finally {
        if (!cancelled) setIsLoadingChannels(false);
      }
    };
    load();
    window.addEventListener(FORUMS_CHANGED_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(FORUMS_CHANGED_EVENT, load);
    };
  }, []);

  const go = (path) => {
    navigate(path);
    onNavigate?.();
  };

  const itemClass = (active) =>
    cn(
      "w-full justify-start hover:bg-[color:var(--hover)]",
      active ? "font-semibold text-green-800 hover:text-green-800" : "text-gray-700",
    );

  return (
    <div className={cn("flex h-full flex-col", className)}>
      <nav className="flex-1 overflow-y-auto px-4 py-6">
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.name}>
              <Button
                variant="ghost"
                data-guide={`nav-${item.path.slice(1)}`}
                className={itemClass(location.pathname === item.path)}
                onClick={() => go(item.path)}
              >
                <item.icon className="mr-3 h-[18px] w-[18px]" strokeWidth={1.75} />
                <span className={location.pathname === item.path ? "ink-underline" : ""}>{item.name}</span>
                {item.path === "/friends" && <PendingRequestsBadge count={pendingRequests} className="ml-auto" />}
              </Button>
            </li>
          ))}
        </ul>

        {showChats && (
          <>
            <Separator className="my-4" />
            <ChatList />
          </>
        )}

        {/* Pinned: only where the right sidebar (which lists pins) is hidden,
            i.e. below xl and in the phone menu. */}
        {!showChats && pinnedChannels.length > 0 && (
          <div className="xl:hidden">
            <Separator className="my-4" />
            <p className="flex items-center px-4 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
              <Pin className="mr-1.5 h-3.5 w-3.5" />
              Pinned
            </p>
            <ul className="space-y-1">
              {pinnedChannels.map((channel) => {
                const path = `/channel/${channel.slug}`;
                return (
                  <li key={channel._id}>
                    <Button
                      variant="ghost"
                      className={cn(itemClass(location.pathname === path), "h-9 px-4")}
                      onClick={() => go(path)}
                    >
                      <span className="mr-3 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-amber-100 text-[10px] font-semibold text-amber-800">
                        {channel.name?.[0]?.toUpperCase() || "#"}
                      </span>
                      <span className="truncate text-sm">{channel.name}</span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* My Channels */}
        {!showChats && <>
        <Separator className="my-4" />
        <Collapsible open={isChannelsOpen} onOpenChange={setIsChannelsOpen}>
          <div className="flex items-center gap-1">
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                className="h-10 min-w-0 flex-1 justify-between px-4 font-medium text-gray-700 hover:bg-[color:var(--hover)]"
              >
                <span className="text-sm">My Channels</span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 text-gray-500 transition-transform duration-300",
                    isChannelsOpen && "rotate-180",
                  )}
                />
              </Button>
            </CollapsibleTrigger>
            <CreateChannelModal onCreated={() => onNavigate?.()} />
          </div>
          <CollapsibleContent>
            {isLoadingChannels ? (
              <div className="flex justify-center py-3">
                <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
              </div>
            ) : myChannels.length === 0 ? (
              <div className="mx-2 rounded-lg border border-dashed border-green-200 bg-green-50/50 px-3 py-4 text-center">
                <p className="text-sm text-gray-600">
                  You haven't joined any channels yet.
                </p>
                <Button
                  variant="ghost"
                  className="mt-2 h-8 text-sm text-green-700 hover:bg-green-100"
                  onClick={() => go("/explore")}
                >
                  <Compass className="mr-1.5 h-4 w-4" />
                  Explore channels
                </Button>
              </div>
            ) : (
              <ul className="space-y-1">
                {myChannels.map((channel) => {
                  const path = `/channel/${channel.slug}`;
                  return (
                    <li key={channel._id}>
                      <Button
                        variant="ghost"
                        className={cn(itemClass(location.pathname === path), "h-10 px-4")}
                        onClick={() => go(path)}
                      >
                        <ChannelIcon channel={channel} className="mr-3 h-6 w-6 rounded-md text-xs" />
                        <span className={cn("truncate text-sm", location.pathname === path && "underline decoration-2 underline-offset-4")}>
                          {channel.name}
                        </span>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CollapsibleContent>
        </Collapsible>
        </>}
      </nav>

      {/* Settings Section */}
      <div className="px-4 pb-4">
        <Separator className="mb-4" />
        <ul className="space-y-1">
          <li>
            <Button
              variant="ghost"
              data-guide="nav-settings"
              className={itemClass(location.pathname === "/settings")}
              onClick={() => go("/settings")}
            >
              <Settings className="mr-3 h-[18px] w-[18px]" strokeWidth={1.75} />
              <span className={location.pathname === "/settings" ? "ink-underline" : ""}>Settings</span>
            </Button>
          </li>
          <li>
            <Button
              variant="ghost"
              data-guide="nav-help"
              className={itemClass(location.pathname === "/help")}
              onClick={() => go("/help")}
            >
              <HelpCircle className="mr-3 h-[18px] w-[18px]" strokeWidth={1.75} />
              <span className={location.pathname === "/help" ? "ink-underline" : ""}>Help Center</span>
            </Button>
          </li>
        </ul>
      </div>
    </div>
  );
}

export default Sidebar;
