/** Red "unread messages" dot. The parent needs `relative`; the ring matches what is behind it. */
export default function UnreadDot({ className = "" }) {
  return (
    <span
      data-unread-dot
      aria-hidden="true"
      className={`pointer-events-none absolute h-3.5 w-3.5 rounded-full bg-red-500 ring-2 ring-white ${className}`}
    />
  );
}
