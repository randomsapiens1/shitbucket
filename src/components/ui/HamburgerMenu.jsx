"use client";
import { useEffect, useState } from "react";

// Full-screen navigation: big labels on hairline rows. Dump ground expands into its tags.
export default function HamburgerMenu({ open, onClose, current, onNavigate, onOpenSettings, gamesIdea, dumpCount, dumpTags = [] }) {
  const [expanded, setExpanded] = useState(false);

  // Lock page scroll behind the overlay, close on Escape, collapse when closed
  useEffect(() => {
    if (!open) { setExpanded(false); return; }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const liveGames = (gamesIdea?.template_data?.sessions || []).filter(s => !s.finishedAt).length;

  const items = [
    { key: "workout", label: "Workout" },
    { key: "period",  label: "Period" },
    { key: "games",   label: "Games", count: liveGames || null },
    { key: "dump",    label: "Dump ground", count: dumpCount || null, expandable: dumpTags.length > 0 },
  ];

  function go(section, opts) {
    onClose();
    onNavigate(section, opts);
  }

  function forceUpdate() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.ready.then(reg => reg.update().then(() => window.location.reload()));
    } else {
      window.location.reload();
    }
  }

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-50 bg-white text-[#111] flex flex-col transition-opacity duration-200 ${
        open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
      }`}
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="w-full max-w-xl mx-auto flex-1 flex flex-col min-h-0 px-4">
        {/* Top bar */}
        <div className="flex items-center justify-between h-16 shrink-0">
          <span className="flex items-center gap-2">
            <img src="/logo-shitBucket-day.png" alt="" className="w-8 h-8 object-contain" />
            <span className="text-[16px] font-semibold tracking-tight">ShitBucket</span>
          </span>
          <button onClick={onClose} aria-label="Close menu" className="w-10 h-10 -mr-2 flex items-center justify-center text-[#111]">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Items */}
        <nav className="flex-1 overflow-y-auto min-h-0 border-t border-[#111]/70">
          {items.map(item => {
            const isOpen = item.expandable && expanded;
            return (
              <div key={item.key} className="border-b border-[#111]/70">
                <div className="flex items-center">
                  <button
                    onClick={() => go(item.key)}
                    className="flex-1 min-w-0 text-left py-4 flex items-start"
                  >
                    <span className="text-[40px] leading-[1.05] font-bold tracking-[-0.035em]">{item.label}</span>
                    {item.count !== null && item.count !== undefined && (
                      <span className="text-[15px] font-medium tracking-tight ml-1 mt-1">
                        ({item.expandable ? "+" : ""}{item.count})
                      </span>
                    )}
                    {current === item.key && (
                      <span className="w-2 h-2 rounded-full bg-[#FF6A00] ml-2 mt-3 shrink-0" aria-label="current" />
                    )}
                  </button>
                  {item.expandable && (
                    <button
                      onClick={() => setExpanded(v => !v)}
                      aria-label={isOpen ? "Hide tags" : "Show tags"}
                      aria-expanded={isOpen}
                      className="w-12 h-12 -mr-2 flex items-center justify-center text-[#111]/60"
                    >
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
                        <line x1="4" y1="12" x2="20" y2="12" />
                        {!isOpen && <line x1="12" y1="4" x2="12" y2="20" />}
                      </svg>
                    </button>
                  )}
                </div>

                {isOpen && (
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 pb-8 pt-1">
                    {dumpTags.map(({ tag, count }) => (
                      <button
                        key={tag}
                        onClick={() => go("dump", { tag })}
                        className="text-left text-[18px] text-[#111]/60 truncate active:text-[#111]"
                      >
                        {tag} <span className="text-[13px] text-[#111]/35">{count}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="flex items-center gap-6 py-5 text-[14px] text-[#111]/50 shrink-0">
          <button onClick={() => { onClose(); onOpenSettings(); }} className="active:text-[#111]">Settings</button>
          <button onClick={forceUpdate} className="active:text-[#111]">Force update</button>
        </div>
      </div>
    </div>
  );
}
