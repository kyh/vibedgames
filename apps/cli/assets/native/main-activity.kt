package games.vibed.shell

import android.Manifest
import android.app.Activity
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.webkit.*
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : Activity() {
    private lateinit var game: WebView
    private var pending: PermissionRequest? = null
    private val host = WebViewAssetLoader.DEFAULT_DOMAIN

    private fun local(uri: Uri) = uri.scheme == "https" && uri.authority == host

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        WebView.setWebContentsDebuggingEnabled(applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        game = WebView(this).apply {
            setBackgroundColor(getColor(R.color.background))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.mediaPlaybackRequiresUserGesture = false
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) =
                    !local(request.url)

                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    val uri = request.url
                    if (!local(uri)) return null
                    val path = uri.path.orEmpty()
                    if (path.startsWith("/game/") && ".." !in path.split('/') && '\\' !in path) {
                        val response = loader.shouldInterceptRequest(uri)
                        if (response?.data != null) {
                            when (path.substringAfterLast('.')) {
                                "wasm" -> response.mimeType = "application/wasm"
                                "js", "mjs" -> response.mimeType = "text/javascript"
                                "json" -> response.mimeType = "application/json"
                            }
                            return response
                        }
                    }
                    return WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", emptyMap(), null)
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest) {
                    if (!local(request.origin) || pending != null) return request.deny()
                    val permissions = request.resources.map {
                        when (it) {
                            PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
                            PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO
                            else -> return request.deny()
                        }
                    }
                    if (permissions.isEmpty()) return request.deny()
                    if (permissions.all { checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }) {
                        request.grant(request.resources)
                    } else {
                        pending = request
                        requestPermissions(permissions.toTypedArray(), 1)
                    }
                }

                override fun onPermissionRequestCanceled(request: PermissionRequest) {
                    if (pending === request) pending = null
                }
            }
        }
        setContentView(game)
        game.loadUrl("https://$host/game/index.html")
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, permissions, results)
        if (code != 1) return
        val request = pending ?: return
        pending = null
        if (results.size == request.resources.size && results.all { it == PackageManager.PERMISSION_GRANTED }) {
            request.grant(request.resources)
        } else request.deny()
    }

    override fun onWindowFocusChanged(focused: Boolean) {
        super.onWindowFocusChanged(focused)
        if (focused) WindowCompat.getInsetsController(window, window.decorView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }

    override fun onPause() {
        game.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        game.onResume()
    }

    override fun onDestroy() {
        pending?.deny()
        pending = null
        game.destroy()
        super.onDestroy()
    }
}
