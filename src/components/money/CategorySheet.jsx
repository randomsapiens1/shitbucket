"use client";
import { useEffect, useState } from "react";
import { FullScreen, Section } from "@/components/games/ui";
import { ErrorText, FIELD, RED, SMALL_BUTTON, useSave } from "@/components/money/ui";
import { saveCategory } from "@/lib/financeDb";
import { genId } from "@/lib/utils";

const DARK_BUTTON = "h-10 px-4 rounded-full bg-[#111] text-white text-[14px] font-semibold sb-press disabled:opacity-40";
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Add, rename, remove and bring back categories, for both people
export default function CategorySheet({ open, categories, space, onChanged, onClose }) {
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState(null); // key of the open row
  const [name, setName] = useState("");
  const { busy, error, setError, run } = useSave();
  const current = categories.filter(c => !c.removed);
  const removed = categories.filter(c => c.removed);

  useEffect(() => {
    if (!open) return;
    setNewName("");
    setEditing(null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = (fn) => run(async () => {
    await fn();
    await onChanged();
    setEditing(null);
  });

  const add = () => save(async () => {
    if (current.some(c => same(c.label, newName))) throw new Error(`You already have ${newName.trim()}.`);
    // The name of a removed one brings that back, with its history
    const old = removed.find(c => same(c.label, newName));
    await saveCategory(space.id, old
      ? { ...old, removed: false }
      : { key: `c-${genId()}`, label: newName.trim(), removed: false });
    setNewName("");
  });
  const rename = (c) => save(async () => {
    if (categories.some(o => o.key !== c.key && same(o.label, name))) throw new Error(`There's already a category called ${name.trim()}.`);
    await saveCategory(space.id, { ...c, label: name.trim() });
  });

  return (
    <FullScreen open={open} title="Categories" subtitle="Changes apply for both of you" onClose={onClose}>
      <Section title="Add new">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newName.trim()) add(); }}>
          <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={40} placeholder="Medicine, gym…" aria-label="New category" className={`${FIELD} flex-1 min-w-0`} />
          <button type="submit" disabled={!newName.trim() || busy} className="shrink-0 h-14 px-6 rounded-[18px] bg-[#111] text-white text-[15px] font-semibold sb-press disabled:opacity-30">Add</button>
        </form>
      </Section>
      <ErrorText>{error}</ErrorText>

      <Section title="Your categories">
        {current.map((c, i) => (
          <div key={c.key} className={i > 0 ? "border-t border-black/[0.06]" : ""}>
            {editing === c.key ? (
              <form className="py-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) rename(c); }}>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus aria-label="Category name" className={FIELD} />
                <div className="flex items-center gap-2 mt-2">
                  <button type="submit" disabled={!name.trim() || busy} className={DARK_BUTTON}>Save</button>
                  <button type="button" onClick={() => setEditing(null)} className={SMALL_BUTTON}>Cancel</button>
                  {current.length > 1 && (
                    <button type="button" onClick={() => save(() => saveCategory(space.id, { ...c, removed: true }))} disabled={busy} className="h-10 px-3 ml-auto text-[14px] font-semibold disabled:opacity-40" style={{ color: RED }}>Remove</button>
                  )}
                </div>
              </form>
            ) : (
              <button onClick={() => { setEditing(c.key); setName(c.label); setError(null); }} aria-label={`Edit ${c.label}`} className="w-full h-[52px] flex items-center justify-between gap-3 text-left">
                <span className="text-[16px] font-medium truncate">{c.label}</span>
                <span className="text-[13px] font-semibold text-black/50">Edit</span>
              </button>
            )}
          </div>
        ))}
        <p className="text-[13px] text-black/50 mt-3">Expenses already in a category stay there if you remove it.</p>
      </Section>

      {removed.length > 0 && (
        <Section title="Removed">
          {removed.map((c, i) => (
            <div key={c.key} className={`${i > 0 ? "border-t border-black/[0.06]" : ""} h-[52px] flex items-center justify-between gap-3`}>
              <span className="text-[16px] text-black/50 truncate">{c.label}</span>
              <button onClick={() => save(() => saveCategory(space.id, { ...c, removed: false }))} disabled={busy} aria-label={`Bring back ${c.label}`} className={SMALL_BUTTON}>Bring back</button>
            </div>
          ))}
        </Section>
      )}
    </FullScreen>
  );
}
