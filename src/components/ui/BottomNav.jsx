"use client";
import { useEffect } from "react";

// Line icons, 24×24, drawn with currentColor
const ICONS = {
  home: <path d="M3.5 10.2L12 3.5l8.5 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-4.2v-5.8H9.2v5.8H5A1.5 1.5 0 0 1 3.5 19z" />,
  workout: <><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" /></>,
  period: <path d="M12 3.5s6 6.4 6 10.8a6 6 0 0 1-12 0C6 9.9 12 3.5 12 3.5z" />,
  games: <><path d="M7 8h10a4.5 4.5 0 0 1 4.4 5.4l-.3 1.4a3.1 3.1 0 0 1-5.3 1.4L14.6 15H9.4l-1.2 1.2a3.1 3.1 0 0 1-5.3-1.4l-.3-1.4A4.5 4.5 0 0 1 7 8z" /><path d="M8 10.5v3M6.5 12h3" /><circle cx="15.5" cy="11" r=".6" fill="currentColor" /><circle cx="17" cy="13" r=".6" fill="currentColor" /></>,
  money: <><path d="M17.5 7.5V6a2 2 0 0 0-2-2H6a2.5 2.5 0 0 0 0 5" /><path d="M3.5 6.5V17A2.5 2.5 0 0 0 6 19.5h12.5a2 2 0 0 0 2-2V11a2 2 0 0 0-2-2H6" /><circle cx="16.5" cy="14.2" r=".9" fill="currentColor" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  dump: <><path d="M12 20h8" /><path d="M16.4 4.1a2 2 0 0 1 2.9 2.9L8 18.3 4 19.5l1.2-4z" /></>,
  scale: <><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" /><path d="M8.2 9.3a5.2 5.2 0 0 1 7.6 0" /><path d="M12 9.2l1.3 2.3" /></>,
  checkin: <path d="M12 19.5s-7-4.3-7-9.7A3.9 3.9 0 0 1 12 7.4a3.9 3.9 0 0 1 7 2.4c0 5.4-7 9.7-7 9.7z" />,
  trophy: <><path d="M8 20.5h8M12 16.5v4" /><path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0z" /><path d="M16.5 5.5h3v1.7a3.3 3.3 0 0 1-3.3 3.3M7.5 5.5h-3v1.7a3.3 3.3 0 0 0 3.3 3.3" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>,
  settings: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  refresh: <><path d="M19.5 11A7.5 7.5 0 0 0 6 6.6L4.5 8" /><path d="M4.5 4v4h4" /><path d="M4.5 13A7.5 7.5 0 0 0 18 17.4l1.5-1.4" /><path d="M19.5 20v-4h-4" /></>,
};

export function Icon({ name, size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  );
}

const TABS = [
  { key: "dump", icon: "home", label: "Home" },
  { key: "workout", icon: "workout", label: "Workout" },
  { key: "period", icon: "period", label: "Period" },
  { key: "games", icon: "games", label: "Games" },
  { key: "money", icon: "money", label: "Money" },
];

export const QUICK_ACTIONS = [
  { key: "dump", icon: "dump", label: "Dump" },
  { key: "exercise", icon: "workout", label: "Exercise" },
  { key: "weight", icon: "scale", label: "Weight" },
  { key: "checkin", icon: "checkin", label: "Check-in" },
  { key: "expense", icon: "money", label: "Expense" },
  { key: "new-game", icon: "trophy", label: "New game" },
  { key: "search", icon: "search", label: "Search" },
  { key: "settings", icon: "settings", label: "Settings" },
  { key: "update", icon: "refresh", label: "Update" },
];

const CALM = { transitionTimingFunction: "var(--ease-calm)" };
const GLASS = "bg-[#151515]/95 backdrop-blur-xl border border-white/[0.08] shadow-[0_12px_32px_rgba(0,0,0,0.28)]";

