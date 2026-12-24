package com.wenote.mobile

import android.app.Activity
import android.app.job.*
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.view.accessibility.AccessibilityManager
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import android.webkit.MimeTypeMap
import androidx.activity.result.ActivityResult
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.security.KeyStore
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONArray
import org.json.JSONObject

object NativeSync {
    init {
        System.loadLibrary("wenote_client")
    }

    @JvmStatic external fun generation(advance: Boolean): Long

    @JvmStatic external fun execute(action: String, payload: String): String
}

// Foreground and scheduler share one rotating refresh token. Serialize access across both.
private object Binding {
    private const val alias = "wenote-background-session"

    private fun file(ctx: Context) = AtomicFile(File(ctx.noBackupFilesDir, "sync-session"))

    fun key(alias: String = Binding.alias): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias, null) as? SecretKey)?.let {
            return it
        }
        val generator = KeyGenerator.getInstance("AES", "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(
                    alias,
                    KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
                )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build()
        )
        return generator.generateKey()
    }

    @Synchronized
    fun read(ctx: Context): JSONObject? {
        val raw =
            try {
                file(ctx).readFully()
            } catch (_: java.io.FileNotFoundException) {
                return null
            }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, raw.copyOfRange(0, 12)))
        return try {
            JSONObject(String(cipher.doFinal(raw, 12, raw.size - 12), Charsets.UTF_8))
        } catch (_: javax.crypto.AEADBadTagException) {
            // Android can retain files across uninstall while replacing the app's keystore key.
            file(ctx).delete()
            null
        }
    }

    @Synchronized
    fun save(ctx: Context, binding: JSONObject) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val encrypted = cipher.iv + cipher.doFinal(binding.toString().toByteArray(Charsets.UTF_8))
        val target = file(ctx)
        val stream = target.startWrite()
        try {
            stream.write(encrypted)
            target.finishWrite(stream)
        } catch (e: Exception) {
            target.failWrite(stream)
            throw e
        }
    }

    @Synchronized
    fun update(ctx: Context, change: (JSONObject) -> Unit) {
        val current = read(ctx) ?: error("请先登录")
        change(current)
        save(ctx, current)
    }

    @Synchronized
    fun clear(ctx: Context) {
        file(ctx).delete()
        ctx.noBackupFilesDir.listFiles()?.filter { it.name.matches(Regex("reading-[0-9a-f]{64}(\\..+)?")) }?.forEach { check(it.delete()) }
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        for (name in listOf(alias, "wenote-reading-verifier")) if (store.containsAlias(name)) store.deleteEntry(name)
    }

    @Synchronized
    fun take(ctx: Context): JSONObject? {
        val old = read(ctx)
        file(ctx).delete()
        return old
    }

    @Synchronized
    fun access(ctx: Context): JSONObject {
        val binding = read(ctx) ?: error("请先登录")
        if (binding.getLong("expires") < System.currentTimeMillis() + 60000) {
            val next = JSONObject(NativeSync.execute("refresh", binding.toString()))
            binding
                .put("token", next.getString("access_token"))
                .put("refresh", next.getString("refresh_token"))
                .put("expires", next.getLong("expires_ms"))
            save(ctx, binding)
        }
        return binding
    }

    @Synchronized
    fun recordBackground(ctx: Context, generation: String, result: JSONObject) {
        val current = read(ctx) ?: return
        if (!current.optBoolean("background", true) || current.getString("generation") != generation) return
        val books = result.getJSONArray("vaults")
        val reports = result.getJSONObject("reports")
        val errors = result.getJSONObject("errors")
        val previous = current.optJSONArray("ready") ?: JSONArray().put(current.optString("vault"))
        val cached = (0 until previous.length()).map { previous.getString(it) }.toSet()
        val paused = result.optJSONArray("paused") ?: JSONArray()
        val removed = (0 until paused.length()).map { paused.getString(it) }.toSet()
        val ready = JSONArray()
        val devices = current.optJSONObject("devices") ?: JSONObject()
        val messages = mutableListOf<String>()
        var uploaded = 0
        var downloaded = 0
        for (index in 0 until books.length()) {
            val book = books.getJSONObject(index)
            val id = book.getString("id")
            val report = reports.optJSONObject(id)
            if (id !in removed && (id in cached || report != null)) ready.put(id)
            if (report != null) {
                devices.put(id, report.getString("device_id"))
                uploaded += report.getInt("uploaded")
                downloaded += report.getInt("downloaded")
                val conflicts = report.getJSONArray("conflicts")
                for (i in 0 until conflicts.length()) messages.add("${book.getString("name")} · 冲突副本 ${conflicts.getString(i)}")
            }
            if (errors.has(id)) messages.add("${book.getString("name")} · ${errors.getString(id)}")
        }
        messages.add(0, "${java.util.Date()} · ${reports.length()}/${books.length()} 个笔记库 · 上传 $uploaded · 下载 $downloaded")
        save(ctx, current.put("vaults", books).put("ready", ready).put("devices", devices).put("diagnostic", messages.joinToString("\n")))
    }

    @Synchronized
    fun report(ctx: Context, generation: String, message: String) {
        val current = read(ctx) ?: return
        if (current.optBoolean("background", true) && current.getString("generation") == generation)
            save(ctx, current.put("diagnostic", message))
    }
}

