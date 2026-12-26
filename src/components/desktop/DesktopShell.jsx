"use client";
import { useEffect, useMemo, useRef } from "react";
import { Icon } from "@/components/ui/BottomNav";
import SortDropdown from "@/components/ui/SortDropdown";
import QuickDump from "@/components/list/QuickDump";

// Laptop layout, modelled on a notes app: sidebar of spaces and tags, a list of ideas,
// and the open idea (or a blank page for a new dump) filling the rest.

const ACCENT = "#F26B3A";
const LABEL = "text-[11px] font-semibold uppercase tracking-[0.12em] text-black/40";

const SPACES = [
  { key: "dump", icon: "home", label: "Dump ground" },
  { key: "workout", icon: "workout", label: "Workout" },
  { key: "period", icon: "period", label: "Period" },
  { key: "games", icon: "games", label: "Games" },
  { key: "money", icon: "money", label: "Money" },
];

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

// "Today", "Yesterday", "Previous 7 Days", "Previous 30 Days", then months, then years
function dateGroup(iso, now) {
  const d = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "Previous 7 Days";
  if (days < 30) return "Previous 30 Days";
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString(undefined, { month: "long" });
  return String(d.getFullYear());
}

function shortDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "numeric", year: "2-digit" });
}

// First line of text that isn't the title, for the grey preview under it
function previewOf(idea) {
  const fromFields = (idea.fields || [])
    .map(f => (typeof f.value === "string" ? f.value : Array.isArray(f.value) ? f.value.map(v => v?.text || "").find(Boolean) || "" : ""))
    .find(Boolean);
  const firstThought = (idea.thoughts || []).map(t => t.text).find(Boolean);
  const text = (idea.thought && idea.thought !== idea.title ? idea.thought : "") || firstThought || fromFields || "";
  const line = text.split("\n").map(l => l.replace(/^\s*\[[ x]\]\s*/i, "").trim()).find(Boolean);
  if (line) return line;
  const links = (idea.links || []).length;
  return links ? `${links} ${links === 1 ? "link" : "links"}` : "No additional text";
}

