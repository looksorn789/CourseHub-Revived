import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { searchUsers } from '../../services/profileService';
import { avatarDataUrl } from '../../utils/avatarUtils';
import {
  sendFriendRequest,
  getPendingRequests,
  getSentRequests,
  cancelFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
  getFriends,
  unfriendUser,
} from '../../services/friendsService';
import SearchService from '../../services/searchService';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { openChatWith } from '../../services/chatService';
import { useChat } from '../../context/ChatContext';
import UnreadDot from '../chat/UnreadDot';
import { Avatar, AvatarImage, AvatarFallback } from '../ui/Avatar';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../ui/Tabs';
import PendingRequestsBadge from './PendingRequestsBadge';
import { AnimatePresence, motion } from 'framer-motion';
import { Users, Clock, Search, UserPlus, UserCheck, MessageCircle, UserMinus, Check, X } from 'lucide-react';

// Phones: fills the space between the header and BottomNav, no card.
// Larger screens: a card that grows with its content but never past the screen.
// Either way long lists scroll inside it, so the title, tabs and search boxes
// stay put. The minimum keeps a list usable on short (landscape) screens.
const FRAME =
  'flex flex-col overflow-hidden bg-white h-[calc(100dvh-10.6rem)] sm:mx-auto sm:h-auto sm:min-h-[26rem] sm:max-h-[max(26rem,calc(100dvh-8.6rem))] sm:max-w-6xl sm:rounded-3xl sm:shadow-xl';
const PANEL = 'mt-0 min-h-0 flex-1 flex-col data-[state=active]:flex';
// "relative" keeps screen-reader-only labels inside the scrolling area.
const LIST = 'relative flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-1 py-2 sm:px-3 sm:py-4';
const TAB =
  'h-9 rounded-xl px-2 text-sm transition-all duration-200 data-[state=active]:bg-white data-[state=active]:text-green-600 data-[state=active]:shadow-sm';
const PILL = 'h-10 rounded-full px-4 text-sm font-semibold';

const toPerson = (u) => ({
  id: u._id,
  name: `${u.profile?.first_name || ''} ${u.profile?.last_name || ''}`.trim() || u.username,
  username: u.username,
  avatar: avatarDataUrl(u.profile?.avatar_config, u.username),
  profile: u.profile,
});

/** One person, the same in every tab; the buttons go in as children. */
function PersonRow({ person, onOpen, unread = false, children }) {
  return (
    <motion.div
      data-person-row
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="flex shrink-0 items-center gap-3 rounded-2xl px-3 py-3 hover:bg-gray-50"
    >
      <button type="button" onClick={() => onOpen(person.username)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="relative shrink-0">
          <Avatar className="h-[52px] w-[52px] rounded-full border-2 border-green-100">
            <AvatarImage src={person.avatar} alt="" />
            <AvatarFallback>{person.name[0]}</AvatarFallback>
          </Avatar>
          {unread && <UnreadDot className="right-0 top-0" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-gray-900">{person.name}</span>
          <span className="block truncate text-sm text-gray-500">@{person.username}</span>
          {person.profile?.school && <span className="block truncate text-xs text-gray-400">{person.profile.school}</span>}
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1.5">{children}</div>
    </motion.div>
  );
}

function SectionTitle({ children }) {
  return <h2 className="shrink-0 px-3 pb-1 pt-3 text-sm font-semibold text-gray-500">{children}</h2>;
}

/** Centred in the free space, the same in every tab. */
function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
      <span className="mb-4 flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-green-50 text-green-600">
        <Icon className="h-9 w-9" />
      </span>
      <p className="text-xl font-semibold text-gray-800">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-gray-500">{children}</p>
    </div>
  );
}

function RoundButton({ label, icon: Icon, onClick, className, guide }) {
  return (
    <Button variant="ghost" size="icon" aria-label={label} title={label} data-guide={guide} onClick={onClick} className={`h-10 w-10 rounded-full ${className}`}>
      <Icon className="h-5 w-5" />
    </Button>
  );
}