private const val jobId = 103

@TauriPlugin
class MobilePlugin(private val host: Activity) : Plugin(host) {
    private lateinit var noteWebView: android.webkit.WebView

    override fun load(webView: android.webkit.WebView) {
        noteWebView = webView
        // A swipe can focus an HTML input before the first tap gives WebView native focus.
        webView.post {
            if (host.currentFocus == null) webView.requestFocus()
        }
    }

    @Command
    fun feedbackTimeout(invoke: Invoke) {
        val duration = invoke.getArgs().getInt("duration")
        val manager = host.getSystemService(Context.ACCESSIBILITY_SERVICE) as AccessibilityManager
        val flags = AccessibilityManager.FLAG_CONTENT_TEXT or
            (if (invoke.getArgs().getBoolean("actionable")) AccessibilityManager.FLAG_CONTENT_CONTROLS else 0)
        val millis = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
            manager.getRecommendedTimeoutMillis(duration, flags) else duration
        invoke.resolve(JSObject().put("milliseconds", millis))
    }

    @Command
    fun readingVerifier(invoke: Invoke) = call(invoke) {
        val args = invoke.getArgs()
        val id = args.getString("key")
        require(Regex("[0-9a-f]{64}").matches(id))
        val target = AtomicFile(File(host.noBackupFilesDir, "reading-$id"))
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        val key = Binding.key("wenote-reading-verifier")
        val result = JSONObject()
        if (args.has("value")) {
            cipher.init(Cipher.ENCRYPT_MODE, key)
            val bytes = cipher.iv + cipher.doFinal(args.getString("value").toByteArray(Charsets.UTF_8))
            val stream = target.startWrite()
            try { stream.write(bytes); target.finishWrite(stream) }
            catch (e: Exception) { target.failWrite(stream); throw e }
        } else {
            val bytes = target.readFully()
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
            result.put("value", String(cipher.doFinal(bytes, 12, bytes.size - 12), Charsets.UTF_8))
        }
        result
    }

    @Command
    fun lightHaptic(invoke: Invoke) {
        host.runOnUiThread {
            noteWebView.performHapticFeedback(android.view.HapticFeedbackConstants.CLOCK_TICK)
            invoke.resolve()
        }
    }

    @Command
    fun setSystemBars(invoke: Invoke) {
        val args = invoke.getArgs()
        val background = android.graphics.Color.BLACK or args.getInt("background")
        val dark = args.getBoolean("dark")
        host.runOnUiThread {
            (host as com.wenote.desktop.MainActivity).setSystemBars(dark, background)
            invoke.resolve()
        }
    }

    @Command
    fun printNote(invoke: Invoke) {
        val name = invoke.getArgs().getString("name")
        host.runOnUiThread {
            try {
                val manager = host.getSystemService(Context.PRINT_SERVICE) as android.print.PrintManager
                manager.print(name, noteWebView.createPrintDocumentAdapter(name), null)
                invoke.resolve()
            } catch (e: Exception) {
                invoke.reject(e.message)
            }
        }
    }

    private val scheduler
        get() = host.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler

    private val executor = Executors.newSingleThreadExecutor()

