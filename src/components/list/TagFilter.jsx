export default function TagFilter({ tags, activeTag, onSelect }) {
  const pill = (on) => (on ? { background: "#111", color: "#fff" } : { background: "#F5F5F5", color: "#111" });
  return (
    <div className="flex gap-2 px-4 pt-4 overflow-x-auto pb-1 no-scrollbar" style={{ scrollbarWidth: "none" }}>
      <button
        onClick={() => onSelect(null)}
        className="shrink-0 h-9 px-4 rounded-full text-[14px] font-medium transition-colors"
        style={pill(!activeTag)}
      >
        All
      </button>
      {tags.map(t => (
        <button
          key={t}
          onClick={() => onSelect(activeTag === t ? null : t)}
          className="shrink-0 h-9 px-4 rounded-full text-[14px] font-medium transition-colors"
          style={pill(activeTag === t)}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
