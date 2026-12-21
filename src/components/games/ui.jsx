"use client";
import { useEffect } from "react";

export const INK = "#111111";
export const ACCENT = "#F26B3A";
export const CARD = "bg-[#F5F5F5] rounded-[22px]";
export const LABEL = "text-[10px] font-semibold uppercase tracking-[0.14em] text-black/45";
export const PRIMARY = "w-full h-14 rounded-[20px] bg-[#111] text-white text-[16px] font-semibold sb-press active:opacity-90 disabled:opacity-30 disabled:active:scale-100";

// Page that slides up over everything, with a pinned footer
export function FullScreen({ open, title, subtitle, onClose, footer, children }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  return (
    <div className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
      {/* Dims the page behind the panel on tablet and up; tap to close */}
      <div onClick={onClose} className={`sb-sheet-backdrop ${open ? "is-open" : ""}`} />
      <div
        className={`sb-sheet bg-white flex flex-col ${open ? "is-open" : ""}`}
        style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="w-full max-w-xl mx-auto flex-1 flex flex-col min-h-0 text-[#111]">
          <div className="flex items-start justify-between px-5 pt-4 pb-5">
            <div className="min-w-0">
              <h2 className="text-[26px] font-bold tracking-[-0.03em] break-words">{title}</h2>
              {subtitle && <p className="text-[14px] text-black/50 mt-0.5">{subtitle}</p>}
            </div>
            <button onClick={onClose} aria-label="Close" className="w-10 h-10 shrink-0 rounded-full bg-[#F0F0F0] flex items-center justify-center">
              <svg width="14" height="14" viewBox="0 0 14 14" stroke={INK} strokeWidth="1.8" strokeLinecap="round"><path d="M2 2l10 10M12 2L2 12" /></svg>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 pb-6">{open && children}</div>
          {footer && <div className="px-5 pt-3 pb-4 border-t border-black/[0.06]">{footer}</div>}
        </div>
      </div>
    </div>
  );
}

export function Section({ title, hint, children }) {
  return (
    <div className="mb-7">
      <div className="flex items-baseline justify-between mb-3 gap-3">
        <p className={LABEL}>{title}</p>
        {hint && <p className="text-[12px] text-black/40 text-right">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

export function Pills({ options, value, onChange, multi }) {
  const isOn = (k) => (multi ? value.includes(k) : value === k);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(o => {
        const on = isOn(o.key);
        return (
          <button
            key={o.key}
            onClick={() => onChange(multi ? (on ? value.filter(v => v !== o.key) : [...value, o.key]) : on ? null : o.key)}
            className="h-11 px-4 rounded-full text-[15px] font-medium transition-colors"
            style={on ? { background: INK, color: "#fff" } : { background: "#F5F5F5", color: INK }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function CountStepper({ value, min, max, onChange }) {
  return (
    <div className="flex items-center justify-between rounded-[18px] bg-[#F5F5F5] h-16 px-2">
      <button onClick={() => onChange(Math.max(min, value - 1))} className="w-12 h-12 rounded-full bg-white text-[22px]" aria-label="Fewer">−</button>
      <span className="text-[28px] font-bold tracking-[-0.03em] tabular-nums">{value}</span>
      <button onClick={() => onChange(Math.min(max, value + 1))} className="w-12 h-12 rounded-full bg-white text-[22px]" aria-label="More">+</button>
    </div>
  );
}

export function BackHeader({ title, onBack, action }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-5">
      <div className="flex items-center gap-3 min-w-0">
        <button onClick={onBack} aria-label="Back" className="w-10 h-10 shrink-0 rounded-full bg-[#F0F0F0] flex items-center justify-center">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="text-[28px] font-bold tracking-[-0.03em] truncate">{title}</h1>
      </div>
      {action}
    </div>
  );
}

export function shortDate(ts) {
  return new Date(ts).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
