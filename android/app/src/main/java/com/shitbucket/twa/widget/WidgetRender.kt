package com.shitbucket.twa.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import com.shitbucket.twa.MainActivity
import com.shitbucket.twa.R
import org.json.JSONObject

// Draws the three widgets from the cached /api/widget payload
object WidgetRender {
    private val INK = Color.parseColor("#111111")
    private val DIM = Color.parseColor("#8C8C8C")
    private val WHITE = Color.WHITE

    private val DAY_IDS = intArrayOf(R.id.d0, R.id.d1, R.id.d2, R.id.d3, R.id.d4, R.id.d5, R.id.d6)
    private val ROW_IDS = intArrayOf(R.id.row0, R.id.row1, R.id.row2, R.id.row3, R.id.row4)
    private val CHECK_IDS = intArrayOf(R.id.check0, R.id.check1, R.id.check2, R.id.check3, R.id.check4)
    private val TEXT_IDS = intArrayOf(R.id.text0, R.id.text1, R.id.text2, R.id.text3, R.id.text4)

    fun updateAll(c: Context) {
        val mgr = AppWidgetManager.getInstance(c)
        for (cls in listOf(WorkoutWidget::class.java, PeriodWidget::class.java, TodoWidget::class.java)) {
            val ids = mgr.getAppWidgetIds(ComponentName(c, cls))
            if (ids.isNotEmpty()) mgr.updateAppWidget(ids, build(c, cls))
        }
    }

    fun build(c: Context, cls: Class<*>): RemoteViews {
        val data = if (WidgetStore.token(c) != null) WidgetStore.data(c) else null
        return when (cls) {
            WorkoutWidget::class.java -> workout(c, data)
            PeriodWidget::class.java -> period(c, data)
            else -> todo(c, data)
        }
    }

