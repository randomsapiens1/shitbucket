package com.shitbucket.twa.widget

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle
import android.text.InputType
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.Toast
import com.shitbucket.twa.R

// Saves the widget token. Opened by shitbucket://connect?token=… from the web app's
// Settings → Android widgets, or by tapping a widget that isn't connected yet
// (then it offers to open Settings or take a pasted code).
class ConnectActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val token = intent?.data?.getQueryParameter("token")
        if (token != null) {
            save(token)
            return
        }
        showDialog()
    }

    private fun save(raw: String) {
        val token = raw.trim()
        if (!token.startsWith("sbd_") || token.length < 20) {
            Toast.makeText(this, R.string.connect_bad, Toast.LENGTH_SHORT).show()
            finish()
            return
        }
        WidgetStore.setToken(this, token)
        WidgetSync.schedule(this)
        WidgetSync.refreshNow(this)
        WidgetRender.updateAll(this)
        Toast.makeText(this, R.string.connect_done, Toast.LENGTH_SHORT).show()
        finish()
    }

    private fun showDialog() {
        val input = EditText(this).apply {
            hint = getString(R.string.connect_hint)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            isSingleLine = true
        }
        val pad = (20 * resources.displayMetrics.density).toInt()
        val box = FrameLayout(this).apply { setPadding(pad, pad / 2, pad, 0); addView(input) }

        AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert)
            .setTitle(R.string.connect_title)
            .setMessage(R.string.connect_message)
            .setView(box)
            .setPositiveButton(R.string.connect_paste) { _, _ -> save(input.text.toString()) }
            .setNeutralButton(R.string.connect_open_settings) { _, _ ->
                WidgetRender.openApp(this, "/app?view=settings").send()
                finish()
            }
            .setOnCancelListener { finish() }
            .show()
    }
}
