"use client";
import { useEffect, useState } from "react";
import { Pills, PRIMARY, Section } from "@/components/games/ui";
import { ErrorText, FIELD, useSave } from "@/components/money/ui";
import { inviteToken } from "@/lib/finance";
import { acceptMoneyInvite, createSpace, getMoneyInvite } from "@/lib/financeDb";
import { supabase } from "@/lib/supabase";

// First visit: start a shared space, or join one with the link your partner sent
export default function SetupScreen({ onCreated }) {
  const [mode, setMode] = useState("start");
  const [name, setName] = useState("Our money");
  const [link, setLink] = useState("");
  const [invite, setInvite] = useState(null); // { token, space_name, inviter_name }
  const [displayName, setDisplayName] = useState("");
  const { busy, error, setError, run } = useSave();
  const token = inviteToken(link);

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

  // First shows whose space it is, then joins on the second tap
  const join = () => run(async () => {
    if (invite?.token !== token) {
      const found = await getMoneyInvite(token);
      if (!found) throw new Error("This invite has expired or was already used. Ask for a new link.");
      setInvite({ ...found, token });
      return;
    }
    await acceptMoneyInvite(token, displayName.trim());
    await onCreated();
  });

  const joining = mode === "join";
  const found = joining && invite && invite.token === token ? invite : null;
  const ready = displayName.trim() && (joining ? token : name.trim());

  return (
    <div className="max-w-xl">
      <h1 className="text-[30px] font-bold tracking-[-0.03em] mb-2">Money</h1>
      <p className="text-[16px] text-black/60 mb-8 leading-relaxed">
        One place for the money you two share. Put money in, pay for the home, and save the rest in funds.
      </p>
      <div className="mb-7">
        <Pills
          options={[{ key: "start", label: "Start a space" }, { key: "join", label: "Join with a link" }]}
          value={mode}
          onChange={(v) => { if (v) { setMode(v); setError(null); } }}
        />
      </div>
      {joining ? (
        <Section title="Invite link">
          <input
            value={link}
            onChange={(e) => { setLink(e.target.value); setError(null); }}
            placeholder="Paste the link your partner sent"
            aria-label="Invite link"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={FIELD}
          />
          {link.trim() && !token && <p className="text-[13px] text-black/55 mt-2">That doesn&apos;t look like a full invite link. Copy the whole link and paste it again.</p>}
        </Section>
      ) : (
        <Section title="Space name">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Space name" className={FIELD} />
        </Section>
      )}
      <Section title="Your name" hint="Shown next to what you add">
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} aria-label="Your name" className={FIELD} />
      </Section>
      {found && (
        <p className="text-[15px] text-black/60 mb-4">
          {`${found.inviter_name} invited you to ${found.space_name}. You'll both see and be able to change everything in it. Nothing else in your account is shared.`}
        </p>
      )}
      <ErrorText>{error}</ErrorText>
      <button onClick={joining ? join : create} disabled={!ready || busy} className={PRIMARY}>
        {joining
          ? found ? (busy ? "Joining…" : `Join ${found.space_name}`) : (busy ? "Checking…" : "Continue")
          : busy ? "Creating…" : "Create shared space"}
      </button>
    </div>
  );
}
