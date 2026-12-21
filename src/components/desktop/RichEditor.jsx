"use client";
import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import { sanitizeHtml } from "@/lib/richText";

// A page you can write on with headings, bold/italic/underline/strike, text colours,
// highlights and lists. Pasted content comes in as plain text; stored HTML is sanitized.

const TEXT_COLORS = [
  { name: "Ink", value: "#111111" },
  { name: "Orange", value: "#F26B3A" },
  { name: "Rose", value: "#E0457B" },
  { name: "Purple", value: "#8B5CF6" },
  { name: "Blue", value: "#2F80ED" },
  { name: "Green", value: "#2BA88A" },
  { name: "Grey", value: "#8A8A8A" },
];
const HIGHLIGHTS = [
  { name: "None", value: "transparent" },
  { name: "Yellow", value: "#FFE9A0" },
  { name: "Peach", value: "#FFD9C7" },
  { name: "Pink", value: "#FFD1E3" },
  { name: "Lilac", value: "#E6DDFF" },
  { name: "Sky", value: "#CDEBFF" },
  { name: "Mint", value: "#CFF5E7" },
];
const STYLES = [
  { label: "Title", block: "h1", className: "text-[20px] font-bold" },
  { label: "Heading", block: "h2", className: "text-[17px] font-bold" },
  { label: "Subheading", block: "h3", className: "text-[15px] font-semibold" },
  { label: "Body", block: "div", className: "text-[14px]" },
  { label: "Quote", block: "blockquote", className: "text-[14px] border-l-2 border-[#F26B3A] pl-2" },
];

const btn = (on) =>
  `h-8 min-w-8 px-2 rounded-[8px] flex items-center justify-center text-[14px] transition-colors ${
    on ? "bg-black/[0.08] text-[#111]" : "text-black/60 hover:bg-black/[0.05] hover:text-[#111]"
  }`;

function exec(cmd, value) {
  if (cmd === "foreColor" || cmd === "hiliteColor") document.execCommand("styleWithCSS", false, true);
  document.execCommand(cmd, false, value);
}

