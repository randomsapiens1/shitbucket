import { resolveDeviceToken } from "@/lib/deviceAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { MOVEMENT_PATTERNS, isDateKey, getKnownExercises, getPersonalRecords } from "@/lib/workoutLog";
import { genId } from "@/lib/utils";

// Requires an explicit offset (e.g. +05:30) rather than bare Z or a naive timestamp,
// so the device's own local calendar day is used instead of guessing from server UTC.
const LOGGED_AT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?[+-]\d{2}:\d{2}$/;

function resolveDateKey(body) {
  if (body.date !== undefined) {
    if (typeof body.date !== "string" || !isDateKey(body.date)) {
      return { error: "date must be a YYYY-MM-DD string." };
    }
    return { dateKey: body.date };
  }
  if (body.logged_at !== undefined) {
    if (typeof body.logged_at !== "string" || !LOGGED_AT_RE.test(body.logged_at)) {
      return { error: "logged_at must be an ISO 8601 timestamp with a timezone offset (e.g. +05:30), not Z." };
    }
    return { dateKey: body.logged_at.slice(0, 10) };
  }
  return { error: "Either date or logged_at is required." };
}

function normalizeSets(rawSets) {
  if (!Array.isArray(rawSets) || rawSets.length === 0) return { error: "sets must be a non-empty array." };
  if (rawSets.length > 50) return { error: "sets must have at most 50 entries." };

  const cleaned = [];
  for (const s of rawSets) {
    const reps = Number(s?.reps);
    if (!Number.isFinite(reps) || reps < 1 || reps > 1000) {
      return { error: "Each set requires reps between 1 and 1000." };
    }
    let weight = null;
    if (s?.weight !== null && s?.weight !== undefined && s?.weight !== "") {
      weight = Number(s.weight);
      if (!Number.isFinite(weight) || weight < 0 || weight > 1000) {
        return { error: "weight must be a number between 0 and 1000, or null." };
      }
    }
    cleaned.push({ weight, reps });
  }
  return { sets: cleaned };
}

function normalizeEntry(body) {
  const { dateKey, error: dateError } = resolveDateKey(body);
  if (dateError) return { error: dateError };

  const exercise = typeof body.exercise === "string" ? body.exercise.trim() : "";
  if (!exercise || exercise.length > 120) {
    return { error: "exercise is required and must be at most 120 characters." };
  }

  let category = null;
  if (body.category !== undefined && body.category !== null && body.category !== "") {
    if (!MOVEMENT_PATTERNS.includes(body.category)) {
      return { error: `category must be one of: ${MOVEMENT_PATTERNS.join(", ")}.` };
    }
    category = body.category;
  }

  const { sets, error: setsError } = normalizeSets(body.sets);
  if (setsError) return { error: setsError };

  const clientEntryId = typeof body.client_entry_id === "string" ? body.client_entry_id.trim().slice(0, 64) : "";
  const id = clientEntryId || genId();

  return { dateKey, entry: { id, exercise, category, sets } };
}

// GET: exercise autocomplete + PR context for a device's on-band picker, since this
// app has no canonical exercise taxonomy - only history-derived names.
export async function GET(req) {
  const device = await resolveDeviceToken(req);
  if (!device) {
    return Response.json({ error: "Invalid or revoked device token." }, { status: 401 });
  }

  const admin = getSupabaseAdmin();
  const { data: idea, error } = await admin
    .from("ideas")
    .select("template_data")
    .eq("user_id", device.userId)
    .ilike("topic", "workout")
    .limit(1)
    .maybeSingle();

  if (error) {
    return Response.json({ error: "Failed to load workout data." }, { status: 500 });
  }

  const log = idea?.template_data || {};
  return Response.json({
    known_exercises: getKnownExercises(log),
    personal_records: getPersonalRecords(log),
  });
}

// POST: log one set-group, or batch several via { entries: [...] }. Auth is a paired
// device token - the request body must never be trusted to name a user/idea, only
// device.userId (resolved server-side) is used to scope the write.
export async function POST(req) {
  const device = await resolveDeviceToken(req);
  if (!device) {
    return Response.json({ error: "Invalid or revoked device token." }, { status: 401 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const isBatch = Array.isArray(body?.entries);
  const rawEntries = isBatch ? body.entries : [body];

  if (rawEntries.length === 0) {
    return Response.json({ error: "No entries provided." }, { status: 400 });
  }
  if (rawEntries.length > 50) {
    return Response.json({ error: "At most 50 entries per request." }, { status: 400 });
  }

  const admin = getSupabaseAdmin();
  const results = [];

  for (const raw of rawEntries) {
    const clientEntryId = typeof raw?.client_entry_id === "string" ? raw.client_entry_id : undefined;
    const { dateKey, entry, error } = normalizeEntry(raw || {});
    if (error) {
      results.push({ client_entry_id: clientEntryId, status: "rejected", error });
      continue;
    }

    try {
      const { data, error: rpcError } = await admin.rpc("append_workout_entry", {
        p_user_id: device.userId,
        p_date_key: dateKey,
        p_entry: entry,
      });
      if (rpcError) throw rpcError;
      results.push({
        client_entry_id: entry.id,
        status: data?.duplicate ? "duplicate" : "created",
        date: dateKey,
        entry_id: entry.id,
      });
    } catch (e) {
      results.push({ client_entry_id: clientEntryId || entry.id, status: "rejected", error: e.message || "Failed to save set." });
    }
  }

  if (!isBatch) {
    const r = results[0];
    if (r.status === "rejected") {
      return Response.json({ error: r.error }, { status: 400 });
    }
    return Response.json({ ok: true, date: r.date, entry_id: r.entry_id, duplicate: r.status === "duplicate" });
  }

  return Response.json({ ok: true, results });
}
