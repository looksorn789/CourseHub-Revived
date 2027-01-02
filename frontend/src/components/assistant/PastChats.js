import { useState } from "react";
import { SquarePen, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { useAssistant } from "../../context/AssistantContext";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "../ui/Sheet";

const focusRing = "focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600";

function Confirm({ question, onYes, onNo }) {
  const [busy, setBusy] = useState(false);
  return (
    <div role="group" aria-label={question} className="flex items-center gap-1 py-2">
      <p className="min-w-0 flex-1 pl-3 text-sm text-gray-900">{question}</p>
      <button type="button" autoFocus onClick={onNo} className={`h-9 rounded-lg px-2 text-sm font-semibold text-gray-700 hover:bg-[color:var(--hover)] ${focusRing}`}>Keep</button>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await onYes();
          setBusy(false);
        }}
        className={`h-9 rounded-lg px-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 ${focusRing}`}
      >
        Delete
      </button>
    </div>
  );
}

/**
 * New chat, and your chats under it, one for each task. In the side menu on the
 * CourseAi page; on smaller screens in a sheet from the left (PastChats).
 */
export function ChatList({ onDone }) {
  const { chats, chatId, turns, waiting, openChat, newChat, deleteChat } = useAssistant();
  const [asking, setAsking] = useState(null); // the id to delete, or "all"

  const choose = async (id) => {
    onDone?.();
    const error = await openChat(id);
    if (error) toast.error(error);
  };
  const remove = async (id) => {
    const error = await deleteChat(id);
    if (error) toast.error(error);
    setAsking(null);
  };

  return (
    <section aria-label="Your chats">
      <button
        type="button"
        disabled={waiting}
        onClick={() => {
          newChat();
          onDone?.();
        }}
        className={`flex h-10 w-full items-center gap-3 rounded-xl px-4 text-sm font-semibold text-green-800 hover:bg-[color:var(--hover)] disabled:opacity-50 ${!chatId && !turns?.length ? "bg-[color:var(--hover)]" : ""} ${focusRing}`}
      >
        <SquarePen className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        New chat
      </button>

      {chats?.length > 0 && (
        <>
          <h2 className="px-4 pb-1 pt-5 text-sm font-medium text-gray-600">Your chats</h2>
          <ul className="space-y-0.5">
            {chats.map((chat) => (
              <li key={chat.id}>
                {asking === chat.id ? (
                  <Confirm question="Delete?" onYes={() => remove(chat.id)} onNo={() => setAsking(null)} />
                ) : (
                  <div className={`group flex items-center rounded-xl hover:bg-[color:var(--hover)] ${chat.id === chatId ? "bg-[color:var(--hover)]" : ""}`}>
                    <button
                      type="button"
                      disabled={waiting}
                      title={chat.title}
                      aria-current={chat.id === chatId || undefined}
                      onClick={() => choose(chat.id)}
                      className={`h-10 min-w-0 flex-1 truncate rounded-xl pl-4 text-left text-sm disabled:opacity-50 ${chat.id === chatId ? "font-semibold text-green-800" : "text-gray-700"} ${focusRing}`}
                    >
                      {chat.title}
                    </button>
                    {/* With a mouse it shows when you point at the chat. */}
                    <button
                      type="button"
                      disabled={waiting}
                      aria-label={`Delete “${chat.title}”`}
                      onClick={() => setAsking(chat.id)}
                      className={`flex h-10 w-9 shrink-0 items-center justify-center rounded-xl text-gray-500 hover:text-red-700 focus-visible:opacity-100 disabled:opacity-50 group-hover:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100 ${focusRing}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="px-4 pt-4 text-xs leading-relaxed text-gray-600">Only you can see these. Each is deleted after 30 days without use.</p>
          {chats.length > 1 &&
            (asking === "all" ? (
              <Confirm question="Delete all?" onYes={() => remove()} onNo={() => setAsking(null)} />
            ) : (
              <button type="button" disabled={waiting} onClick={() => setAsking("all")} className={`ml-2 h-9 rounded-lg px-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 ${focusRing}`}>
                Delete all chats
              </button>
            ))}
        </>
      )}
    </section>
  );
}

/** The same list in a sheet, where the side menu is hidden. */
export default function PastChats({ open, onOpenChange }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" aria-describedby={undefined} className="flex w-[85%] flex-col gap-0 border-[color:var(--rule)] bg-[var(--sheet)] p-0 sm:max-w-xs">
        <SheetHeader className="px-6 pb-3 pt-5 text-left">
          <SheetTitle className="font-display text-xl font-semibold text-green-900">CourseAi</SheetTitle>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <ChatList onDone={() => onOpenChange(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
