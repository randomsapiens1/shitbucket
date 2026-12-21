package com.shitbucket.twa.widget

import android.content.Context
import org.json.JSONObject

// Token from Settings → Android widgets, and the last data the server sent
object WidgetStore {
    private const val PREFS = "shitbucket_widgets"
    private const val KEY_TOKEN = "token"
    private const val KEY_DATA = "data"
    private const val KEY_FETCHED_AT = "fetched_at"

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun token(c: Context): String? = prefs(c).getString(KEY_TOKEN, null)

    fun setToken(c: Context, token: String?) {
        prefs(c).edit().apply {
            if (token == null) remove(KEY_TOKEN).remove(KEY_DATA) else putString(KEY_TOKEN, token)
        }.apply()
    }

    fun data(c: Context): JSONObject? =
        prefs(c).getString(KEY_DATA, null)?.let { runCatching { JSONObject(it) }.getOrNull() }

    fun saveData(c: Context, data: JSONObject, fetched: Boolean = true) {
        prefs(c).edit().apply {
            putString(KEY_DATA, data.toString())
            if (fetched) putLong(KEY_FETCHED_AT, System.currentTimeMillis())
        }.apply()
    }

    fun ageMillis(c: Context): Long = System.currentTimeMillis() - prefs(c).getLong(KEY_FETCHED_AT, 0)
}
