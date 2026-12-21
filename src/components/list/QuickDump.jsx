"use client";
import { useState, useRef, useEffect } from "react";
import { useQuickAction } from "@/lib/quickActions";
import RichEditor from "@/components/desktop/RichEditor";

// `bare`: the laptop writing page — no boxes, toolbar on top, Enter makes a new line, Cmd+Enter dumps
export default function QuickDump({ onDump, allTags = [], allTopics = [], bare = false }) {
  const [charCount, setCharCount] = useState(0);
  const [tagInput, setTagInput]   = useState("");
  const [tags, setTags]           = useState([]);
  const [expiry, setExpiry]       = useState("forever");
  const [topic, setTopic]         = useState("General");
  const [isNewTopic, setIsNewTopic] = useState(false);
  const [newTopic, setNewTopic]   = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showOptions, setShowOptions] = useState(false);

  const ref          = useRef(null);
  const richRef      = useRef(null); // laptop writing page
  const containerRef = useRef(null);

  const EXPIRY_OPTIONS = [
    { label: "∞",      value: "forever" },
    { label: "24h",    value: "24h"     },
    { label: "48h",    value: "48h"     },
    { label: "1 week", value: "1w"      },
  ];

  const suggestions = allTags
    .filter(t => t.toLowerCase().includes(tagInput.toLowerCase()) && !tags.includes(t))
    .slice(0, 5);

  // "Dump" quick action from the bottom bar
  useQuickAction("dump", () => {
    if (bare) { richRef.current?.focus(); return; }
    ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    ref.current?.focus();
  });

  function handleDump() {
    const val = (bare ? richRef.current?.getText() : ref.current?.value)?.trim();
    if (!val) return;

    let expiresAt = null;
    const now = new Date();
    if (expiry === "24h") expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    if (expiry === "48h") expiresAt = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();
    if (expiry === "1w")  expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const selectedTopic = isNewTopic ? newTopic.trim() || "General" : topic;
    if (bare) {
      onDump(val, tags, expiresAt, selectedTopic, richRef.current.getHtml());
      richRef.current.clear();
    } else {
      onDump(val, tags, expiresAt, selectedTopic);
      ref.current.value = "";
    }
    setCharCount(0);
    setTags([]);
    setTagInput("");
    setExpiry("forever");
    setIsNewTopic(false);
    setNewTopic("");
  }

  function addTag(tag) {
    const t = (tag || tagInput).trim().toLowerCase();
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagInput("");
    setShowSuggestions(false);
  }

  function toggleChecklist() {
    const textarea = ref.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const value = textarea.value;
    
    const linesBefore = value.substring(0, start).split("\n");
    const currentLineIndex = linesBefore.length - 1;
    const allLines = value.split("\n");
    const currentLine = allLines[currentLineIndex];

    if (currentLine.startsWith("- [ ] ")) {
      // Remove checklist prefix
      allLines[currentLineIndex] = currentLine.substring(6);
      textarea.value = allLines.join("\n");
      const newPos = Math.max(0, start - 6);
      textarea.setSelectionRange(newPos, newPos);
    } else {
      // Add checklist prefix
      allLines[currentLineIndex] = "- [ ] " + currentLine;
      textarea.value = allLines.join("\n");
      const newPos = start + 6;
      textarea.setSelectionRange(newPos, newPos);
    }
    
    textarea.focus();
    setCharCount(textarea.value.length);
  }

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedTopic = isNewTopic ? newTopic.trim() || "New topic" : topic;
  const expiryLabel = EXPIRY_OPTIONS.find(o => o.value === expiry)?.label;
  const summary = [
    selectedTopic,
    expiry === "forever" ? "Never expires" : `Expires in ${expiryLabel}`,
    tags.length ? tags.map(t => `#${t}`).join(" ") : null,
  ].filter(Boolean).join(" · ");
  const pill = (on) => (on ? { background: "#111", color: "#fff" } : { background: bare ? "#F0F0F0" : "#fff", color: "#111" });
  const field = bare ? "bg-[#F2F2F2]" : "bg-white";
  const label = "text-[10px] font-semibold uppercase tracking-[0.14em] text-black/45 mb-2";

  const writing = (
          <textarea
            ref={ref}
            rows={bare ? 14 : 4}
            maxLength={500}
            placeholder={bare ? "Start writing…" : "What are you thinking?"}
            onChange={(e) => setCharCount(e.target.value.length)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                const value = ref.current.value;
                const start = ref.current.selectionStart;
                const linesBefore = value.substring(0, start).split("\n");
                const currentLine = linesBefore[linesBefore.length - 1];

                if (currentLine.startsWith("- [ ] ")) {
                  e.preventDefault();
                  if (currentLine.trim() === "- [ ]") {
                    // If line is only the prefix, toggle it off and finish
                    const before = value.substring(0, start - currentLine.length);
                    const after = value.substring(start);
                    ref.current.value = before + (after.startsWith("\n") ? after.substring(1) : after);
                    ref.current.setSelectionRange(before.length, before.length);
                    setCharCount(ref.current.value.length);
                  } else {
                    // Continue checklist on new line
                    const before = value.substring(0, start);
                    const after = value.substring(start);
                    const added = "\n- [ ] ";
                    ref.current.value = before + added + after;
                    ref.current.setSelectionRange(start + added.length, start + added.length);
                    setCharCount(ref.current.value.length);
                  }
                } else if (bare && !(e.metaKey || e.ctrlKey)) {
                  // Writing page: Enter is just a new line
                } else {
                  e.preventDefault();
                  handleDump();
                }
              }
            }}
            className={bare
              ? "w-full min-h-[60vh] bg-transparent pt-6 text-[#111] resize-none outline-none placeholder:text-black/25 text-[19px] leading-relaxed"
              : "w-full bg-transparent px-4 pt-4 pb-1 text-[#111] resize-none outline-none placeholder:text-black/30 text-[calc((16/12)*var(--base-font-size))] leading-relaxed"}
          />
  );
  const checklistButton = (
            <button
              type="button"
              onClick={toggleChecklist}
              className="h-9 px-3 rounded-full flex items-center gap-1.5 text-[13px] font-medium text-black/50 active:bg-black/5"
              title="Make this line a checklist item"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="6" height="6" rx="1.5" /><path d="M4.5 7l1 1 2-2" /><path d="M12 7h9M12 17h9" /><rect x="3" y="14" width="6" height="6" rx="1.5" />
              </svg>
              Checklist
            </button>
  );
  const counter = (
            <span className={`text-[12px] tabular-nums pr-2 ${charCount > 450 ? "text-[#F26B3A]" : "text-black/30"}`}>{charCount}/500</span>
  );
  const optionsToggle = (
    <>
        {/* Options, folded away by default */}
        <button
          onClick={() => setShowOptions(v => !v)}
          className="w-full flex items-center gap-2 px-2 pt-3 pb-1 text-left"
        >
          <span className="text-[13px] font-semibold text-[#111] shrink-0">Options</span>
          <span className="flex-1 min-w-0 text-[13px] text-black/45 truncate">{summary}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(0,0,0,0.4)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
            style={{ transform: showOptions ? "rotate(180deg)" : "none", transition: "transform .2s" }} className="shrink-0">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
    </>
  );
  const optionsPanel = (
    <>
        {showOptions && (
          <div className="px-1 pt-3">
            <p className={label}>Topic</p>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {["General", ...allTopics.filter(t => t !== "General")].slice(0, 5).map(t => (
                <button
                  key={t}
                  onClick={() => { setTopic(t); setIsNewTopic(false); }}
                  className="shrink-0 h-9 px-4 rounded-full text-[14px] font-medium whitespace-nowrap"
                  style={pill(!isNewTopic && topic === t)}
                >
                  {t}
                </button>
              ))}
              <button
                onClick={() => setIsNewTopic(true)}
                className="shrink-0 h-9 px-4 rounded-full text-[14px] font-medium whitespace-nowrap"
                style={pill(isNewTopic)}
              >
                + New
              </button>
            </div>
            {isNewTopic && (
              <input
                className={`w-full h-11 mt-2 ${field} rounded-[14px] px-4 text-[15px] text-[#111] outline-none placeholder:text-black/30`}
                placeholder="Name your topic"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                autoFocus
              />
            )}

            <p className={`${label} mt-4`}>Expires</p>
            <div className="grid grid-cols-4 gap-2">
              {EXPIRY_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => setExpiry(opt.value)}
                  className="h-10 rounded-full text-[14px] font-medium"
                  style={pill(expiry === opt.value)}
                >
                  {opt.value === "forever" ? "Never" : opt.label}
                </button>
              ))}
            </div>

            <p className={`${label} mt-4`}>Tags</p>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {tags.map(t => (
                  <span key={t} className="h-8 pl-3 pr-1.5 rounded-full bg-[#111] text-white text-[13px] font-medium flex items-center gap-1 break-all">
                    {t}
                    <button onClick={() => setTags(tags.filter(x => x !== t))} aria-label={`Remove ${t}`} className="w-5 h-5 rounded-full flex items-center justify-center opacity-70">
                      <svg width="8" height="8" viewBox="0 0 14 14" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"><path d="M2 2l10 10M12 2L2 12" /></svg>
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="relative">
              <input
                className={`w-full h-11 ${field} rounded-[14px] px-4 text-[15px] text-[#111] outline-none placeholder:text-black/30`}
                placeholder="Add a tag and press Enter"
                value={tagInput}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => { setTagInput(e.target.value); setShowSuggestions(true); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }}
              />
              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute bottom-full left-0 mb-2 w-full bg-white border border-black/[0.06] rounded-[16px] p-1.5 z-50 shadow-[0_12px_32px_rgba(0,0,0,0.12)]">
                  {suggestions.map(sug => (
                    <button
                      key={sug}
                      onClick={() => addTag(sug)}
                      className="w-full text-left px-3 h-10 rounded-[10px] text-[14px] text-[#111] hover:bg-[#F5F5F5]"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
    </>
  );

  if (bare) {
    return (
      <div className="relative flex flex-col" ref={containerRef}>
        <RichEditor
          ref={richRef}
          autoFocus
          onChange={() => setCharCount(richRef.current?.getText().trim().length || 0)}
          onSubmit={handleDump}
          toolbarEnd={
            <>
              <button
                onClick={() => setShowOptions(v => !v)}
                title={summary}
                className="h-8 max-w-[260px] px-3 rounded-[8px] flex items-center gap-1.5 text-[13px] text-black/55 hover:bg-black/[0.05]"
              >
                <span className="font-semibold text-[#111]">Options</span>
                <span className="truncate">{summary}</span>
              </button>
              <button
                onClick={handleDump}
                disabled={charCount === 0}
                title="Dump it (⌘ Enter)"
                className="h-8 px-4 rounded-full bg-[#111] text-white text-[13px] font-semibold disabled:opacity-25 transition-opacity shrink-0"
              >
                Dump it
              </button>
            </>
          }
        />
        {showOptions && (
          <div className="absolute right-0 top-11 z-20 w-[420px] bg-white rounded-[18px] px-4 pb-4 border border-black/[0.06] shadow-[0_16px_40px_rgba(0,0,0,0.12)]">
            {optionsPanel}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative px-4 pt-4" ref={containerRef}>
      <div className="rounded-[22px] bg-[#F5F5F5] p-3">
        {/* Writing area */}
        <div className="bg-white rounded-[18px]">
          {writing}
          <div className="flex items-center justify-between px-2 pb-2">
            {checklistButton}
            {counter}
          </div>
        </div>

        {optionsToggle}

        {optionsPanel}

        <button
          onClick={handleDump}
          disabled={charCount === 0}
          className="mt-3 w-full h-14 rounded-[18px] bg-[#111] text-white text-[16px] font-semibold active:opacity-90 disabled:opacity-30 transition-opacity"
        >
          Dump it
        </button>
      </div>
    </div>
  );
}