    private fun call(invoke: Invoke, work: () -> JSONObject?) {
        executor.execute {
            try {
                val result = work()
                if (result == null) invoke.resolve()
                else invoke.resolve(JSObject.fromJSONObject(result))
            } catch (e: Exception) {
                invoke.reject(e.message ?: "同步设置失败")
            }
        }
    }

    @Command
    fun appIcon(invoke: Invoke) = call(invoke) {
        val manager = host.packageManager
        val names = listOf("rainbow", "red", "orange", "yellow", "green", "cyan", "blue", "purple")
        fun component(name: String) = ComponentName(host, "${host.packageName}.launcher.$name")
        fun enabled(name: String) = when (manager.getComponentEnabledSetting(component(name))) {
            PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> name == "rainbow"
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
            else -> false
        }
        val requested = invoke.getArgs().optString("id", "")
        val active = names.filter(::enabled)
        if (requested.isNotEmpty() && active != listOf(requested)) {
            require(requested in names)
            val changes = listOf(requested) + (active - requested)
            fun state(name: String) = if (name == requested) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
            val flags = PackageManager.DONT_KILL_APP
            if (Build.VERSION.SDK_INT >= 33) {
                manager.setComponentEnabledSettings(changes.map {
                    PackageManager.ComponentEnabledSetting(component(it), state(it), flags)
                })
            } else {
                // Before Android 13 enable the new launcher first so the app stays reachable.
                val original = changes.associateWith { manager.getComponentEnabledSetting(component(it)) }
                try {
                    changes.forEach { manager.setComponentEnabledSetting(component(it), state(it), flags) }
                } catch (failure: Exception) {
                    changes.asReversed().forEach {
                        manager.setComponentEnabledSetting(component(it), original.getValue(it), flags)
                    }
                    throw failure
                }
            }
        }
        JSONObject().put("id", names.first(::enabled))
    }

