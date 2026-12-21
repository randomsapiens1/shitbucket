"use client";
import { useRef, useState } from "react";
import { genId } from "@/lib/utils";
import PageHeader from "@/components/ui/PageHeader";
import { CARD, LABEL, ACCENT } from "@/components/games/ui";
import { useQuickAction } from "@/lib/quickActions";

function Check({ done, onClick, label }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={`w-6 h-6 shrink-0 rounded-full border-[1.8px] flex items-center justify-center transition-colors duration-300 ${
        done ? "border-transparent" : "border-black/25 active:border-black/50"
      }`}
      style={done ? { background: ACCENT } : undefined}
    >
      {done && (
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 6.2l2.3 2.3 4.7-4.9" />
        </svg>
      )}
    </button>
  );
}

function TaskRow({ task, first, onToggle, onRemove }) {
  return (
    <div className={`flex items-center gap-3 min-h-[52px] py-2 ${first ? "" : "border-t border-black/[0.06]"}`}>
      <Check done={task.done} onClick={onToggle} label={task.done ? "Mark as not done" : "Mark as done"} />
      <span className={`flex-1 min-w-0 text-[15px] break-words ${task.done ? "text-black/35 line-through" : "text-[#111]"}`}>
        {task.text}
      </span>
      <button onClick={onRemove} aria-label="Delete task" className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-black/25 active:text-black/60">
        <svg width="12" height="12" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M2 2l10 10M12 2L2 12" /></svg>
      </button>
    </div>
  );
}

// Permanent To-do tab: a plain checklist stored in the idea's `tasks` array
// ({ id, text, done, ts, doneAt }), the same shape TasksSection uses, so the
// Android widget and older ideas read it the same way.
export default function TodoPage({ idea, onUpdate, onOpenNav }) {
  const [draft, setDraft] = useState("");
  const [showDone, setShowDone] = useState(false);
  const inputRef = useRef(null);

  // "Task" quick action from the bottom bar
  useQuickAction("task", () => inputRef.current?.focus());

  const tasks = idea.tasks || [];
  const open = tasks.filter(t => !t.done);
  const done = tasks.filter(t => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));

  function add(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onUpdate(i => { i.tasks = [...(i.tasks || []), { id: genId(), text, done: false, ts: Date.now() }]; });
    setDraft("");
  }

  const toggle = (id) => onUpdate(i => {
    i.tasks = (i.tasks || []).map(t => (t.id === id ? { ...t, done: !t.done, doneAt: !t.done ? Date.now() : null } : t));
  });
  const remove = (id) => onUpdate(i => { i.tasks = (i.tasks || []).filter(t => t.id !== id); });
  const clearDone = () => onUpdate(i => { i.tasks = (i.tasks || []).filter(t => !t.done); });

  return (
    <div className="text-[#111]">
      <PageHeader title="To-do" onOpenNav={onOpenNav} />

      <form onSubmit={add} className={`${CARD} flex items-center gap-2 pl-5 pr-2 h-14 mb-6`}>
        <input
          ref={inputRef}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          placeholder="Add a task"
          enterKeyHint="done"
          className="flex-1 min-w-0 bg-transparent outline-none text-[16px] placeholder:text-black/35"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Add task"
          className="w-10 h-10 shrink-0 rounded-full bg-[#111] text-white flex items-center justify-center sb-press disabled:opacity-20"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </form>

      <div className="flex items-baseline justify-between mb-2">
        <p className={LABEL}>Open</p>
        <p className="text-[12px] text-black/40 tabular-nums">{open.length} left</p>
      </div>
      {open.length === 0 ? (
        <p className="text-[14px] text-black/45 py-4">{tasks.length ? "All done. Nice." : "Nothing here yet. Add your first task above."}</p>
      ) : (
        <div className="mb-6">
          {open.map((t, i) => (
            <TaskRow key={t.id} task={t} first={i === 0} onToggle={() => toggle(t.id)} onRemove={() => remove(t.id)} />
          ))}
        </div>
      )}

      {done.length > 0 && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <button onClick={() => setShowDone(s => !s)} className={`${LABEL} flex items-center gap-1.5`}>
              Done · {done.length}
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" className={`transition-transform duration-300 ${showDone ? "rotate-180" : ""}`}>
                <path d="M2 3.5l3 3 3-3" />
              </svg>
            </button>
            {showDone && (
              <button onClick={clearDone} className="text-[12px] font-semibold text-black/45 active:text-black">Clear done</button>
            )}
          </div>
          {showDone && done.map((t, i) => (
            <TaskRow key={t.id} task={t} first={i === 0} onToggle={() => toggle(t.id)} onRemove={() => remove(t.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
