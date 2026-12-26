"use client";
import { useEffect, useState } from "react";
import { Section, PRIMARY } from "@/components/games/ui";
import { ErrorText, FIELD, useSave } from "@/components/money/ui";
import { createSpace } from "@/lib/financeDb";
import { supabase } from "@/lib/supabase";

// First visit: start a shared space
export default function SetupScreen({ onCreated }) {
  const [name, setName] = useState("Our money");
  const [displayName, setDisplayName] = useState("");
  const { busy, error, run } = useSave();

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const username = session?.user?.user_metadata?.username;
      if (username) setDisplayName(d => d || username);
    });
  }, []);

  const create = () => run(async () => {
    await createSpace({ name: name.trim(), displayName: displayName.trim() });
    await onCreated();
  });

  return (
    <div className="max-w-xl">
      <h1 className="text-[30px] font-bold tracking-[-0.03em] mb-2">Money</h1>
      <p className="text-[16px] text-black/60 mb-8 leading-relaxed">
        One place for two people to track what comes in, what goes out and what you&apos;re saving for. Start a space, then invite your partner. If they already started one, ask them for an invite link instead.
      </p>
      <Section title="Space name">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Space name" className={FIELD} />
      </Section>
      <Section title="Your name" hint="Shown next to what you add">
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} aria-label="Your name" className={FIELD} />
      </Section>
      <ErrorText>{error}</ErrorText>
      <button onClick={create} disabled={!name.trim() || !displayName.trim() || busy} className={PRIMARY}>
        {busy ? "Creating…" : "Create shared space"}
      </button>
    </div>
  );
}
