package com.shitbucket.twa.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import org.json.JSONArray

// One provider per widget, so each shows up separately in the widget picker

abstract class BaseWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, mgr: AppWidgetManager, ids: IntArray) {
        // Draw from cache straight away, then fetch if it's stale
        mgr.updateAppWidget(ids, WidgetRender.build(c, this::class.java))
        WidgetSync.schedule(c)
        WidgetSync.refreshSoon(c)
    }

    override fun onEnabled(c: Context) {
        WidgetSync.schedule(c)
        WidgetSync.refreshNow(c)
    }
}

class WorkoutWidget : BaseWidget()

class PeriodWidget : BaseWidget()

class TodoWidget : BaseWidget() {
    companion object {
        private const val ACTION_TOGGLE = "com.shitbucket.twa.TOGGLE_TASK"
        private const val EXTRA_ID = "task_id"

        fun toggleIntent(c: Context, taskId: String): PendingIntent {
            val intent = Intent(c, TodoWidget::class.java).setAction(ACTION_TOGGLE).putExtra(EXTRA_ID, taskId)
            return PendingIntent.getBroadcast(c, taskId.hashCode(), intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        }
    }

    override fun onReceive(c: Context, intent: Intent) {
        if (intent.action != ACTION_TOGGLE) return super.onReceive(c, intent)
        val id = intent.getStringExtra(EXTRA_ID) ?: return

        // Tick it off on screen right away; the server write follows in the background
        WidgetStore.data(c)?.let { data ->
            val todo = data.optJSONObject("todo") ?: return@let
            val old = todo.optJSONArray("tasks") ?: JSONArray()
            val kept = JSONArray()
            for (i in 0 until old.length()) old.optJSONObject(i)?.takeIf { it.optString("id") != id }?.let { kept.put(it) }
            if (kept.length() != old.length()) {
                todo.put("tasks", kept)
                todo.put("open", maxOf(0, todo.optInt("open") - 1))
                todo.put("done", todo.optInt("done") + 1)
                WidgetStore.saveData(c, data, fetched = false)
                WidgetRender.updateAll(c)
            }
        }
        WidgetSync.setTask(c, id, true)
    }
}