const RichEditor = forwardRef(function RichEditor(
  { initialHtml = "", onChange, onSubmit, placeholder = "Start writing…", toolbar = true, toolbarEnd = null, autoFocus = false, compact = false, className = "" },
  ref,
) {
  const el = useRef(null);
  const [menu, setMenu] = useState(null); // "style" | "color" | "highlight"
  const [active, setActive] = useState({});
  const [empty, setEmpty] = useState(!initialHtml);
  // Last selection inside the page, restored before a toolbar command runs
  const savedRange = useRef(null);

  // Set the starting content once; after that the page owns it
  useEffect(() => {
    if (el.current) el.current.innerHTML = sanitizeHtml(initialHtml);
    if (autoFocus) el.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(ref, () => ({
    getHtml: () => el.current?.innerHTML || "",
    getText: () => el.current?.innerText || "",
    clear: () => { if (el.current) { el.current.innerHTML = ""; setEmpty(true); } },
    focus: () => el.current?.focus(),
  }));

  // Toolbar buttons light up for the formatting under the cursor
  useEffect(() => {
    if (!toolbar) return;
    function update() {
      const sel = document.getSelection();
      if (!el.current || !el.current.contains(sel?.anchorNode)) return;
      if (sel.rangeCount && document.activeElement === el.current) savedRange.current = sel.getRangeAt(0).cloneRange();
      setActive({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
        strike: document.queryCommandState("strikeThrough"),
        ul: document.queryCommandState("insertUnorderedList"),
        ol: document.queryCommandState("insertOrderedList"),
      });
    }
    document.addEventListener("selectionchange", update);
    return () => document.removeEventListener("selectionchange", update);
  }, [toolbar]);

  // Close an open menu on any click outside the toolbar
  const barRef = useRef(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e) => { if (!barRef.current?.contains(e.target)) setMenu(null); };
    const t = setTimeout(() => document.addEventListener("mousedown", close), 0);
    return () => { clearTimeout(t); document.removeEventListener("mousedown", close); };
  }, [menu]);

  function changed() {
    const html = el.current?.innerHTML || "";
    setEmpty(!el.current?.innerText.trim());
    onChange?.(html);
  }

  function apply(cmd, value) {
    el.current?.focus();
    const range = savedRange.current;
    if (range && el.current?.contains(range.commonAncestorContainer)) {
      const sel = document.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    exec(cmd, value);
    setMenu(null);
    changed();
  }

  // Keep the selection when clicking toolbar buttons
  const keep = (e) => e.preventDefault();

  return (
    <div className={`flex flex-col ${className}`}>
      {toolbar && (
        <div ref={barRef} className="flex items-center gap-0.5 flex-wrap border-b border-black/[0.06] pb-2">
          {/* Paragraph style */}
          <div className="relative">
            <button onMouseDown={keep} onClick={() => setMenu(menu === "style" ? null : "style")} className={btn(menu === "style")} title="Text style">
              <span className="font-semibold tracking-[-0.02em]">Aa</span>
            </button>
            {menu === "style" && (
              <div onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }} className="absolute left-0 top-10 z-30 w-[190px] bg-white rounded-[14px] p-1.5 border border-black/[0.06] shadow-[0_12px_32px_rgba(0,0,0,0.12)]">
                {STYLES.map(s => (
                  <button key={s.label} onClick={() => apply("formatBlock", `<${s.block}>`)} className={`w-full text-left px-3 py-2 rounded-[10px] hover:bg-[#F5F5F5] ${s.className}`}>
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <span className="w-px h-5 bg-black/10 mx-1" />
          <button onMouseDown={keep} onClick={() => apply("bold")} className={btn(active.bold)} title="Bold (⌘B)"><b>B</b></button>
          <button onMouseDown={keep} onClick={() => apply("italic")} className={btn(active.italic)} title="Italic (⌘I)"><i className="font-serif">I</i></button>
          <button onMouseDown={keep} onClick={() => apply("underline")} className={btn(active.underline)} title="Underline (⌘U)"><u>U</u></button>
          <button onMouseDown={keep} onClick={() => apply("strikeThrough")} className={btn(active.strike)} title="Strikethrough"><s>S</s></button>

          <span className="w-px h-5 bg-black/10 mx-1" />
          {/* Text colour */}
          <div className="relative">
            <button onMouseDown={keep} onClick={() => setMenu(menu === "color" ? null : "color")} className={btn(menu === "color")} title="Text colour">
              <span className="flex flex-col items-center leading-none">
                <span className="font-semibold text-[14px]">A</span>
                <span className="w-3.5 h-[3px] rounded-full mt-0.5" style={{ background: "linear-gradient(90deg,#F26B3A,#E0457B,#8B5CF6,#2F80ED)" }} />
              </span>
            </button>
            {menu === "color" && (
              <Swatches items={TEXT_COLORS} onPick={(v) => apply("foreColor", v)} />
            )}
          </div>
          {/* Highlight */}
          <div className="relative">
            <button onMouseDown={keep} onClick={() => setMenu(menu === "highlight" ? null : "highlight")} className={btn(menu === "highlight")} title="Highlight">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 11l-5 5v4h4l5-5" /><path d="M13.5 6.5l4 4" /><path d="M9 11l6.5-6.5a2.1 2.1 0 0 1 3 3L12 14" />
              </svg>
            </button>
            {menu === "highlight" && (
              <Swatches items={HIGHLIGHTS} onPick={(v) => apply("hiliteColor", v)} fill />
            )}
          </div>

          <span className="w-px h-5 bg-black/10 mx-1" />
          <button onMouseDown={keep} onClick={() => apply("insertUnorderedList")} className={btn(active.ul)} title="Bulleted list">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" fill="currentColor" /><circle cx="4.5" cy="12" r="1" fill="currentColor" /><circle cx="4.5" cy="18" r="1" fill="currentColor" /></svg>
          </button>
          <button onMouseDown={keep} onClick={() => apply("insertOrderedList")} className={btn(active.ol)} title="Numbered list">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M10 6h10M10 12h10M10 18h10" /><path d="M4 5l1.5-1v5M3.5 13.5a1.4 1.4 0 0 1 2.6.6c0 .9-2.6 2.4-2.6 2.4h2.8" /></svg>
          </button>
          <button onMouseDown={keep} onClick={() => apply("removeFormat")} className={btn(false)} title="Clear formatting">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M6 5h12M12 5l-3 14" /><path d="M15 15l5 5M20 15l-5 5" /></svg>
          </button>

          {toolbarEnd && <div className="ml-auto flex items-center gap-2">{toolbarEnd}</div>}
        </div>
      )}

      <div className="relative flex-1">
        {empty && (
          <p className={`absolute left-0 text-black/25 pointer-events-none select-none ${compact ? "top-3 text-[16px]" : "top-6 text-[19px]"}`}>{placeholder}</p>
        )}
        <div
          ref={el}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Note"
          onInput={changed}
          onPaste={(e) => {
            // Paste as plain text so nothing foreign comes in
            e.preventDefault();
            document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && onSubmit) {
              e.preventDefault();
              onSubmit();
            }
          }}
          className={`sb-rich outline-none leading-relaxed text-[#111] break-words ${
            compact ? "min-h-[120px] py-3 text-[16px]" : "min-h-[60vh] pt-6 pb-10 text-[19px]"
          }`}
        />
      </div>
    </div>
  );
});

function Swatches({ items, onPick, fill = false }) {
  return (
    <div
      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
      className="absolute left-0 top-10 z-30 bg-white rounded-[14px] p-2 border border-black/[0.06] shadow-[0_12px_32px_rgba(0,0,0,0.12)] flex gap-1.5"
    >
      {items.map(c => (
        <button
          key={c.name}
          onClick={() => onPick(c.value)}
          title={c.name}
          aria-label={c.name}
          className="w-7 h-7 rounded-full flex items-center justify-center hover:scale-110 transition-transform border border-black/10"
          style={{ background: fill ? (c.value === "transparent" ? "#fff" : c.value) : "#fff" }}
        >
          {fill
            ? c.value === "transparent" && <span className="w-4 h-px bg-black/40 rotate-45" />
            : <span className="text-[14px] font-bold" style={{ color: c.value }}>A</span>}
        </button>
      ))}
    </div>
  );
}

export default RichEditor;
