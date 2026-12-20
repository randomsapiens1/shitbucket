import { setVapidDetails, sendNotification } from "web-push";
import { handleSchedule } from "@vercel/schedules";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getReminderDue } from "@/lib/cycle";

// Runs hourly (see vercel.json). Each subscriber gets reminders at 9am in their own timezone:
// 2 days before the predicted period, and on the predicted day. Private: only Vercel's
// scheduler can invoke this function, so there is no secret to check.
const SEND_HOUR = 9;

function localParts(timezone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date())
      .map(p => [p.type, p.value])
  );
  return { dateKey: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

export const POST = handleSchedule(async (metadata) => {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    console.error("period-reminders: VAPID keys are not configured");
    return;
  }
  setVapidDetails(process.env.VAPID_SUBJECT || "https://www.shitbucket.fyi", publicKey, privateKey);

  const db = getSupabaseAdmin();
  const { data: subs, error } = await db.from("push_subscriptions").select("*");
  if (error) throw new Error(`Loading subscriptions failed: ${error.message}`);

  // Group subscriptions per user; a user's devices share one timezone check (first one wins)
  const byUser = new Map();
  for (const s of subs || []) {
    if (!byUser.has(s.user_id)) byUser.set(s.user_id, []);
    byUser.get(s.user_id).push(s);
  }

  let sent = 0;
  for (const [userId, userSubs] of byUser) {
    const { dateKey: today, hour } = localParts(userSubs[0].timezone || "UTC");
    if (hour !== SEND_HOUR) continue;

    const { data: workout } = await db
      .from("ideas")
      .select("template_data")
      .eq("user_id", userId)
      .ilike("topic", "workout")
      .limit(1)
      .maybeSingle();
    const reminder = getReminderDue(workout?.template_data?.__cycle || null, today);
    if (!reminder) continue;

    // Claim this reminder first so overlapping or repeated runs can't double-send
    const { error: claimError } = await db
      .from("period_reminders_sent")
      .insert({ user_id: userId, target_date: reminder.target, kind: reminder.kind });
    if (claimError) continue; // already sent (primary key conflict) or insert failed

    const payload = JSON.stringify({ title: reminder.title, body: reminder.body, url: "/app?view=period", tag: `period-${reminder.target}` });
    for (const s of userSubs) {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
        sent += 1;
      } catch (e) {
        // 404/410: the browser dropped this subscription; clean it up
        if (e.statusCode === 404 || e.statusCode === 410) {
          await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        } else {
          console.error("period-reminders: push failed", e.statusCode, e.body);
        }
      }
    }
  }
  console.warn(`period-reminders ${metadata.executionId}: sent ${sent} notification(s)`);
});
