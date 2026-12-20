import crypto from "node:crypto";
import { getSupabaseAdmin } from "./supabaseAdmin";

function hashToken(plaintext) {
  return crypto.createHash("sha256").update(plaintext).digest("hex");
}

// Resolves a request's `Authorization: Bearer <device token>` header into the
// paired user's id. Returns null if missing, malformed, unknown, or revoked.
// The returned userId is the ONLY source of truth for who a device sync request
// belongs to - callers must never trust a user/idea id from the request body.
export async function resolveDeviceToken(req) {
  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  const plaintext = match[1].trim();
  if (!plaintext) return null;

  const tokenHash = hashToken(plaintext);
  const admin = getSupabaseAdmin();

  const { data, error } = await admin
    .from("device_tokens")
    .select("id, user_id, device_name, platform, revoked_at")
    .eq("token_hash", tokenHash)
    .is("revoked_at", null)
    .single();

  if (error || !data) return null;

  // Fire-and-forget - a failed heartbeat touch shouldn't fail the sync request.
  admin
    .from("device_tokens")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", data.id)
    .then(() => {}, () => {});

  return { userId: data.user_id, deviceId: data.id, deviceName: data.device_name, platform: data.platform };
}
