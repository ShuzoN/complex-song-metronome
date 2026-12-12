package io.github.shuzon.complexmetronome;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.pm.ActivityInfo;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/**
 * アプリの画面はアプリ内に同梱した index.html（メトロノーム）を WebView で表示するだけ。
 *
 * <ul>
 *   <li>ページは https://appassets.androidplatform.net/assets/www/ から WebViewAssetLoader で配る。
 *       それ以外への読み込みはすべて遮断し、ページの外へは移動させない（外部との通信なし）。</li>
 *   <li>ページとのやり取りは WebMessageListener（window.AndroidApp）の JSON メッセージだけ。
 *       受け付けるのは上のオリジンのメインフレームからのメッセージに限る。</li>
 *   <li>保存・読み込みはストレージ アクセス フレームワークで、ユーザーが選んだファイルだけを扱う。</li>
 * </ul>
 */
public class MainActivity extends ComponentActivity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ORIGIN = "https://" + HOST;
    private static final String START_URL = ORIGIN + "/assets/www/index.html";
    private static final String BRIDGE = "AndroidApp";
    private static final long BACK_TIMEOUT_MS = 700;

    private WebView webView;
    @Nullable private JavaScriptReplyProxy page;   // ページへ送る口（ページが最初のメッセージを送ってきたときに受け取る）
    @Nullable private ValueCallback<Uri[]> fileCallback;
    @Nullable private PendingSave pendingSave;
    private boolean practice;
    private int backSeq;
    private final Handler main = new Handler(Looper.getMainLooper());

    private ActivityResultLauncher<String> createDocument;
    private ActivityResultLauncher<String[]> openDocument;

    private final OnBackPressedCallback backCallback = new OnBackPressedCallback(true) {
        @Override public void handleOnBackPressed() { askPageToHandleBack(); }
    };

    private static final class PendingSave {
        final int id; final String text;
        PendingSave(int id, String text) { this.id = id; this.text = text; }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this,
                SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
                SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT));

        createDocument = registerForActivityResult(
                // 拡張子を勝手に足されないよう、種類は指定しない（名前は *.metronome.yml のまま保存する）
                new ActivityResultContracts.CreateDocument("application/octet-stream"), this::onDocumentCreated);
        openDocument = registerForActivityResult(
                new ActivityResultContracts.OpenDocument(), this::onDocumentOpened);

        webView = new WebView(this);
        webView.setBackgroundColor(ContextCompat.getColor(this, R.color.sage));
        setContentView(webView);
        // ステータスバー・ナビゲーションバー・カメラの切り欠きにページが重ならないよう、そのぶん内側へ寄せる
        ViewCompat.setOnApplyWindowInsetsListener(webView, (v, insets) -> {
            Insets i = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                     // 曲一覧・下書き・設定（localStorage）
        s.setMediaPlaybackRequiresUserGesture(false);     // クリック音（Web Audio）
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true);                     // ネットワークには出ない（ページは下の AssetLoader が配る）
        s.setGeolocationEnabled(false);
        s.setSupportMultipleWindows(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);                               // レイアウトは固定の文字サイズで組んである

        WebViewAssetLoader assets = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        webView.setWebViewClient(new WebViewClientCompat() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse r = assets.shouldInterceptRequest(request.getUrl());
                if (r != null) return r;
                // 同梱していないものは配らない（外部への読み込みをしない）
                return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden",
                        Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }

            @Override
            public boolean shouldOverrideUrlLoading(@NonNull WebView view, @NonNull WebResourceRequest request) {
                return !isAppUrl(request.getUrl());       // アプリのページの外へは移動しない
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // 描画プロセスが落ちた（メモリ不足など）ときは画面を作り直す。曲・下書きは保存領域に残っている
                page = null;
                recreate();
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    openDocument.launch(new String[]{"*/*"});   // YAML には決まった MIME タイプが無いので絞らない
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    Toast.makeText(MainActivity.this, R.string.open_failed, Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });

        if (bridgeSupported()) {
            WebViewCompat.addWebMessageListener(webView, BRIDGE, Collections.singleton(ORIGIN),
                    (view, message, sourceOrigin, isMainFrame, replyProxy) -> {
                        if (!isMainFrame || !ORIGIN.equals(sourceOrigin.toString().replaceAll("/$", ""))) return;
                        page = replyProxy;
                        String data = message.getData();
                        if (data != null) onPageMessage(data);
                    });
        } else {
            // 古い WebView：再生・編集はできるが、ファイルの保存と練習モードの全画面はできない
            Toast.makeText(this, R.string.webview_outdated, Toast.LENGTH_LONG).show();
        }
        getOnBackPressedDispatcher().addCallback(this, backCallback);

        if (savedInstanceState == null || webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl(START_URL);
        }
    }

    private static boolean bridgeSupported() {
        return WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER);
    }

    private static boolean isAppUrl(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost());
    }

    // ---- ページからのメッセージ ----
    private void onPageMessage(String data) {
        JSONObject m;
        try { m = new JSONObject(data); } catch (JSONException e) { return; }
        switch (m.optString("type")) {
            case "saveFile":
                pendingSave = new PendingSave(m.optInt("id"), m.optString("text"));
                try {
                    createDocument.launch(m.optString("name", "sequence.metronome.yml"));
                } catch (ActivityNotFoundException e) {
                    replyResult(pendingSave.id, false, false, null);
                    pendingSave = null;
                }
                break;
            case "practice":
                setPractice(m.optBoolean("open"));
                break;
            case "keepScreenOn":
                // 再生中は画面を消さない（止まったら元に戻す）
                if (m.optBoolean("on")) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                break;
            case "backDone":
                if (m.optInt("id") == backSeq) {
                    main.removeCallbacksAndMessages(null);
                    if (!m.optBoolean("handled")) leaveApp();
                }
                break;
            default:
                break;   // ready など：返事用の口（page）を受け取るだけ
        }
    }

    private void send(JSONObject msg) {
        if (page != null && bridgeSupported()) page.postMessage(msg.toString());
    }

    private void replyResult(int id, boolean ok, boolean cancelled, @Nullable String name) {
        try {
            JSONObject r = new JSONObject().put("type", "result").put("id", id).put("ok", ok).put("cancelled", cancelled);
            if (name != null) r.put("name", name);
            send(r);
        } catch (JSONException ignored) { }
    }

    // ---- 保存・読み込み ----
    private void onDocumentCreated(@Nullable Uri uri) {
        PendingSave save = pendingSave;
        pendingSave = null;
        if (save == null) return;
        if (uri == null) { replyResult(save.id, false, true, null); return; }
        try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new java.io.IOException("no stream");
            out.write(save.text.getBytes(StandardCharsets.UTF_8));
            replyResult(save.id, true, false, displayName(uri));
        } catch (Exception e) {
            Toast.makeText(this, R.string.save_failed, Toast.LENGTH_SHORT).show();
            replyResult(save.id, false, false, null);
        }
    }

    private void onDocumentOpened(@Nullable Uri uri) {
        ValueCallback<Uri[]> cb = fileCallback;
        fileCallback = null;
        if (cb != null) cb.onReceiveValue(uri == null ? null : new Uri[]{uri});
    }

    @Nullable
    private String displayName(Uri uri) {
        try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (Exception ignored) { }
        return null;
    }

    // ---- 練習モード：全画面・横向き ----
    private void setPractice(boolean open) {
        practice = open;
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), webView);
        if (open) {
            bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsetsCompat.Type.systemBars());
            webView.setBackgroundColor(ContextCompat.getColor(this, R.color.ink));
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
        } else {
            bars.show(WindowInsetsCompat.Type.systemBars());
            webView.setBackgroundColor(ContextCompat.getColor(this, R.color.sage));
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        }
    }

    // ---- 戻る：ページ（ダイアログ・練習モード）が閉じるものを持っていればそれを閉じ、無ければアプリを閉じる ----
    private void askPageToHandleBack() {
        if (page == null) { leaveApp(); return; }
        final int id = ++backSeq;
        try {
            send(new JSONObject().put("type", "back").put("id", id));
        } catch (JSONException e) { leaveApp(); return; }
        main.postDelayed(() -> { if (id == backSeq) leaveApp(); }, BACK_TIMEOUT_MS);   // ページが答えないとき
    }

    private void leaveApp() {
        backSeq++;   // 遅れて届いた答えを無視する
        backCallback.setEnabled(false);
        getOnBackPressedDispatcher().onBackPressed();
        backCallback.setEnabled(true);
    }

    // ---- ライフサイクル ----
    @Override
    protected void onPause() {
        // 裏に回ったら再生を止め、下書きを退避する（裏での再生はしない）
        try { send(new JSONObject().put("type", "pause")); } catch (JSONException ignored) { }
        webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
        if (practice) setPractice(true);   // 戻ってきたときに全画面を掛け直す
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        webView.destroy();
        super.onDestroy();
    }
}
