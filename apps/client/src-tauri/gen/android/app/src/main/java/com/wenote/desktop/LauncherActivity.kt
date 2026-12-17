package com.wenote.desktop

import android.app.Activity
import android.content.Intent
import android.os.Bundle

// A launcher may remove the entire task rooted at an alias when its icon is disabled.
// Keep that short-lived task separate from the editor, including on a cold start.
class LauncherActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        startActivity(Intent(this, MainActivity::class.java).apply {
            action = Intent.ACTION_MAIN
            addCategory(Intent.CATEGORY_LAUNCHER)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        })
        finish()
    }
}