    // ── Links ──
    // Opens a page of the web app inside the installed app
    fun openApp(c: Context, path: String): PendingIntent {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(WidgetApi.BASE + path))
            .setClass(c, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        return PendingIntent.getActivity(c, path.hashCode(), intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    private fun connect(c: Context): PendingIntent {
        val intent = Intent(c, ConnectActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return PendingIntent.getActivity(c, 1, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    private fun plural(n: Int, word: String) = "$n $word${if (n == 1) "" else "s"}"

    // ── Workout ──
    private fun workout(c: Context, data: JSONObject?): RemoteViews {
        val v = RemoteViews(c.packageName, R.layout.widget_workout)
        val w = data?.optJSONObject("workout")
        if (w == null) {
            v.setTextViewText(R.id.headline, c.getString(R.string.not_connected))
            v.setTextViewText(R.id.subline, "See today's exercises here")
            v.setTextViewText(R.id.week_count, "")
            v.setViewVisibility(R.id.week, View.INVISIBLE)
            v.setOnClickPendingIntent(R.id.root, connect(c))
            v.setOnClickPendingIntent(R.id.add, connect(c))
            return v
        }
        val today = w.optJSONObject("today") ?: JSONObject()
        val exercises = today.optInt("exercises")
        val names = today.optJSONArray("names")?.let { a -> (0 until a.length()).map { a.optString(it) } } ?: emptyList()

        v.setViewVisibility(R.id.week, View.VISIBLE)
        v.setTextViewText(R.id.week_count, "${w.optInt("weekCount")}/7 this week")
        if (exercises > 0) {
            v.setTextViewText(R.id.headline, plural(exercises, "exercise"))
            v.setTextViewText(R.id.subline, "${plural(today.optInt("sets"), "set")} · ${names.joinToString(", ")}")
        } else {
            v.setTextViewText(R.id.headline, "No workout yet")
            v.setTextViewText(R.id.subline, "Tap + to log one")
        }

        val week = w.optJSONArray("week")
        for (i in DAY_IDS.indices) {
            val d = week?.optJSONObject(i) ?: continue
            val trained = d.optBoolean("trained")
            val isToday = d.optBoolean("today")
            v.setTextViewText(DAY_IDS[i], d.optString("label"))
            v.setInt(DAY_IDS[i], "setBackgroundResource", when {
                trained && isToday -> R.drawable.day_on_today
                trained -> R.drawable.day_on
                isToday -> R.drawable.day_today
                else -> R.drawable.day_off
            })
            v.setTextColor(DAY_IDS[i], if (trained) WHITE else if (isToday) INK else DIM)
        }

        v.setOnClickPendingIntent(R.id.root, openApp(c, "/app?open=workout"))
        v.setOnClickPendingIntent(R.id.add, openApp(c, "/app?action=exercise"))
        return v
    }

    // ── Period ──
    private fun period(c: Context, data: JSONObject?): RemoteViews {
        val v = RemoteViews(c.packageName, R.layout.widget_period)
        val p = data?.optJSONObject("period")
        if (p == null) {
            v.setTextViewText(R.id.headline, "—")
            v.setTextViewText(R.id.phase, c.getString(R.string.not_connected))
            v.setTextViewText(R.id.subline, "See your cycle day here")
            v.setTextViewText(R.id.cycle_len, "")
            v.setViewVisibility(R.id.dot, View.GONE)
            v.setTextViewText(R.id.checkin, "Connect")
            v.setOnClickPendingIntent(R.id.root, connect(c))
            v.setOnClickPendingIntent(R.id.checkin, connect(c))
            return v
        }
        v.setOnClickPendingIntent(R.id.root, openApp(c, "/app?open=period"))

        if (!p.optBoolean("tracking")) {
            v.setTextViewText(R.id.headline, "—")
            v.setTextViewText(R.id.phase, "Not tracking yet")
            v.setTextViewText(R.id.subline, "Log your period to see your cycle here")
            v.setTextViewText(R.id.cycle_len, "")
            v.setViewVisibility(R.id.dot, View.GONE)
            v.setTextViewText(R.id.checkin, "Open")
            v.setOnClickPendingIntent(R.id.checkin, openApp(c, "/app?open=period"))
            return v
        }

        val kind = p.optString("kind")
        v.setTextViewText(R.id.headline, "Day ${p.optInt("cycleDay")}")
        v.setTextViewText(R.id.cycle_len, "of ${p.optInt("cycleLength")}")
        v.setViewVisibility(R.id.dot, View.VISIBLE)
        v.setInt(R.id.dot, "setColorFilter", runCatching { Color.parseColor(p.optString("color")) }.getOrDefault(INK))
        v.setTextViewText(R.id.phase, if (kind == "fertile") "${p.optString("phase")} · ${p.optString("fertility")}" else p.optString("phase"))

        val until = p.optInt("daysUntilNext")
        var line = when {
            p.optBoolean("onPeriod") -> "On your period"
            p.optBoolean("late") -> "Period ${plural(p.optInt("lateDays"), "day")} late"
            until == 0 -> "Period expected today"
            until == 1 -> "Period expected tomorrow"
            else -> "Next period in $until days"
        }
        if (p.optBoolean("pms")) line += " · PMS window"
        v.setTextViewText(R.id.subline, line)

        v.setTextViewText(R.id.checkin, if (p.optBoolean("checkedIn")) "Checked in ✓" else "Check in")
        v.setOnClickPendingIntent(R.id.checkin, openApp(c, "/app?action=checkin"))
        return v
    }

    // ── To-do ──
    private fun todo(c: Context, data: JSONObject?): RemoteViews {
        val v = RemoteViews(c.packageName, R.layout.widget_todo)
        val t = data?.optJSONObject("todo")
        ROW_IDS.forEach { v.setViewVisibility(it, View.GONE) }
        v.setViewVisibility(R.id.more, View.GONE)

        if (t == null) {
            v.setTextViewText(R.id.count, "")
            v.setViewVisibility(R.id.empty, View.VISIBLE)
            v.setTextViewText(R.id.empty, "${c.getString(R.string.not_connected)} to see your tasks")
            v.setOnClickPendingIntent(R.id.root, connect(c))
            v.setOnClickPendingIntent(R.id.add, connect(c))
            return v
        }

        val open = t.optInt("open")
        val tasks = t.optJSONArray("tasks")
        val shown = minOf(ROW_IDS.size, tasks?.length() ?: 0)
        v.setTextViewText(R.id.count, if (open > 0) "$open left" else "")

        if (shown == 0) {
            v.setViewVisibility(R.id.empty, View.VISIBLE)
            v.setTextViewText(R.id.empty, if (t.optInt("done") > 0) "All done. Nice." else "No tasks yet. Tap + to add one.")
        } else {
            v.setViewVisibility(R.id.empty, View.GONE)
        }

        for (i in 0 until shown) {
            val task = tasks!!.optJSONObject(i) ?: continue
            val id = task.optString("id")
            v.setViewVisibility(ROW_IDS[i], View.VISIBLE)
            v.setTextViewText(TEXT_IDS[i], task.optString("text"))
            v.setOnClickPendingIntent(CHECK_IDS[i], TodoWidget.toggleIntent(c, id))
            v.setOnClickPendingIntent(TEXT_IDS[i], openApp(c, "/app?open=todo"))
        }
        if (open > shown) {
            v.setViewVisibility(R.id.more, View.VISIBLE)
            v.setTextViewText(R.id.more, "+${open - shown} more")
        }

        v.setOnClickPendingIntent(R.id.root, openApp(c, "/app?open=todo"))
        v.setOnClickPendingIntent(R.id.add, openApp(c, "/app?action=task"))
        return v
    }
}
