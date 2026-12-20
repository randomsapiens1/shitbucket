import { createClient } from "@supabase/supabase-js";

// Server-only client using the service-role key, which bypasses Row Level Security.
// Never import this from a "use client" component - every caller must scope its own
// queries by a userId it has already resolved and trusts (see deviceAuth.js).
if (typeof window !== "undefined") {
  throw new Error("supabaseAdmin must not be imported in client code.");
}

let client = null;

export function getSupabaseAdmin() {
  if (client) return client;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Missing Supabase admin env vars. Check SUPABASE_SERVICE_ROLE_KEY in .env.local");
  }

  client = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
