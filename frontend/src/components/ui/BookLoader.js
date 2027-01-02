import "./BookLoader.css";

const PAGE = "M400 262 C440 232 510 230 564 250 L576 360 C515 338 445 342 400 376Z";

/** For a page or main section that's loading. Buttons and search boxes use a small spinner. */
export default function BookLoader({ label = "Loading knowledge for you", className = "py-20" }) {
  return (
    <div role="status" className={`book-loader flex flex-col items-center justify-center gap-4 ${className}`}>
      <svg viewBox="204 180 392 222" className="h-16" aria-hidden="true">
        <path d="M400 262 C360 232 290 230 236 250 L224 360 C285 338 355 342 400 376Z" />
        <path d={PAGE} />
        <path d="M224 360 L222 376 C285 354 355 358 400 394 C445 358 515 354 578 376 L576 360" fill="none" />
        <path className="book-loader-page" d={PAGE} />
        <path className="book-loader-page" d={PAGE} />
      </svg>
      <p className="font-display text-lg font-medium text-green-900">{label}</p>
    </div>
  );
}
