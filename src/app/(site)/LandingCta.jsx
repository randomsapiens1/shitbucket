"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

export default function LandingCta({ compact = false }) {
  const router = useRouter();
  const [loggedIn, setLoggedIn] = useState(null);

  useEffect(() => {
    // An installed app opened at the old start URL ("/") should land in the tool, not the site.
    if (window.matchMedia?.("(display-mode: standalone)").matches) {
      router.replace("/app");
      return;
    }
    supabase.auth.getSession()
      .then(({ data: { session } }) => setLoggedIn(!!session))
      .catch(() => setLoggedIn(false));
  }, [router]);

  const href = loggedIn ? "/app" : "/login";

  if (compact) {
    return (
      <Link href={href} className="text-[11px] font-black uppercase tracking-[0.15em] hover:text-[#FF6A00] transition-colors">
        {loggedIn ? "Open app →" : "Log in"}
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className="inline-block bg-black text-white border-2 border-black rounded-xl px-7 py-4 font-black uppercase tracking-[0.15em] text-sm shadow-[4px_4px_0px_#FF6A00] transition-all hover:bg-[#FF6A00] hover:shadow-[4px_4px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
    >
      {loggedIn ? "Open your bucket →" : "Start dumping →"}
    </Link>
  );
}
