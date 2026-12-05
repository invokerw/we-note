package com.wenote.desktop

import android.content.res.Configuration
import android.graphics.Color
import android.os.Bundle
import android.view.View
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  private var darkBars = false
  private var barBackground = Color.WHITE

  fun setSystemBars(dark: Boolean, background: Int) {
    darkBars = dark
    barBackground = background
    findViewById<View>(android.R.id.content).setBackgroundColor(background)
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = !dark
      isAppearanceLightNavigationBars = !dark
    }
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    setSystemBars(darkBars, barBackground)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    val lightBars = SystemBarStyle.light(Color.TRANSPARENT, Color.DKGRAY)
    enableEdgeToEdge(statusBarStyle = lightBars, navigationBarStyle = lightBars)
    super.onCreate(savedInstanceState)
    val content = findViewById<View>(android.R.id.content)
    setSystemBars(darkBars, barBackground)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val padding = insets.getInsets(WindowInsetsCompat.Type.systemBars() or
        WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
      view.setPadding(padding.left, padding.top, padding.right, padding.bottom)
      WindowInsetsCompat.CONSUMED
    }
    ViewCompat.requestApplyInsets(content)
  }
}
