"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { acceptMoneyInvite, getMoneyInvite } from "@/lib/financeDb";
import { ErrorText, FIELD, useSave } from "@/components/money/ui";
import { PRIMARY } from "@/components/games/ui";
import LoadingScreen from "@/components/ui/LoadingScreen";

function MoneyInvite() {
  const token = useSearchParams().get("token");
  const router = useRouter();
  const [state, setState] = useState({ loading: true, invite: null, error: null });
  const [session, setSession] = useState(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);
  const { busy, error, setError, run } = useSave();

  useEffect(() => {
    (token ? getMoneyInvite(token) : Promise.resolve(null))
      .then(invite => setState({ loading: false, invite, error: null }))
      .catch(e => setState({ loading: false, invite: null, error: e.message }));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, sess) => {
      setSession(sess);
      const username = sess?.user?.user_metadata?.username;
      if (username) setName(n => n || username);
    });
    return () => subscription.unsubscribe();
  }, [token]);

  const join = () => run(async () => {
    if (!session) {
      const credentials = { email: email.trim(), password };
      const { data, error } = isSignUp
        ? await supabase.auth.signUp({ ...credentials, options: { data: { username: name.trim() }, emailRedirectTo: window.location.href } })
        : await supabase.auth.signInWithPassword(credentials);
      if (error) throw error;
      if (!data.session) { setCheckEmail(true); return; }
    }
    await acceptMoneyInvite(token, name.trim());
    router.replace("/app?view=money");
  });

  if (state.loading) return <LoadingScreen />;

  const { invite } = state;
  return (
    <div className="ph-no-capture min-h-screen bg-white text-[#111] flex flex-col justify-center px-5 py-10">
      <div className="w-full max-w-sm mx-auto">
        <img src="/logo-shitBucket-day.png" alt="ShitBucket" className="w-14 h-14 object-contain mb-6" />

        {!invite ? (
          <>
            <h1 className="text-[28px] font-bold tracking-[-0.03em] mb-2">{state.error ? "Couldn't open this invite" : "This invite no longer works"}</h1>
            <p className="text-[16px] text-black/60 mb-6">{state.error || "It has expired or was already used. Ask for a new link."}</p>
            <a href="/app" className="text-[16px] font-semibold underline underline-offset-4">Go to ShitBucket</a>
          </>
        ) : checkEmail ? (
          <>
            <h1 className="text-[28px] font-bold tracking-[-0.03em] mb-2">Confirm your email</h1>
            <p className="text-[16px] text-black/60">We sent a link to {email.trim()}. Confirm it, then open this invite again to join.</p>
          </>
        ) : (
          <>
            <h1 className="text-[28px] font-bold tracking-[-0.03em] mb-2">Join {invite.space_name}</h1>
            <p className="text-[16px] text-black/60 mb-6">
              {`${invite.inviter_name} invited you to manage money together. You'll both see and be able to change everything in this space. Nothing else in your account is shared.`}
            </p>
            <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); join(); }}>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required placeholder="Your name" aria-label="Your name" autoComplete="given-name" className={FIELD} />
              {!session && (
                <>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="Email" aria-label="Email" autoComplete="email" className={FIELD} />
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Password" aria-label="Password" autoComplete={isSignUp ? "new-password" : "current-password"} className={FIELD} />
                </>
              )}
              <ErrorText>{error}</ErrorText>
              <button type="submit" disabled={busy || !name.trim()} className={PRIMARY}>
                {busy ? "Joining…" : session ? "Join" : isSignUp ? "Create account and join" : "Log in and join"}
              </button>
            </form>
            {session ? (
              <p className="text-[14px] text-black/50 text-center mt-4">Joining as {session.user.email}</p>
            ) : (
              <button onClick={() => { setIsSignUp(!isSignUp); setError(null); }} className="w-full h-12 mt-2 text-[15px] font-medium text-black/60">
                {isSignUp ? "I already have an account" : "I'm new here"}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function MoneyInvitePage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <MoneyInvite />
    </Suspense>
  );
}