    private fun schedule() {
        val job =
            JobInfo.Builder(jobId, ComponentName(host, SyncJob::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(15 * 60 * 1000L)
                .setPersisted(true)
                .build()
        check(scheduler.schedule(job) == JobScheduler.RESULT_SUCCESS) { "Android 未能安排后台同步" }
    }

    override fun onDestroy(activity: androidx.appcompat.app.AppCompatActivity) {
        executor.shutdown()
    }

    @Command
    fun restore(invoke: Invoke) =
        call(invoke) {
            Binding.read(host)?.also {
                // Bindings written by older APKs were created only when background sync was enabled.
                if (it.optBoolean("background", true) && scheduler.getPendingJob(jobId) == null) schedule()
            }
        }

    @Command fun access(invoke: Invoke) = call(invoke) { Binding.access(host) }

    @Command
    fun startSession(invoke: Invoke) =
        call(invoke) {
            val session = JSONObject(invoke.getRawArgs())
                .put("generation", java.util.UUID.randomUUID().toString())
                .put("background", false)
            NativeSync.generation(true)
            scheduler.cancel(jobId)
            Binding.save(host, session)
            null
        }

    @Command
    fun updateVaults(invoke: Invoke) =
        call(invoke) {
            val args = invoke.getArgs()
            Binding.update(host) { session ->
                require(session.getString("origin") == args.getString("origin"))
                if (args.has("vaults")) session.put("vaults", args.getJSONArray("vaults"))
                if (args.has("ready")) session.put("ready", args.getJSONArray("ready"))
                if (args.has("devices")) session.put("devices", args.getJSONObject("devices"))
                if (args.optBoolean("clearSelection")) {
                    session.remove("vault")
                    session.remove("name")
                } else if (args.has("vault")) {
                    for (key in listOf("vault", "name", "directory")) session.put(key, args.getString(key))
                }
            }
            null
        }

    @Command
    fun signOut(invoke: Invoke) =
        call(invoke) {
            NativeSync.generation(true)
            scheduler.cancel(jobId)
            Binding.take(host)
        }

    @Command
    fun disable(invoke: Invoke) =
        call(invoke) {
            Binding.update(host) { it.put("background", false) }
            NativeSync.generation(true)
            scheduler.cancel(jobId)
            null
        }

    @Command
    fun enable(invoke: Invoke) =
        call(invoke) {
            val args = invoke.getArgs()
            Binding.update(host) {
                require(it.getString("origin") == args.getString("origin"))
                it.put("directory", args.getString("directory")).put("background", true)
            }
            try {
                schedule()
            } catch (e: Exception) {
                Binding.update(host) { it.put("background", false) }
                throw e
            }
            null
        }

    @Command
    fun clearPersonalData(invoke: Invoke) = call(invoke) {
        NativeSync.generation(true)
        scheduler.cancel(jobId)
        Binding.clear(host)
        null
    }

    @Command
    fun saveArchive(invoke: Invoke) {
        val name = invoke.getArgs().getString("name")
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/x-tar").putExtra(Intent.EXTRA_TITLE, name)
        startActivityForResult(invoke, intent, "archiveSelected")
    }

    @ActivityCallback
    private fun archiveSelected(invoke: Invoke, result: ActivityResult) {
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) { invoke.resolve(JSObject().put("saved", false)); return }
        call(invoke) {
            val name = invoke.getArgs().getString("name")
            require(Regex("WeNote-[A-Za-z0-9_-]+-[a-f0-9]{32}\\.tar").matches(name))
            val dir = File(host.cacheDir, "wenote-exports").canonicalFile
            val archive = File(dir, name).canonicalFile
            require(archive.parentFile == dir)
            requireNotNull(host.contentResolver.openOutputStream(uri, "wt")).use { output -> archive.inputStream().use { it.copyTo(output) } }
            JSONObject().put("saved", true)
        }
    }

    @Command
    fun exportDocument(invoke: Invoke) {
        val args = invoke.getArgs()
        val name = args.getString("name")
        val extension = name.substringAfterLast('.', "").lowercase()
        val mime =
            when (extension) {
                "xmind" -> "application/vnd.xmind.workbook"
                "json" -> "application/json"
                "md" -> "text/markdown"
                else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension)
                    ?: "application/octet-stream"
            }
        val intent =
            Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime)
                .putExtra(Intent.EXTRA_TITLE, name)
        startActivityForResult(invoke, intent, "documentSelected")
    }

    @ActivityCallback
    private fun documentSelected(invoke: Invoke, result: ActivityResult) {
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            invoke.resolve()
            return
        }
        call(invoke) {
            val bytes =
                android.util.Base64.decode(
                    invoke.getArgs().getString("data"),
                    android.util.Base64.DEFAULT,
                )
            require(bytes.size <= 16 * 1024 * 1024)
            requireNotNull(host.contentResolver.openOutputStream(uri, "wt")).use { it.write(bytes) }
            null
        }
    }

    @Command
    fun share(invoke: Invoke) {
        val args = invoke.getArgs()
        val send =
            Intent(Intent.ACTION_SEND)
                .setType("text/plain")
                .putExtra(Intent.EXTRA_SUBJECT, args.getString("title"))
                .putExtra(Intent.EXTRA_TEXT, args.getString("text"))
        try {
            host.startActivity(Intent.createChooser(send, null))
            invoke.resolve()
        } catch (e: Exception) {
            invoke.reject(e.message)
        }
    }
}

class SyncJob : JobService() {
    private val executor = Executors.newSingleThreadExecutor()
    @Volatile private var active: JobParameters? = null

    override fun onStartJob(params: JobParameters): Boolean {
        active = params
        val job = NativeSync.generation(true)
        executor.execute {
            var generation = ""
            var retry = false
            try {
                val session = Binding.read(this) ?: return@execute
                if (!session.optBoolean("background", true)) return@execute
                generation = session.getString("generation")
                val binding = Binding.access(this)
                if (active !== params || !binding.optBoolean("background", true) || binding.getString("generation") != generation)
                    return@execute
                val report =
                    JSONObject(NativeSync.execute("sync", binding.put("job", job).toString()))
                Binding.recordBackground(this, generation, report)
                retry = report.getJSONObject("errors").length() > 0
            } catch (e: Exception) {
                retry = true
                Binding.report(this, generation, "${java.util.Date()} · ${e.message}")
            } finally {
                if (active === params) jobFinished(params, retry)
            }
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean {
        NativeSync.generation(true)
        active = null
        return true
    }

    override fun onDestroy() {
        executor.shutdown()
        super.onDestroy()
    }
}
