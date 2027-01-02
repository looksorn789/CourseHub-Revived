/** One titled part of the Settings page; its rows are separated by ruled lines. */
export default function Section({ title, intro, children, ...props }) {
  return (
    <section className="mt-12 scroll-mt-24" {...props}>
      <h2 className="font-display text-xl font-semibold text-gray-900">{title}</h2>
      {intro && <p className="mt-1 text-sm leading-relaxed text-gray-600">{intro}</p>}
      <div className="mt-4 divide-y divide-[color:var(--rule)] border-y border-[color:var(--rule)]">{children}</div>
    </section>
  );
}

export const ROW = "flex min-h-16 items-center justify-between gap-4 py-3";
export const ROW_BUTTON =
  "h-10 shrink-0 rounded-xl border-[color:var(--rule-strong)] bg-transparent px-4 font-semibold text-green-800 shadow-none hover:bg-[color:var(--hover)] hover:text-green-800";
