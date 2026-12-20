"use client";

const INK = "#111111";

// Shared page header for the permanent tabs: big title, optional date picker, menu button
// `logo` shows the ShitBucket bucket mark before the title
export default function PageHeader({ title, date, onOpenNav, logo }) {
  return (
    <div className="flex items-center justify-between mb-5">
      <div className="flex items-center gap-2.5 min-w-0">
        {logo && <img src="/logo-shitBucket-day.png" alt="ShitBucket" className="w-14 h-14 -my-2 object-contain shrink-0" />}
        <h1 className={`${logo ? "text-[24px]" : "text-[30px]"} font-bold tracking-[-0.03em] text-[#111] truncate`}>{title}</h1>
      </div>
      <div className="flex items-center gap-2.5 shrink-0">
        {date && (
          <label className="relative w-10 h-10 rounded-full bg-[#F0F0F0] flex items-center justify-center cursor-pointer overflow-hidden" aria-label="Pick a date">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" />
            </svg>
            <input
              type="date"
              value={date.value}
              max={date.max}
              onChange={(e) => e.target.value && date.onChange(e.target.value)}
              // iOS gives date inputs a wide minimum size; keep it clipped to the round button
              // so it can't cover the menu button next to it
              className="absolute inset-0 w-full h-full min-w-0 opacity-0 cursor-pointer appearance-none text-[16px]"
            />
          </label>
        )}
        {onOpenNav && (
          <button onClick={onOpenNav} aria-label="Open menu" className="w-10 h-10 rounded-full bg-[#F0F0F0] flex items-center justify-center">
            <svg width="16" height="12" viewBox="0 0 16 12" fill="none">
              <rect y="0" width="16" height="1.8" rx="0.9" fill={INK} /><rect y="5" width="11" height="1.8" rx="0.9" fill={INK} /><rect y="10" width="7" height="1.8" rx="0.9" fill={INK} />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
