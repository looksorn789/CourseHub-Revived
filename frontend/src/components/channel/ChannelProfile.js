import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-toastify';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/Avatar';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { Plus, Check, ChevronDown, Hash, Pencil, Pin, PinOff } from 'lucide-react';
import { Post } from '../posts/Post';
import { PostModal } from '../posts/PostModal';
import { FullPostModal } from '../posts/FullPostModal';
import { ChannelSidebar } from './ChannelSidebar';
import { EditChannelModal } from './EditChannelModal';
import ConfirmDeleteDialog from '../ui/ConfirmDeleteDialog';
import { applyPostImageChanges } from '../posts/PostImages';
import { transformPost } from '../../utils/postTransform';
import { getCached, invalidateCached, setCached } from '../../utils/queryCache';
import { ChannelImageHoverEdit, DEFAULT_CHANNEL_BANNER, DEFAULT_CHANNEL_ICON } from './ChannelImagePicker';
import { forumService } from '../../services/forumService';
import PostService from '../../services/postService';
import { getUserProfile } from '../../services/profileService';
import { generateAvatarSvg } from '../../utils/avatarUtils';


const LoadingState = () => (
  <div className="max-w-7xl mx-auto px-4 py-8">
    <div className="animate-pulse">
      <div className="w-full h-60 sm:h-72 lg:h-80 bg-gray-200 rounded-3xl mb-16"></div>
      <div className="flex justify-between items-center mb-8">
        <div className="flex items-center space-x-4">
          <div className="h-20 w-20 shrink-0 sm:h-36 sm:w-36 bg-gray-200 rounded-full"></div>
          <div className="h-8 w-40 sm:w-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    </div>
  </div>
);



