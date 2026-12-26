"use client";
import { useState } from "react";
import { FullScreen, Section, CARD } from "@/components/games/ui";
import { DeleteButton, ErrorText, useSave } from "@/components/money/ui";
import { createMoneyInvite, leaveSpace } from "@/lib/financeDb";

// Makes a single-use link for the second person
export function InviteCard() {
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const { busy, error, run } = useSave();

  const create = () => run(async () => {
    const token = await createMoneyInvite();
    setLink(`${window.location.origin}/invite/money?token=${token}`);
  });
  const copy = () => run(async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  });

  return (
    <div className={`${CARD} p-4`}>
      <p className="text-[17px] font-semibold">Invite your partner</p>
      <p className="text-[14px] text-black/55 mt-1 mb-4">
        They&apos;ll see and be able to change everything in this space, including what you&apos;ve already added. Your ideas, workouts and period log stay private.
      </p>
      <ErrorText>{error}</ErrorText>
      {link ? (
        <>
          <div className="flex gap-2">
            <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Invite link" className="flex-1 min-w-0 h-11 rounded-full bg-white px-4 text-[14px] text-black/60 outline-none" />
            <button onClick={copy} className="h-11 px-5 rounded-full bg-[#111] text-white text-[14px] font-semibold sb-press">{copied ? "Copied" : "Copy"}</button>
          </div>
          <p className="text-[13px] text-black/50 mt-2.5">Works once, for 7 days. Send it only to them. They can open it, or paste it in Money under Join with a link.</p>
        </>
      ) : (
        <button onClick={create} disabled={busy} className="h-11 px-5 rounded-full bg-[#111] text-white text-[14px] font-semibold sb-press disabled:opacity-40">
          {busy ? "Creating…" : "Create invite link"}
        </button>
      )}
    </div>
  );
}

export default function SpaceSheet({ open, space, people, userId, onLeft, onClose }) {
  const { busy, error, run } = useSave();
  const alone = people.length < 2;
  const leave = () => run(async () => {
    await leaveSpace();
    onLeft();
  });

  return (
    <FullScreen open={open} title={space.name} onClose={onClose}>
      <Section title="People">
        {people.map(p => (
          <div key={p.id} className="flex items-center gap-3 h-14">
            <span aria-hidden className="w-9 h-9 rounded-full bg-[#111] text-white text-[14px] font-semibold flex items-center justify-center">{p.name[0].toUpperCase()}</span>
            <span className="text-[16px] font-semibold">{p.name}</span>
            {p.id === userId && <span className="text-[14px] text-black/45">You</span>}
          </div>
        ))}
      </Section>
      {alone && <div className="mb-7"><InviteCard /></div>}
      <ErrorText>{error}</ErrorText>
      <DeleteButton
        label={alone ? "Delete space" : "Leave space"}
        question={alone
          ? "You're the only one here, so this deletes every expense, budget and goal in the space. It can't be undone."
          : "You'll lose access straight away. Everything stays with your partner, including what you added."}
        onDelete={leave}
        busy={busy}
      />
    </FullScreen>
  );
}

