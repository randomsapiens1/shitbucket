package com.shitbucket.twa.widget

import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.time.LocalDate

class UnauthorizedException : IOException("Token is invalid or revoked")

// Calls /api/widget on the live site with the paired device token
object WidgetApi {
    const val BASE = "https://www.shitbucket.fyi"

    fun fetch(token: String): JSONObject {
        val today = LocalDate.now().toString() // the phone's own calendar day
        return JSONObject(request("GET", "$BASE/api/widget?today=$today", token, null))
    }

    fun setTask(token: String, id: String, done: Boolean) {
        val body = JSONObject().put("id", id).put("done", done).toString()
        request("POST", "$BASE/api/widget/tasks", token, body)
    }

    private fun request(method: String, url: String, token: String, body: String?): String {
        val conn = URL(url).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = method
            conn.connectTimeout = 15_000
            conn.readTimeout = 15_000
            conn.setRequestProperty("Authorization", "Bearer $token")
            conn.setRequestProperty("Accept", "application/json")
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toByteArray()) }
            }
            val code = conn.responseCode
            if (code == 401) throw UnauthorizedException()
            if (code !in 200..299) throw IOException("HTTP $code")
            return conn.inputStream.bufferedReader().use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }
}