// Floating tab bar with a "+" button that opens a grid of quick actions
export default function BottomNav({ current, badges = {}, onNavigate, actionsOpen, setActionsOpen, onAction }) {
  const activeIndex = TABS.findIndex(t => t.key === current);

  useEffect(() => {
    if (!actionsOpen) return;
    const onKey = (e) => e.key === "Escape" && setActionsOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actionsOpen, setActionsOpen]);

  return (
    <>
      {/* Dim the page behind the action grid; tap to close */}
      <div
        onClick={() => setActionsOpen(false)}
        className={`fixed inset-0 z-40 bg-black/20 backdrop-blur-[3px] transition-opacity duration-500 ${actionsOpen ? "opacity-100" : "opacity-0 pointer-events-none"}`}
        style={CALM}
      />

      <div
        className="fixed left-0 right-0 z-40 px-4 pointer-events-none"
        style={{ bottom: "calc(12px + env(safe-area-inset-bottom))", transform: "translateZ(0)", willChange: "transform" }}
      >
        <div className="max-w-xl mx-auto relative">
          {/* Quick action grid */}
          <div
            className={`absolute right-0 left-0 bottom-[80px] origin-bottom-right transition-all duration-500 ${
              actionsOpen ? "opacity-100 translate-y-0 scale-100 pointer-events-auto" : "opacity-0 translate-y-3 scale-[0.97] pointer-events-none"
            }`}
            style={CALM}
            aria-hidden={!actionsOpen}
          >
            <div className={`${GLASS} rounded-[30px] p-4 grid grid-cols-3 gap-x-2 gap-y-3`}>
              {QUICK_ACTIONS.map((a, i) => (
                <button
                  key={a.key}
                  onClick={() => { setActionsOpen(false); onAction(a.key); }}
                  tabIndex={actionsOpen ? 0 : -1}
                  className={`flex flex-col items-center gap-1.5 text-white transition-all duration-500 active:scale-95 ${
                    actionsOpen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
                  }`}
                  // Tiles settle in one after another when opening; all leave together
                  style={{ ...CALM, transitionDelay: actionsOpen ? `${60 + i * 28}ms` : "0ms" }}
                >
                  <span className="w-full aspect-square max-w-[72px] rounded-[22px] bg-white/[0.08] flex items-center justify-center">
                    <Icon name={a.icon} size={26} />
                  </span>
                  <span className="text-[12px] font-medium text-white/75">{a.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Bar */}
          <div className="flex items-center gap-3 pointer-events-auto">
            <nav className={`${GLASS} flex-1 h-16 rounded-full p-1.5`} aria-label="Main">
              <div className="relative h-full grid grid-cols-5">
              {/* Highlight that glides to the current tab */}
              <span
                aria-hidden
                className="absolute top-0 bottom-0 rounded-full bg-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-all duration-500"
                style={{
                  ...CALM,
                  width: "20%",
                  left: `${Math.max(0, activeIndex) * 20}%`,
                  opacity: activeIndex < 0 ? 0 : 1,
                }}
              />
              {TABS.map(t => {
                const on = current === t.key;
                return (
                  <button
                    key={t.key}
                    onClick={() => { setActionsOpen(false); onNavigate(t.key); }}
                    aria-label={t.label}
                    aria-current={on ? "page" : undefined}
                    className={`relative rounded-full flex items-center justify-center transition-colors duration-500 ${
                      on ? "text-white" : "text-white/55 active:text-white"
                    }`}
                    style={CALM}
                  >
                    <Icon name={t.icon} />
                    {badges[t.key] && (
                      <span className="absolute top-[11px] right-[calc(50%-15px)] w-2 h-2 rounded-full bg-[#F26B3A] ring-2 ring-[#151515]" />
                    )}
                  </button>
                );
              })}
              </div>
            </nav>
            <button
              onClick={() => setActionsOpen(!actionsOpen)}
              aria-label={actionsOpen ? "Close quick actions" : "Quick actions"}
              aria-expanded={actionsOpen}
              className={`${GLASS} w-16 h-16 shrink-0 rounded-full flex items-center justify-center text-white active:scale-95 transition-transform`}
            >
              <span className={`transition-transform duration-500 ${actionsOpen ? "rotate-[135deg]" : ""}`} style={CALM}>
                <Icon name="plus" size={26} />
              </span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
