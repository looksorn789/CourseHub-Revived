import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Header from "../components/layout/Header";
import Sidebar from "../components/layout/SideBar";
import { Inbox, NewChat, Thread } from "../components/chat/ChatPanel";
import { useChat } from "../context/ChatContext";
import ChatService from "../services/chatService";

/**
 * The full chat page: your chats on the left, the open one on the right. The
 * same list and chats as the small panel (shared ChatContext).
 * /messages/:conversationId opens a conversation directly.
 */
function MessagesPage() {
  const navigate = useNavigate();
  const { conversationId } = useParams();
  const { conversations, refresh, closePanel } = useChat();
  const [composing, setComposing] = useState(false);
  const [fallback, setFallback] = useState(null); // conversation not in the list yet

  // Only one chat surface at a time: close the small panel here.
  useEffect(() => closePanel(), [closePanel]);

  const selected = useMemo(
    () => (conversations || []).find((c) => c._id === conversationId) || (fallback?._id === conversationId ? fallback : null),
    [conversations, conversationId, fallback],
  );

  // Deep link to a conversation that isn't loaded yet.
  useEffect(() => {
    if (!conversationId || selected || conversations === null) return;
    ChatService.getConversation(conversationId).then(({ data }) => {
      if (data) setFallback(data);
      else navigate("/messages", { replace: true });
    });
  }, [conversationId, selected, conversations, navigate]);

  const open = useCallback(
    (conv) => {
      setComposing(false);
      navigate(`/messages/${conv._id}`);
    },
    [navigate],
  );
  const compose = () => {
    setComposing(true);
    navigate("/messages");
  };

  const showRightOnPhone = composing || Boolean(conversationId);

  return (
    <div className={`flex h-dvh flex-col bg-[color:var(--desk)] sm:pb-[var(--lesson-space,0px)] ${showRightOnPhone ? "" : "pb-[calc(6rem+var(--lesson-space,0px))]"}`}>
      <Header />
      <div className="mx-auto flex min-h-0 w-full max-w-[90rem] flex-1">
        <aside className="hidden w-64 shrink-0 overflow-y-auto xl:block">
          <Sidebar />
        </aside>
        <section
          aria-label="Your chats"
          className={`w-full border-[color:var(--rule)] sm:block sm:w-80 sm:shrink-0 sm:border-x ${showRightOnPhone ? "hidden" : ""}`}
        >
          <Inbox conversations={conversations} selectedId={conversationId} onSelect={open} onNew={compose} />
        </section>
        <main className={`min-w-0 flex-1 border-[color:var(--rule)] sm:block xl:border-r ${showRightOnPhone ? "" : "hidden"}`}>
          {composing ? (
            <div className="mx-auto h-full max-w-xl">
              <NewChat
                onBack={() => setComposing(false)}
                onStarted={(conv) => {
                  refresh();
                  setFallback(conv);
                  open(conv);
                }}
              />
            </div>
          ) : selected ? (
            <Thread key={selected._id} conversation={selected} onBack={() => navigate("/messages")} backOnlyOnPhone onRead={refresh} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <p className="font-display text-xl font-semibold text-gray-900">Pick a chat to read it here</p>
              <button type="button" onClick={compose} className="mt-2 font-semibold text-green-800 underline underline-offset-2">
                or write a new message
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default MessagesPage;
