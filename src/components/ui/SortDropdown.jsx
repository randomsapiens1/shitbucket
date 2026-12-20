"use client";
import { useState, useEffect, useRef } from "react";

const OPTIONS = [
  { key: "newest", label: "Newest first" },
  { key: "oldest", label: "Oldest first" },
  { key: "alpha",  label: "A–Z"          },
  { key: "manual", label: "Custom order" },
];

export default function SortDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const current = OPTIONS.find(o => o.key === value)?.label ?? "Newest first";

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#F0F0F0] text-[13px] font-semibold text-[#111]"
      >
        {current}
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M2 4L5 7L8 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 bg-white border border-black/[0.06] rounded-[18px] p-1.5 z-50 min-w-[170px] shadow-[0_12px_32px_rgba(0,0,0,0.12)]">
          {OPTIONS.map(o => (
            <button
              key={o.key}
              onClick={() => { onChange(o.key); setOpen(false); }}
              className={`flex items-center justify-between w-full text-left px-3 h-10 rounded-[12px] text-[14px] font-medium transition-colors ${
                value === o.key ? "bg-[#F5F5F5] text-[#111]" : "text-[#111] hover:bg-[#F7F7F7]"
              }`}
            >
              {o.label}
              {value === o.key && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#F26B3A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