export default function DesktopShell({
  section, view, activeId, dumps, filtered, allTags, allTopics,
  filterTag, searchQuery, setSearchQuery, sortBy, setSortBy, badges,
  onNavigate, onSelectIdea, onNewDump, onDump, onSettings, onUpdate, children,
}) {
  const mainRef = useRef(null);
  const showList = section === "dump";
  const composing = showList && view === "list";

  // Each new screen starts at the top
  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [section, view, activeId]);

  // Tags across the dump ground, most used first
  const tags = useMemo(() => {
    const counts = {};
    for (const i of dumps) for (const t of i.tags || []) counts[t] = (counts[t] || 0) + 1;
    return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [dumps]);

  // Pinned first, then by date when sorted by date
  const groups = useMemo(() => {
    const now = new Date();
    const byDate = sortBy === "newest" || sortBy === "oldest";
    const out = [];
    const push = (name, idea) => {
      const last = out[out.length - 1];
      if (last && last.name === name) last.items.push(idea);
      else out.push({ name, items: [idea] });
    };
    for (const idea of filtered) {
      if (idea.pinned && sortBy !== "manual") push("Pinned", idea);
      else push(byDate ? dateGroup(idea.updated_at, now) : "All ideas", idea);
    }
    return out;
  }, [filtered, sortBy]);

  const navItem = (on) =>
    `w-full h-[36px] px-2.5 rounded-[10px] flex items-center gap-2.5 text-[14px] transition-colors ${
      on ? "bg-black/[0.07] text-[#111] font-semibold" : "text-black/70 hover:bg-black/[0.04]"
    }`;

  return (
    <div className="h-screen flex bg-white text-[#111] overflow-hidden">
      {/* ── Sidebar ── */}
      <aside className="w-[236px] shrink-0 h-full bg-[#F5F5F5] border-r border-black/[0.06] flex flex-col px-3 pt-5 pb-4">
        <div className="flex items-center gap-2 px-2 mb-6">
          <img src="/logo-shitBucket-day.png" alt="" className="w-9 h-9 object-contain" />
          <span className="text-[18px] font-bold tracking-[-0.03em]">ShitBucket</span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto">
          <nav className="flex flex-col gap-0.5" aria-label="Spaces">
            {SPACES.map(s => {
              const on = section === s.key && !(s.key === "dump" && filterTag);
              return (
                <button key={s.key} onClick={() => onNavigate(s.key)} className={navItem(on)} aria-current={on ? "page" : undefined}>
                  <span style={{ color: on ? ACCENT : "rgba(0,0,0,0.55)" }}><Icon name={s.icon} size={19} /></span>
                  <span className="flex-1 text-left truncate">{s.label}</span>
                  {s.key === "dump" && <span className="text-[13px] text-black/40 tabular-nums">{dumps.length}</span>}
                  {badges[s.key] && <span className="w-2 h-2 rounded-full" style={{ background: ACCENT }} />}
                </button>
              );
            })}
          </nav>

          {tags.length > 0 && (
            <>
              <p className={`${LABEL} px-2.5 mt-6 mb-1.5`}>Tags</p>
              <div className="flex flex-col gap-0.5">
                {tags.map(([tag, n]) => {
                  const on = section === "dump" && filterTag === tag;
                  return (
                    <button key={tag} onClick={() => onNavigate("dump", { tag })} className={navItem(on)}>
                      <span className="w-[19px] text-center text-[15px]" style={{ color: on ? ACCENT : "rgba(0,0,0,0.4)" }}>#</span>
                      <span className="flex-1 text-left truncate">{tag}</span>
                      <span className="text-[13px] text-black/40 tabular-nums">{n}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="pt-3 border-t border-black/[0.06] flex flex-col gap-0.5">
          <button onClick={onSettings} className={navItem(view === "settings")}>
            <span className="text-black/55"><Icon name="settings" size={19} /></span>
            <span className="flex-1 text-left">Settings</span>
          </button>
          <button onClick={onUpdate} className={navItem(false)}>
            <span className="text-black/55"><Icon name="refresh" size={19} /></span>
            <span className="flex-1 text-left">Update</span>
          </button>
        </div>
      </aside>

      {/* ── Idea list ── */}
      {showList && (
        <section className="w-[330px] shrink-0 h-full border-r border-black/[0.06] flex flex-col">
          <div className="px-4 pt-5 pb-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 px-1">
                <p className="text-[17px] font-bold tracking-[-0.02em] truncate">{filterTag ? `#${filterTag}` : "Dump ground"}</p>
                <p className="text-[13px] text-black/45">{filtered.length} {filtered.length === 1 ? "idea" : "ideas"}</p>
              </div>
              <button
                onClick={onNewDump}
                aria-label="New dump"
                title="New dump"
                className="w-9 h-9 shrink-0 rounded-full bg-[#F0F0F0] hover:bg-[#E8E8E8] flex items-center justify-center"
              >
                <Icon name="dump" size={18} />
              </button>
            </div>
            <div className="relative mt-3">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-black/35 pointer-events-none"><Icon name="search" size={15} /></span>
              <input
                className="w-full h-9 bg-[#F2F2F2] rounded-[10px] pl-9 pr-3 text-[14px] outline-none placeholder:text-black/35"
                placeholder="Search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex justify-end mt-2 -mb-1">
              <SortDropdown value={sortBy} onChange={setSortBy} />
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-6">
            {filtered.length === 0 && (
              <p className="text-[14px] text-black/40 text-center py-10">
                {searchQuery ? `Nothing matches "${searchQuery}".` : "Nothing here yet."}
              </p>
            )}
            {groups.map(g => (
              <div key={g.name} className="mb-3">
                <p className="text-[15px] font-bold tracking-[-0.01em] px-2.5 pt-3 pb-1.5">{g.name}</p>
                {g.items.map((idea, i) => {
                  const on = idea.id === activeId && view === "detail";
                  const nextOn = g.items[i + 1]?.id === activeId && view === "detail";
                  const divider = i < g.items.length - 1 && !on && !nextOn;
                  return (
                    <button
                      key={idea.id}
                      onClick={() => onSelectIdea(idea.id)}
                      className={`w-full text-left rounded-[12px] px-3.5 py-2.5 transition-colors ${on ? "text-white" : "hover:bg-black/[0.03]"}`}
                      style={on ? { background: ACCENT } : undefined}
                    >
                      <span className="flex items-center gap-1.5">
                        {idea.pinned && <span className={`text-[11px] ${on ? "text-white/80" : "text-black/35"}`}>📌</span>}
                        <span className="block text-[15px] font-semibold truncate">{idea.title || "Untitled"}</span>
                      </span>
                      <span className={`block text-[13px] truncate mt-0.5 ${on ? "text-white/85" : "text-black/45"}`}>
                        <span className={`font-medium ${on ? "text-white" : "text-black/70"}`}>{shortDate(idea.updated_at)}</span>
                        {"  "}{previewOf(idea)}
                      </span>
                      {divider && <span className="block h-px bg-black/[0.06] mt-2.5 -mb-2.5" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── Open idea, page or new dump ── */}
      <main ref={mainRef} className="flex-1 min-w-0 h-full overflow-y-auto">
        {composing ? (
          // The whole pane is the page: no boxes, just write
          <div className="min-h-full px-10 pt-5 pb-16">
            <p className="text-center text-[13px] text-black/40 mb-4">
              {new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </p>
            <QuickDump bare onDump={onDump} allTags={allTags} allTopics={allTopics} />
          </div>
        ) : (
          children
        )}
      </main>
    </div>
  );
}
