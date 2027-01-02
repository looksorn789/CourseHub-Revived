import { useId } from "react";

// A channel without pictures gets its own color and line drawing, always the
// same ones for the same channel. Colors are in index.css (.channel-tone).
const HUES = [145, 38, 205, 12, 265, 175, 330, 85];

const PATTERNS = [
  // ripples
  { size: [88, 44], d: "M0 44a44 44 0 0 1 88 0M14 44a30 30 0 0 1 60 0M28 44a16 16 0 0 1 32 0" },
  // waves
  { size: [80, 24], d: "M0 12C14 0 26 0 40 12S66 24 80 12" },
  // folded corners
  { size: [56, 56], d: "M0 28 28 0 56 28M0 56 28 28 56 56M28 28V56" },
  // hills
  { size: [120, 48], d: "M0 40C20 40 30 12 60 12S100 40 120 40M0 52C20 52 30 24 60 24S100 52 120 52M0 64C20 64 30 36 60 36S100 64 120 64M0 16C20 16 30 -12 60 -12S100 16 120 16M0 28C20 28 30 0 60 0S100 28 120 28" },
];

const numberFor = (text = "") => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
// From the id, so renaming a channel keeps its look.
const toneOf = (channel) => {
  const n = numberFor(channel._id || channel.name);
  return { style: { "--hue": HUES[n % HUES.length] }, pattern: PATTERNS[(n >>> 5) % PATTERNS.length] };
};

/** The channel's icon, or its first letter. Set the size, corners and text size with className. */
export function ChannelIcon({ channel, className = "h-9 w-9 rounded-lg text-sm" }) {
  if (channel.avatar_url) {
    return <img src={channel.avatar_url} alt="" decoding="async" className={`${className} shrink-0 object-cover`} />;
  }
  return (
    <span aria-hidden="true" style={toneOf(channel).style} className={`channel-tone flex shrink-0 items-center justify-center font-semibold ${className}`}>
      {channel.name?.[0]?.toUpperCase() || "#"}
    </span>
  );
}

/** The channel's banner, or its line drawing. */
export function ChannelCover({ channel, className = "" }) {
  const id = useId();
  if (channel.banner_url) {
    return <img src={channel.banner_url} alt="" decoding="async" className={`${className} w-full object-cover`} />;
  }
  const { style, pattern } = toneOf(channel);
  const [width, height] = pattern.size;
  return (
    <div aria-hidden="true" style={style} className={`channel-tone ${className} w-full overflow-hidden`}>
      <svg className="h-full w-full opacity-30">
        <pattern id={id} width={width} height={height} patternUnits="userSpaceOnUse">
          <path d={pattern.d} fill="none" stroke="currentColor" strokeWidth="1.25" />
        </pattern>
        <rect width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
    </div>
  );
}