export function ChannelProfile() {
  const { slug } = useParams();
  const navigate = useNavigate();
  // ?post=<id> (e.g. from search) opens that post once the channel loads.
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedPostId = searchParams.get('post');
  
  const [isJoined, setIsJoined] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [selectedPost, setSelectedPost] = useState(null);
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [channelData, setChannelData] = useState(null);
  const [channelPosts, setChannelPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [currentUser, setCurrentUser] = useState({
    name: "",
    username: "",
    avatarUrl: "",
    initials: ""
  });
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const transformForumData = (forumData) => {
    if (!forumData) return null;
    
    return {
      _id: forumData._id || '',
      name: forumData.name || 'Untitled Channel',
      description: forumData.description || '',
      member_count: forumData.member_count || 0,
      category: forumData.category || '',
      visibility: forumData.visibility || 'public',
      creator_id: forumData.creator_id || '',
      slug: forumData.slug || '',
      // Signed-in viewer's relationship to the channel (computed by the API).
      viewer: forumData.viewer || { is_member: false, role: null, is_owner: false, can_edit: false, is_pinned: false },
      tags: Array.isArray(forumData.tags) ? forumData.tags : [],
      rules: forumData.rules ? forumData.rules.split('\n').filter(rule => rule.trim()) : [],
      avatar_url: forumData.avatar_url || null,
      banner_url: forumData.banner_url || null,
      bannerImage: forumData.banner_url || DEFAULT_CHANNEL_BANNER,
      profileImage: forumData.avatar_url || DEFAULT_CHANNEL_ICON,
      created_at: forumData.created_at || new Date().toISOString(),
      updated_at: forumData.updated_at || new Date().toISOString(),
      metadata: forumData.metadata || { views: 0, trending_score: 0 }
    };
  };

  const fetchPostsWithUserData = async (forumId, forumName, page = 1, forumSlug) => {
    try {
      const postsResponse = await PostService.getForumPosts(forumId, page);
      
      if (!postsResponse.data?.posts) {
        throw new Error('Invalid posts response');
      }

      const transformedPosts = await Promise.all(
        postsResponse.data.posts.map(post => transformPost(post, forumName, forumSlug))
      );

      return {
        posts: transformedPosts,
        total: postsResponse.data.total || 0,
        page: postsResponse.data.page || 1,
        total_pages: postsResponse.data.total_pages || 1,
        per_page: postsResponse.data.per_page || 20
      };
    } catch (error) {
      console.error('Error fetching posts:', error);
      return {
        posts: [],
        total: 0,
        page: 1,
        total_pages: 1,
        per_page: 20
      };
    }
  };

  useEffect(() => {
    const fetchCurrentUser = async () => {
      try {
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

          setCurrentUser({
            name: fullName,
            username: username,
            avatarUrl: avatarUrl,
            initials: `${first_name?.[0] || ''}${last_name?.[0] || ''}`,
            id: data._id
          });
          setCurrentUserId(data._id);
        } else if (error) {
          console.error("Failed to fetch user data:", error);
        }
      } catch (error) {
        console.error("Error fetching user data:", error);
      }
    };

    fetchCurrentUser();
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 100);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const fetchChannelData = async () => {
      setError(null);
      // Show the cached channel and first page of posts instantly, then refresh.
      const cachedChannel = getCached(`channel:${slug}`);
      const cachedPosts = getCached(`channelposts:${slug}`);
      if (cachedChannel) {
        setChannelData(cachedChannel);
        setIsJoined(cachedChannel.viewer?.is_member);
        setLoading(false);
      } else {
        setLoading(true);
      }
      if (cachedPosts) {
        setChannelPosts(cachedPosts.posts);
        setHasMore(cachedPosts.hasMore);
        setPostsLoading(false);
      }
      try {
        const response = await forumService.getForumBySlug(slug);
        const transformedData = transformForumData(response);
        
        if (!transformedData) {
          throw new Error('Invalid channel data received');
        }

        setChannelData(transformedData);
        setCached(`channel:${slug}`, transformedData);
        setIsJoined(transformedData.viewer.is_member);
        // Show the channel now; posts fill in below when they arrive.
        setLoading(false);

        if (!cachedPosts) setPostsLoading(true);
        const postsData = await fetchPostsWithUserData(transformedData._id, transformedData.name, 1, transformedData.slug);
        setChannelPosts(postsData.posts);
        setCurrentPage(1);
        setTotalPages(Math.ceil(postsData.total / postsData.per_page));
        const more = postsData.page < postsData.total_pages;
        setHasMore(more);
        setCached(`channelposts:${slug}`, { posts: postsData.posts, hasMore: more });
        setPostsLoading(false);

      } catch (err) {
        console.error('Error fetching channel:', err);
        setError(err.message || 'Failed to load channel');
      } finally {
        setLoading(false);
        setPostsLoading(false);
      }
    };

    if (slug) {
      fetchChannelData();
    }
  }, [slug]);

  useEffect(() => {
    if (!linkedPostId || loading || postsLoading || !channelData) return;
    let cancelled = false;
    const openLinkedPost = async () => {
      let post = channelPosts.find((p) => p.id === linkedPostId);
      if (!post) {
        try {
          const res = await PostService.getPost(linkedPostId);
          if (res?.data) post = await transformPost(res.data, channelData.name, channelData.slug);
        } catch (err) {
          toast.error('That post is no longer available.');
        }
      }
      if (!cancelled && post) setSelectedPost(post);
      if (!cancelled) setSearchParams({}, { replace: true });
    };
    openLinkedPost();
    return () => {
      cancelled = true;
    };
  }, [linkedPostId, loading, postsLoading, channelData, channelPosts, setSearchParams]);

  const loadMorePosts = async () => {
    if (loadingMore || !hasMore || !channelData) return;

    setLoadingMore(true);
    try {
      const nextPage = currentPage + 1;
      const postsData = await fetchPostsWithUserData(channelData._id, channelData.name, nextPage, channelData.slug);
      
      setChannelPosts(prevPosts => [...prevPosts, ...postsData.posts]);
      setCurrentPage(nextPage);
      setHasMore(postsData.page < postsData.total_pages);
    } catch (err) {
      console.error('Error loading more posts:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleCreatePost = async (postData) => {
    if (!channelData?._id) return;

    try {
      const response = await PostService.createPost(channelData._id, postData);
      
      if (response.data.success === false) {
        throw new Error(response.data.details || 'Failed to create post');
      }
      const created = response.data.data;
      const createdId = created._id || created.id;
      const { images, errors } = await applyPostImageChanges(createdId, postData.imageChanges);
      if (images) created.images = images;
      errors.forEach((msg) => toast.error(`Photo upload failed: ${msg}`));

      const transformedPost = await transformPost(created, channelData.name, channelData.slug);
      setChannelPosts(prevPosts => [transformedPost, ...prevPosts]);
      invalidateCached('posts:', 'channelposts:');
      setIsPostModalOpen(false);
    } catch (err) {
      throw new Error(err.response?.data?.details || err.message || 'Failed to create post');
    }
  };

  const handleEditPost = async (postId, updatedData) => {
    try {
      const response = await PostService.updatePost(postId, updatedData);
      
      if (!response.success) {
        throw new Error(response.details || 'Failed to update post');
      }

      const updated = response.data;
      const { images, errors } = await applyPostImageChanges(postId, updatedData.imageChanges);
      if (images) updated.images = images;
      errors.forEach((msg) => toast.error(`Photo change failed: ${msg}`));

      const previous = channelPosts.find((p) => p.id === postId);
      const transformedPost = {
        ...(await transformPost(updated, channelData.name, channelData.slug)),
        // The update response has no reactions; keep the ones we have.
        reactionCounts: previous?.reactionCounts || {},
        myReaction: previous?.myReaction || null,
      };
      invalidateCached('posts:', 'channelposts:');
      setChannelPosts(prevPosts =>
        prevPosts.map(post =>
          post.id === postId ? transformedPost : post
        )
      );

      toast.success('Post updated successfully!');
    } catch (err) {
      console.error('Error updating post:', err);
      toast.error(err.message || 'Failed to update post');
      throw err;
    }
  };
  
  const handleDeletePost = async (postId) => {
    try {      
      if (!postId) {
        throw new Error('Post ID is required for deletion');
      }

      const response = await PostService.deletePost(postId);
      
      if (response.success) {
        setChannelPosts(prevPosts => prevPosts.filter(post => post.id !== postId));
        invalidateCached('posts:', 'channelposts:');
        toast.success('Post deleted successfully');
      } else {
        throw new Error(response.error || 'Failed to delete post');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to delete post');
      throw err;
    }
  };

  const handleChannelSaved = (updated) => {
    setChannelData((prev) => ({
      ...prev,
      name: updated.name ?? prev.name,
      description: updated.description ?? prev.description,
      category: updated.category ?? prev.category,
      rules: typeof updated.rules === 'string'
        ? updated.rules.split('\n').filter((rule) => rule.trim())
        : prev.rules,
      slug: updated.slug || prev.slug,
      ...('avatar_url' in updated && {
        avatar_url: updated.avatar_url,
        profileImage: updated.avatar_url || DEFAULT_CHANNEL_ICON,
      }),
      ...('banner_url' in updated && {
        banner_url: updated.banner_url,
        bannerImage: updated.banner_url || DEFAULT_CHANNEL_BANNER,
      }),
    }));
    toast.success('Channel updated');
    // Renaming changes the slug, so move to the channel's new address.
    if (updated.slug && updated.slug !== slug) {
      navigate(`/channel/${updated.slug}`, { replace: true });
    }
  };

  const handleDeleteChannel = async () => {
    const { error: deleteError } = await forumService.deleteForum(channelData._id);
    if (deleteError) throw new Error(deleteError);
    toast.success(`${channelData.name} was deleted`);
    navigate('/home', { replace: true });
  };

  const [pinBusy, setPinBusy] = useState(false);
  const isPinned = Boolean(channelData?.viewer?.is_pinned);
  const togglePin = async () => {
    if (!channelData?._id) return;
    setPinBusy(true);
    const { error: pinError } = await forumService.setPinned(channelData._id, !isPinned);
    setPinBusy(false);
    if (pinError) {
      toast.error(pinError);
      return;
    }
    setChannelData((prev) => ({ ...prev, viewer: { ...prev.viewer, is_pinned: !isPinned } }));
    toast.success(isPinned ? 'Unpinned from your dashboard' : 'Pinned to your dashboard');
  };

  const handleJoinChannel = async () => {
    if (!channelData?._id) return;

    try {
      const action = isJoined ? 'leave' : 'join';
      await forumService.updateMembership(channelData._id, action);
      setIsJoined(!isJoined);
      setChannelData(prevData => ({
        ...prevData,
        member_count: isJoined ? prevData.member_count - 1 : prevData.member_count + 1
      }));
    } catch (err) {
      console.error('Error updating membership:', err);
    }
  };

  if (loading) return <LoadingState />;
  if (error) {
    return (
      <div className="px-4 py-24 text-center">
        <p className="text-lg font-semibold text-gray-800">This channel isn't available</p>
        <p className="mt-1 text-sm text-gray-500">It may have been deleted, or it's private. ({error})</p>
      </div>
    );
  }
  if (!channelData) return <div className="text-center py-8">Channel not found</div>;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="relative">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
        >
          <img
            src={channelData.bannerImage}
            alt={`${channelData.name} Banner`}
            fetchpriority="high"
            decoding="async"
            className="w-full h-60 sm:h-72 lg:h-80 object-cover rounded-3xl shadow-lg bg-green-100"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/30 to-transparent rounded-3xl"></div>
          {channelData.viewer.can_edit && (
            <ChannelImageHoverEdit kind="banner" channelId={channelData._id} onSaved={handleChannelSaved} className="rounded-3xl pb-32" />
          )}
        </motion.div>
        <motion.div 
          // Clicks beside the icon go through to the banner.
          className="pointer-events-none absolute -bottom-12 left-4 right-4 sm:left-8 flex items-end space-x-3 sm:space-x-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.5 }}
        >
          <div className="pointer-events-auto relative shrink-0 rounded-full">
            <Avatar className="h-28 w-28 sm:h-32 sm:w-32 lg:h-36 lg:w-36 border-4 border-white shadow-lg rounded-full">
              <AvatarImage src={channelData.profileImage} alt={channelData.name} />
              <AvatarFallback>{channelData.name[0]}</AvatarFallback>
            </Avatar>
            {channelData.viewer.can_edit && (
              <ChannelImageHoverEdit kind="avatar" channelId={channelData._id} onSaved={handleChannelSaved} className="m-1 rounded-full" />
            )}
          </div>
          {/* The margin keeps the white text on the banner, above its bottom edge. */}
          <div className="mb-14 min-w-0">
            <h1 className="line-clamp-2 text-2xl leading-tight sm:text-4xl lg:text-5xl font-bold text-white shadow-sm mb-1 sm:mb-2">{channelData.name}</h1>
            <div className="flex items-center text-sm text-white/80">
              <Hash className="h-4 w-4 mr-1" />
              <span>{channelData.category}</span>
            </div>
          </div>
        </motion.div>
      </div>

      <div className="mt-3 mb-6 flex flex-col gap-3 sm:mt-4 sm:mb-10 sm:flex-row sm:items-center sm:justify-end">
        {/* On phones this row sits beside the overhanging icon. */}
        <div className="flex min-h-10 items-start justify-end sm:min-h-0">
          {channelData.viewer.is_owner && (
            <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-800">
              You own this channel
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex">
        <Button
          type="button"
          aria-pressed={isPinned}
          data-guide="channel-pin"
          disabled={pinBusy}
          onClick={togglePin}
          title={isPinned ? "Unpin from your dashboard" : "Pin to your dashboard"}
          className={`h-11 px-4 rounded-full text-base font-semibold flex items-center border transition-colors ${
            isPinned
              ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
          }`}
        >
          {isPinned ? <PinOff className="w-4 h-4 mr-2" /> : <Pin className="w-4 h-4 mr-2" />}
          <span>{isPinned ? 'Pinned' : 'Pin'}</span>
        </Button>
        {channelData.viewer.can_edit ? (
          <Button
            className="h-11 px-4 sm:px-6 rounded-full text-base font-semibold flex items-center bg-green-600 text-white hover:bg-green-700"
            onClick={() => setIsEditOpen(true)}
            data-guide="channel-edit"
          >
            <Pencil className="w-5 h-5 mr-2" />
            <span>Edit Channel</span>
          </Button>
        ) : (
        <Button
          className={`h-11 px-4 sm:px-6 rounded-full text-base font-semibold transition-all duration-300 flex items-center space-x-2 ${
            isJoined
              ? 'bg-green-100 text-green-800 hover:bg-green-200'
              : 'bg-green-600 text-white hover:bg-green-700'
          }`}
          onClick={handleJoinChannel}
        >
          {isJoined ? (
            <>
              <Check className="w-5 h-5 mr-2" />
              <span>Joined</span>
            </>
          ) : (
            <>
              <Plus className="w-5 h-5 mr-2" />
              <span>Join</span>
            </>
          )}
        </Button>
        )}
        </div>
      </div>
      <EditChannelModal
        channel={channelData}
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        onSaved={handleChannelSaved}
        onDelete={channelData.viewer.is_owner ? () => {
          setIsEditOpen(false);
          setIsDeleteOpen(true);
        } : undefined}
      />
      <ConfirmDeleteDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="Delete this channel?"
        confirmText={channelData.name}
        label="Channel name"
        onDelete={handleDeleteChannel}
      >
        Every post, comment and photo in it will be gone for good, for all its members. Posts shared from it also
        disappear from chats.
      </ConfirmDeleteDialog>

      <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
        <div className="min-w-0 flex-grow max-w-3xl">
          <div className="flex items-center space-x-2 sm:space-x-4 mb-6 bg-white rounded-full shadow-md p-2 border border-gray-200 hover:shadow-lg transition-shadow duration-300">
            <Avatar className="h-10 w-10">
              <AvatarImage src={currentUser.avatarUrl} alt={currentUser.name} />
              <AvatarFallback>{currentUser.initials || '?'}</AvatarFallback>
            </Avatar>
            <Input
              placeholder="Let's share what's going on your mind..."
              className="flex-grow bg-transparent border-none text-sm focus:ring-0 focus:outline-none"
              onClick={() => setIsPostModalOpen(true)}
            />
            <Button
              data-guide="post-new"
              onClick={() => setIsPostModalOpen(true)}
              className="shrink-0 bg-green-600 text-white hover:bg-green-700 rounded-full px-4 sm:px-6 py-2 font-semibold transition-colors duration-300"
            >
              Post
            </Button>
          </div>
          
          {postsLoading && (
            <div className="space-y-4" aria-label="Loading posts">
              {[0, 1, 2].map((i) => (
                <div key={i} className="animate-pulse rounded-2xl border border-gray-100 bg-white p-6">
                  <div className="mb-4 flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-gray-200" />
                    <div className="h-4 w-32 rounded bg-gray-200" />
                  </div>
                  <div className="mb-2 h-5 w-2/3 rounded bg-gray-200" />
                  <div className="h-4 w-full rounded bg-gray-100" />
                </div>
              ))}
            </div>
          )}
          {!postsLoading && channelPosts.length === 0 && (
            <div className="rounded-2xl border border-dashed border-green-200 bg-green-50/50 px-6 py-10 text-center">
              <p className="font-semibold text-gray-800">No posts yet</p>
              <p className="mt-1 text-sm text-gray-500">Start the conversation with the Post button above.</p>
            </div>
          )}
          <AnimatePresence>
            {channelPosts.map((post) => (
              <Post 
                key={post.id} 
                post={post} 
                onClick={() => setSelectedPost(post)}
                showChannelHash={false}
                onEdit={handleEditPost}
                onDelete={handleDeletePost}
                currentUserId={currentUserId}
              />
            ))}
          </AnimatePresence>

          {hasMore && (
            <div className="text-center mt-4">
              <Button
                onClick={loadMorePosts}
                disabled={loadingMore}
                className="bg-green-50 text-green-600 hover:bg-green-100"
              >
                {loadingMore ? 'Loading...' : 'Load More Posts'}
              </Button>
            </div>
          )}
        </div>
        <ChannelSidebar channelData={channelData} />
      </div>

      <AnimatePresence>
        {selectedPost && (
          <FullPostModal
            post={selectedPost}
            isOpen={!!selectedPost}
            onClose={() => setSelectedPost(null)}
            currentUserId={currentUserId}
          />
        )}
      </AnimatePresence>

      <PostModal
        isOpen={isPostModalOpen}
        onClose={() => setIsPostModalOpen(false)}
        onSubmit={handleCreatePost}
      />

      <motion.div 
        className={`fixed bottom-28 right-6 sm:bottom-8 sm:right-8 transition-all duration-300 ${scrolled ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        initial={{ y: 100 }}
        animate={{ y: scrolled ? 0 : 100 }}
        transition={{ duration: 0.3 }}
      >
        <Button
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="rounded-full bg-green-600 text-white hover:bg-green-700 transition-colors duration-200 p-3"
        >
          <ChevronDown className="h-6 w-6 transform rotate-180" />
        </Button>
      </motion.div>
    </div>
  );
}