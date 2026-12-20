"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Auth from "@/components/Auth";
import LoadingScreen from "@/components/ui/LoadingScreen";

export default function LoginPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    supabase.auth.getSession()
      .then(({ data: { session } }) => {
        if (session) router.replace("/app");
        else setChecking(false);
      })
      .catch(() => setChecking(false));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) router.replace("/app");
    });
    return () => subscription.unsubscribe();
  }, [router]);

  if (checking) return <LoadingScreen />;
  return <Auth />;
}
