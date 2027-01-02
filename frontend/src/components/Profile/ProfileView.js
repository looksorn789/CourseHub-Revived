import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Loader2, MessageSquare, MoreHorizontal, Pencil, UserX } from "lucide-react";
import { toast } from "react-toastify";
import { getUserByUsername, getUserProfile } from "../../services/profileService";
import { getFriendshipStatus } from "../../services/friendsService";
import PostService from "../../services/postService";
import { avatarDataUrl } from "../../utils/avatarUtils";
import { invalidateCached } from "../../utils/queryCache";
import { openChatWith } from "../../services/chatService";
import PostStream, { PER_PAGE } from "../posts/PostStream";
import BlockUserDialog from "../ui/BlockUserDialog";
import BookLoader from "../ui/BookLoader";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/DropdownMenu";
import FriendButton, { OUTLINE } from "./FriendButton";
import ProfileEditor from "./ProfileEditor";

const DETAILS = [
  ["interests", "Interests"],
  ["clubs", "Clubs"],
  ["awards", "Awards"],
  ["certifications", "Certifications"],
];
const asList = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);

/** "Biology at Berea College · Class of 2027", with whatever parts there are. */
function studies({ school, major, graduation_date: graduation }) {
  const year = graduation && new Date(graduation).getFullYear();
  return [major && school ? `${major} at ${school}` : major || school, year && `Class of ${year}`].filter(Boolean).join(" · ");
}

