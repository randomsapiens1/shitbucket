package com.shitbucket.twa

import android.os.Bundle
import com.google.androidbrowserhelper.trusted.LauncherActivity
import com.shitbucket.twa.widget.WidgetSync

// Opens the web app (Trusted Web Activity). Also nudges the widgets to refresh,
// since opening the app is when data is most likely to change.
class MainActivity : LauncherActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WidgetSync.refreshSoon(this)
    }
}