function SearchBox({ value, onChange, placeholder, guide }) {
  return (
    <div data-guide={guide} className="shrink-0 px-4 pt-3 sm:px-6 sm:pt-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
        <Input
          type="text"
          placeholder={placeholder}
          aria-label={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 w-full rounded-full border border-gray-300 bg-gray-50 pl-11 pr-11 text-sm text-gray-900 hover:bg-white focus:border-green-500 focus:bg-white focus:ring-green-500"
        />
        {value && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => onChange('')}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-400 hover:text-gray-500"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>
    </div>
  );
}

export default function Friends() {
  const navigate = useNavigate();
  const { conversations } = useChat();
  // Friends whose one-to-one chat has something unread.
  const unreadFrom = new Set(
    (conversations || [])
      .filter((c) => c.type === 'direct' && c.unread > 0)
      .flatMap((c) => c.members?.map((m) => m._id) || []),
  );
  const [friends, setFriends] = useState([]);
  const [friendFilter, setFriendFilter] = useState('');
  const [receivedRequests, setReceivedRequests] = useState([]);
  const [sentRequests, setSentRequests] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [suggested, setSuggested] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setError(null);
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsLoading(false);
      return undefined;
    }
    let cancelled = false;
    setIsLoading(true);
    const timer = setTimeout(async () => {
      const { data, error } = await searchUsers(searchQuery);
      if (cancelled) return; // a newer search has started
      setIsLoading(false);
      if (error) setError(error);
      else setSearchResults(data.map(toPerson));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  // People to show in Find Friends before anything is typed.
  useEffect(() => {
    SearchService.suggestions()
      .then((data) => setSuggested((data.people || []).map(toPerson)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      const [friendsRes, pendingRes, sentRes] = await Promise.all([
        getFriends(),
        getPendingRequests(),
        getSentRequests(),
      ]);

      if (friendsRes.data) {
        setFriends(friendsRes.data);
      }

      if (pendingRes.data) {
        setReceivedRequests(pendingRes.data);
      }

      if (sentRes.data) {
        setSentRequests(sentRes.data);
      }
    };

    fetchData();
  }, []);

  const handleProfileClick = (username) => {
    navigate(`/profile/${username}`);
  };

  const handleSendRequest = async (user) => {
    const { success, data, error } = await sendFriendRequest(user.id);
    if (success) {
      const newRequest = {
        id: data.request_id,
        receiver: {
          id: user.id,
          name: user.name,
          username: user.username,
          avatar: user.avatar,
          profile: user.profile,
        },
        created_at: new Date().toISOString(),
      };
      setSentRequests((prev) => [...prev, newRequest]);
    } else {
      console.error(error);
    }
  };


  const handleAcceptRequest = async (request) => {
    const { success, error } = await acceptFriendRequest(request.id);
    if (success) {
      setFriends((prev) => [...prev, request.sender]);
      setReceivedRequests((prev) => prev.filter((req) => req.id !== request.id));
    } else {
      console.error(error);
    }
  };

  const handleDeclineRequest = async (request) => {
    const { success, error } = await declineFriendRequest(request.id);
    if (success) {
      setReceivedRequests((prev) => prev.filter((req) => req.id !== request.id));
    } else {
      console.error(error);
    }
  };

  const handleCancelSentRequest = async (request) => {
    const { success, error } = await cancelFriendRequest(request.id);
    if (success) {
      setSentRequests((prev) => prev.filter((req) => req.id !== request.id));
    } else {
      console.error(error);
    }
  };

  const handleUnfriend = async (userId) => {
    const { success, error } = await unfriendUser(userId);
    if (success) {
      setFriends((prev) => prev.filter((friend) => friend.id !== userId));
    } else {
      console.error(error);
    }
  };

  const filterText = friendFilter.trim().toLowerCase();
  const visibleFriends = friends.filter(
    (f) => !filterText || [f.name, f.username].some((t) => t?.toLowerCase().includes(filterText)),
  );

  // The right button for someone in Find Friends.
  const relationButton = (user) => {
    const sent = sentRequests.find((r) => r.receiver.id === user.id);
    const received = receivedRequests.find((r) => r.sender.id === user.id);
    if (friends.some((f) => f.id === user.id)) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 text-sm font-medium text-green-700">
          <UserCheck className="h-4 w-4" /> Friends
        </span>
      );
    }
    if (sent) {
      return (
        <Button
          variant="outline"
          aria-label={`Cancel request to ${user.name}`}
          onClick={() => handleCancelSentRequest(sent)}
          className={`${PILL} text-gray-600`}
        >
          Requested
        </Button>
      );
    }
    if (received) {
      return (
        <Button onClick={() => handleAcceptRequest(received)} className={`${PILL} bg-green-600 text-white hover:bg-green-700`}>
          Accept
        </Button>
      );
    }
    return (
      <Button
        aria-label={`Add ${user.name}`}
        data-guide="friend-add"
        onClick={() => handleSendRequest(user)}
        className={`${PILL} bg-green-600 text-white hover:bg-green-700`}
      >
        <UserPlus className="mr-1.5 h-4 w-4" /> Add
      </Button>
    );
  };

  const typed = searchQuery.trim();
  const newPeople = suggested.filter((p) => !friends.some((f) => f.id === p.id));

  return (
    <div className="sm:p-8">
      <Tabs defaultValue="friends" className={FRAME} data-friends-frame>
        <div className="shrink-0 border-b border-gray-100 px-4 pb-3 pt-4 sm:px-6 sm:pb-4">
          <div className="mb-3 flex items-center justify-between sm:mb-4">
            <h1 className="text-2xl font-bold text-gray-900">Your Network</h1>
            <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-800">
              {friends.length} {friends.length === 1 ? 'Friend' : 'Friends'}
            </span>
          </div>
          <TabsList className="grid h-11 w-full grid-cols-3 gap-1 rounded-2xl bg-gray-100 p-1">
            <TabsTrigger value="friends" className={TAB}>
              <Users className="mr-2 hidden h-4 w-4 sm:inline-block" />
              Friends
            </TabsTrigger>
            <TabsTrigger value="requests" data-guide="friends-requests" className={TAB}>
              <Clock className="mr-2 hidden h-4 w-4 sm:inline-block" />
              Requests
              <PendingRequestsBadge count={receivedRequests.length} className="ml-1.5" />
            </TabsTrigger>
            <TabsTrigger value="search" data-guide="friends-find" className={TAB}>
              <Search className="mr-2 hidden h-4 w-4 sm:inline-block" />
              Find Friends
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="friends" className={PANEL}>
          {friends.length > 5 && (
            <SearchBox value={friendFilter} onChange={setFriendFilter} placeholder="Search your friends" />
          )}
          <div className={LIST}>
            <AnimatePresence initial={false}>
              {visibleFriends.map((friend) => (
                <PersonRow key={friend.id} person={friend} onOpen={handleProfileClick} unread={unreadFrom.has(friend.id)}>
                  <RoundButton
                    label={`Message ${friend.name}`}
                    icon={MessageCircle}
                    onClick={() => openChatWith(friend.id)}
                    className="bg-green-50 text-green-700 hover:bg-green-100"
                  />
                  <RoundButton
                    label={`Unfriend ${friend.name}`}
                    icon={UserMinus}
                    guide="friend-remove"
                    onClick={() => handleUnfriend(friend.id)}
                    className="text-gray-400 hover:bg-red-50 hover:text-red-500"
                  />
                </PersonRow>
              ))}
            </AnimatePresence>
            {friends.length > 0 && !visibleFriends.length && (
              <EmptyState icon={Search} title="No matches">None of your friends match "{friendFilter.trim()}".</EmptyState>
            )}
            {!friends.length && (
              <EmptyState icon={Users} title="No friends yet">Look for people you know in the Find Friends tab.</EmptyState>
            )}
          </div>
        </TabsContent>

        <TabsContent value="requests" className={PANEL}>
          <div className={LIST}>
            {receivedRequests.length > 0 && <SectionTitle>Received</SectionTitle>}
            <AnimatePresence initial={false}>
              {receivedRequests.map((request) => (
                <PersonRow key={request.id} person={request.sender} onOpen={handleProfileClick}>
                  <RoundButton
                    label={`Accept ${request.sender.name}`}
                    icon={Check}
                    guide="request-accept"
                    onClick={() => handleAcceptRequest(request)}
                    className="bg-green-600 text-white hover:bg-green-700 hover:text-white"
                  />
                  <RoundButton
                    label={`Decline ${request.sender.name}`}
                    icon={X}
                    onClick={() => handleDeclineRequest(request)}
                    className="bg-gray-100 text-gray-600 hover:bg-red-50 hover:text-red-500"
                  />
                </PersonRow>
              ))}
            </AnimatePresence>
            {sentRequests.length > 0 && <SectionTitle>Sent</SectionTitle>}
            <AnimatePresence initial={false}>
              {sentRequests.map((request) => (
                <PersonRow key={request.id} person={request.receiver} onOpen={handleProfileClick}>
                  <Button
                    variant="outline"
                    aria-label={`Cancel request to ${request.receiver.name}`}
                    onClick={() => handleCancelSentRequest(request)}
                    className={`${PILL} text-gray-600 hover:bg-red-50 hover:text-red-700`}
                  >
                    Cancel
                  </Button>
                </PersonRow>
              ))}
            </AnimatePresence>
            {!receivedRequests.length && !sentRequests.length && (
              <EmptyState icon={Clock} title="No pending requests">Friend requests you send or receive show up here.</EmptyState>
            )}
          </div>
        </TabsContent>

        <TabsContent value="search" className={PANEL}>
          <SearchBox value={searchQuery} onChange={setSearchQuery} placeholder="Search by name or username" guide="friends-search" />
          <div className={LIST}>
            {!typed ? (
              newPeople.length ? (
                <>
                  <SectionTitle>New on CourseHub</SectionTitle>
                  {newPeople.map((user) => (
                    <PersonRow key={user.id} person={user} onOpen={handleProfileClick}>
                      {relationButton(user)}
                    </PersonRow>
                  ))}
                </>
              ) : (
                <EmptyState icon={Search} title="Find classmates">Type a name or username to get started.</EmptyState>
              )
            ) : isLoading ? (
              <div role="status" aria-label="Searching" className="flex flex-1 items-center justify-center py-10">
                <span className="h-8 w-8 animate-spin rounded-full border-4 border-green-500 border-t-transparent" />
              </div>
            ) : error ? (
              <p className="py-10 text-center text-sm text-red-500">{error}</p>
            ) : searchResults.length ? (
              searchResults.map((user) => (
                <PersonRow key={user.id} person={user} onOpen={handleProfileClick}>
                  {relationButton(user)}
                </PersonRow>
              ))
            ) : (
              <EmptyState icon={Search} title="No results found">Check the spelling, or try a username.</EmptyState>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