/** /profile/:username - anyone's profile. Your own can be edited right here. */
export default function ProfileView() {
  const { username } = useParams();
  const navigate = useNavigate();
  const [blockOpen, setBlockOpen] = useState(false);
  const [userData, setUserData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isMissing, setIsMissing] = useState(false); // as opposed to a failed request
  const [friendship, setFriendship] = useState(null); // { status, request_id, friend_count }
  const [postCount, setPostCount] = useState(null);
  const [editing, setEditing] = useState(null); // { profile, focusOn } while you edit
  const [opening, setOpening] = useState(false);
  const editButton = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setUserData(null);
    setFriendship(null);
    setPostCount(null);
    setEditing(null);
    getUserByUsername(username).then(({ data, missing }) => {
      if (cancelled) return;
      setUserData(data);
      setIsMissing(Boolean(missing));
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [username]);

  const userId = userData?._id;
  const loadFriendship = useCallback(async () => {
    if (!userId) return;
    const { data } = await getFriendshipStatus(userId);
    if (data) setFriendship(data);
  }, [userId]);
  useEffect(() => {
    loadFriendship();
  }, [loadFriendship]);

  const loadPosts = useCallback(
    async (page) => (await PostService.getUserPosts(userId, page, PER_PAGE)).data,
    [userId],
  );

  // Your own copy has what others never see, such as your GPA.
  const edit = async (focusOn) => {
    setOpening(true);
    const { data, error } = await getUserProfile();
    setOpening(false);
    if (error) toast.error("Couldn't open your profile for editing. Please try again.");
    else if (data.username === userData.username) setEditing({ profile: data.profile || {}, focusOn });
  };
  const handleSaved = (changes) => {
    setUserData((prev) => ({ ...prev, profile: { ...prev.profile, ...changes } }));
    invalidateCached("profile:", "posts:");
    window.dispatchEvent(new Event("profile-saved")); // the header shows you too
  };
  const closeEditor = () => {
    setEditing(null);
    window.scrollTo(0, 0);
    setTimeout(() => editButton.current?.focus({ preventScroll: true }));
  };

  if (isLoading) return <BookLoader className="min-h-[60vh]" />;
  if (!userData) {
    return (
      <div className="px-4 py-24 text-center">
        <h1 className="font-display text-xl font-semibold text-gray-900">{isMissing ? "This profile isn't available" : "Couldn't load this profile"}</h1>
        <p className="mt-2 text-sm text-gray-600">
          {isMissing ? `@${username} may have changed their username.` : "Check your connection and refresh the page."}
        </p>
      </div>
    );
  }

  if (editing) {
    return (
      <ProfileEditor username={userData.username} profile={editing.profile} focusOn={editing.focusOn} onSaved={handleSaved} onClose={closeEditor} />
    );
  }

  const p = userData.profile || {};
  const name = `${p.first_name || ""} ${p.last_name || ""}`.trim() || userData.username;
  const shortName = p.first_name || userData.username;
  const isSelf = friendship?.status === "self";
  const isDeleted = Boolean(userData.deleted);
  const friends = isDeleted ? null : friendship?.friend_count; // null: this person hides it
  const details = DETAILS.map(([field, label]) => [label, asList(p[field])]).filter(([, items]) => items.length);

  return (
    <>
      <header className="px-4 pt-8 sm:pt-10">
        <div className="flex items-center gap-5 sm:gap-7">
          <img
            src={avatarDataUrl(p.avatar_config, userData.username)}
            alt=""
            className="h-20 w-20 shrink-0 rounded-full bg-green-100 sm:h-28 sm:w-28"
          />
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-green-900 [overflow-wrap:anywhere] sm:text-4xl">{name}</h1>
            <p className="mt-1 text-sm text-gray-600">
              {!isDeleted && `@${userData.username}`}
              {typeof friends === "number" && ` · ${friends.toLocaleString()} ${friends === 1 ? "friend" : "friends"}`}
            </p>
          </div>
        </div>

        {studies(p) && <p className="mt-5 font-medium text-gray-800">{studies(p)}</p>}
        {p.bio && <p className="mt-2 whitespace-pre-line leading-relaxed text-gray-700 [overflow-wrap:anywhere]">{p.bio}</p>}

        <div className="mt-5 flex min-h-10 flex-wrap gap-2">
          {isSelf && (
            <button ref={editButton} type="button" data-guide="profile-edit" disabled={opening} onClick={() => edit()} className={OUTLINE}>
              {opening ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Pencil className="h-4 w-4" aria-hidden="true" />}
              Edit profile
            </button>
          )}
          {isDeleted && <p className="text-gray-700">This account no longer exists.</p>}
          {friendship && !isSelf && !isDeleted && (
            <>
              <FriendButton
                userId={userId}
                name={shortName}
                status={friendship.status}
                requestId={friendship.request_id}
                onChanged={loadFriendship}
              />
              <button type="button" onClick={() => openChatWith(userId)} className={OUTLINE}>
                <MessageSquare className="hidden h-4 w-4 sm:block" aria-hidden="true" />
                Message
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger aria-label="More options" className={`${OUTLINE} !px-2.5`}>
                  <MoreHorizontal className="h-5 w-5" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setBlockOpen(true)} className="cursor-pointer text-red-600">
                    <UserX className="mr-2 h-4 w-4" />
                    Block {shortName}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <BlockUserDialog userId={userId} name={name} open={blockOpen} onOpenChange={setBlockOpen} onBlocked={() => navigate("/home")} />
            </>
          )}
        </div>

        {details.length > 0 ? (
          <dl className="mt-8 border-t border-[color:var(--rule)] text-sm leading-relaxed">
            {details.map(([label, items]) => (
              <div key={label} className="gap-4 border-b border-[color:var(--rule)] py-3 sm:flex">
                <dt className="w-32 shrink-0 text-gray-600">{label}</dt>
                <dd className="min-w-0 text-gray-800 [overflow-wrap:anywhere]">{items.join(", ")}</dd>
              </div>
            ))}
          </dl>
        ) : (
          isSelf && (
            <p className="mt-6 text-sm text-gray-600">
              <button type="button" disabled={opening} onClick={() => edit("own-topic")} className="font-semibold text-green-800 underline underline-offset-2">Add your interests, clubs and awards</button>, so people know what to talk to you about.
            </p>
          )
        )}

        <h2 className="mt-10 font-display text-xl font-semibold text-gray-900">
          Posts{postCount > 0 && <span className="ml-2 font-sans text-base font-normal text-gray-500">{postCount.toLocaleString()}</span>}
        </h2>
      </header>

      <PostStream
        key={userId}
        cacheKey={`user:${userId}`}
        loadPage={loadPosts}
        onTotal={setPostCount}
        empty={
          <p className="py-6 text-sm text-gray-600">{isSelf ? "You haven't posted yet." : isDeleted ? "No posts." : `${shortName} hasn't posted yet.`}</p>
        }
      />
    </>
  );
}
