package com.gdzk.score;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.util.Base64;
import org.json.JSONObject;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import java.util.UUID;
import android.os.Environment;
import android.content.ContentValues;
import android.provider.MediaStore;
import java.io.FileOutputStream;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.Settings;
import android.provider.DocumentsContract;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.FileInputStream;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.security.MessageDigest;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends Activity {
    private String pickCb = null;
    private static final int REQ_PICK = 9013;
    /* 导出 PDF 的目标文件夹（SAF 目录授权，长期有效） */
    private static final int REQ_DIR = 9014;
    private static final String SP_EXPORT = "gdzk_export";


    private WebView web;
    private long dlId = -1L;
    private java.util.ArrayList<String> dlQueue = new java.util.ArrayList<String>();
    private int dlIdx = 0;
    private String dlVer = "";
    private BroadcastReceiver dlRecv;
    /* 检测更新依次尝试：GitHub Release 固定别名（无 CDN 缓存，最准）→ jsDelivr 备用 */
    private static final String[] VER_URLS = new String[]{
            "https://xinyu828.asia/gdzk/version.json",
            "https://github.com/jx0529/gdzk-score/releases/latest/download/version.json",
            "https://cdn.jsdelivr.net/gh/jx0529/gdzk-score@main/version.json"
    };
    /* GitHub API 不经过 CDN 缓存，用来判定最新 tag */
    private static final String API_URL =
            "https://api.github.com/repos/jx0529/gdzk-score/releases/latest";
    private static final String APK_ALIAS =
            "https://github.com/jx0529/gdzk-score/releases/latest/download/gdzk-score-latest.apk";

    private long verNum(String v) {
        if (v == null) return -1;
        String[] a = v.trim().split("\\.");
        long n = 0;
        try {
            for (int i = 0; i < 3; i++) {
                long p = (i < a.length) ? Long.parseLong(a[i].replaceAll("[^0-9]", "")) : 0;
                n = n * 1000 + p;
            }
        } catch (Throwable e) {
            return -1;
        }
        return n;
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        /* 手机竖屏、平板横屏：按最小宽度判断一次，平板放成横屏更好用 */
        try {
            boolean tablet = getResources().getConfiguration().smallestScreenWidthDp >= 600;
            setRequestedOrientation(tablet
                    ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                    : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        } catch (Throwable t) {}

        web = new WebView(this);
        web.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.setBackgroundColor(Color.parseColor("#F4F6FA"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        try {
            s.setAllowUniversalAccessFromFileURLs(true);
            s.setAllowFileAccessFromFileURLs(true);
        } catch (Throwable t) {}
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }

        web.setWebViewClient(new WebViewClient() {
            private boolean openExternal(Uri u) {
                if (u == null) return false;
                String sch = u.getScheme() == null ? "" : u.getScheme().toLowerCase();
                if (sch.equals("http") || sch.equals("https")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, u));
                    } catch (Exception e) {
                        toast("没有可用的浏览器");
                    }
                    return true;
                }
                if (sch.equals("tel") || sch.equals("mailto") || sch.equals("sms")
                        || sch.equals("weixin") || sch.equals("alipays")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, u));
                    } catch (Exception e) {
                        toast("本机无法打开该链接");
                    }
                    return true;
                }
                return false;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                Uri u = Uri.parse(url);
                String sch = u.getScheme() == null ? "" : u.getScheme().toLowerCase();
                if (sch.equals("file")) return false;
                openExternal(u);
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                String sch = u.getScheme() == null ? "" : u.getScheme().toLowerCase();
                if (sch.equals("file")) return false;
                openExternal(u);
                return true;
            }

            /* 首屏加载失败（补丁目录被清、文件写坏等）不要停在 WebView 的错误码页面，直接回退内置页 */
            @Override
            public void onReceivedError(WebView v, int errorCode, String desc, String failingUrl) {
                if (failingUrl != null && failingUrl.equals(v.getUrl())) fallbackBuiltin();
            }

            @Override
            @android.annotation.TargetApi(23)
            public void onReceivedError(WebView v, WebResourceRequest req, android.webkit.WebResourceError err) {
                try {
                    if (req != null && req.isForMainFrame()) fallbackBuiltin();
                } catch (Throwable ignored) {}
            }

            @Override
            public void onReceivedHttpError(WebView v, WebResourceRequest req, android.webkit.WebResourceResponse res) {
                try {
                    if (req != null && req.isForMainFrame()) fallbackBuiltin();
                } catch (Throwable ignored) {}
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView v, String url, String message, JsResult result) {
                result.confirm();
                return true;
            }
        });

        web.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void printPage(final String title) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        doPrint(title);
                    }
                });
            }

            /* ---------- 导出 PDF：系统文件夹 / 保存 / 列表 / 删除 ---------- */
            @JavascriptInterface
            public String exportDirLabel() {
                String u = exportTreeUri();
                if (u == null || u.length() == 0) return "";
                try { return treeLabel(Uri.parse(u)); } catch (Throwable t) { return ""; }
            }

            @JavascriptInterface
            public void pickExportDir() {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            Intent it = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                            it.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                                    | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                                    | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                            startActivityForResult(it, REQ_DIR);
                        } catch (Throwable e) {
                            toast("本机不支持选择文件夹");
                        }
                    }
                });
            }

            @JavascriptInterface
            public String listExports() {
                String u = exportTreeUri();
                if (u == null || u.length() == 0) return "[]";
                try {
                    org.json.JSONArray arr = new org.json.JSONArray();
                    for (JSONObject o : scanExports(Uri.parse(u))) arr.put(o);
                    return arr.toString();
                } catch (Throwable t) { return "[]"; }
            }

            @JavascriptInterface
            public String deleteExport(String name) {
                try {
                    String u = exportTreeUri();
                    if (u == null || u.length() == 0) return "err:未设置文件夹";
                    Uri tree = Uri.parse(u);
                    for (JSONObject o : scanExports(tree)) {
                        if (name != null && name.equals(o.optString("n"))) {
                            DocumentsContract.deleteDocument(getContentResolver(),
                                    DocumentsContract.buildDocumentUriUsingTree(tree, o.optString("id")));
                            return "ok";
                        }
                    }
                    return "err:文件不存在";
                } catch (Throwable e) {
                    return "err:" + e.getClass().getSimpleName();
                }
            }

            @JavascriptInterface
            public String savePdf(String name, String b64) {
                try {
                    String u = exportTreeUri();
                    if (u == null || u.length() == 0) return "err:还没选保存文件夹";
                    if (b64 == null || b64.length() < 100) return "err:内容为空";
                    Uri tree = Uri.parse(u);
                    Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree,
                            DocumentsContract.getTreeDocumentId(tree));
                    String fn = (name == null || name.trim().length() == 0)
                            ? ("广东3+证书报考指引-" + System.currentTimeMillis() + ".pdf") : name.trim();
                    if (!fn.toLowerCase().endsWith(".pdf")) fn += ".pdf";
                    for (JSONObject o : scanExports(tree)) {
                        if (fn.equals(o.optString("n"))) {
                            try {
                                DocumentsContract.deleteDocument(getContentResolver(),
                                        DocumentsContract.buildDocumentUriUsingTree(tree, o.optString("id")));
                            } catch (Throwable ignored) {}
                        }
                    }
                    Uri f = DocumentsContract.createDocument(getContentResolver(), parent, "application/pdf", fn);
                    if (f == null) return "err:该文件夹不能写入，换一个试试";
                    OutputStream os = getContentResolver().openOutputStream(f);
                    os.write(Base64.decode(b64, Base64.DEFAULT));
                    os.flush();
                    os.close();
                    return "ok";
                } catch (Throwable e) {
                    return "err:" + e.getClass().getSimpleName();
                }
            }

            /* 打开本机已安装的地图 App（高德/百度/腾讯/系统地图依次尝试），失败才回落到网页 */
            @JavascriptInterface
            public String openMap(final String lat, final String lng, final String name, final String addr) {
                try {
                    String nm = name == null ? "" : name;
                    String ad = addr == null ? "" : addr;
                    boolean hasLL = lat != null && lng != null && lat.length() > 0 && lng.length() > 0
                            && !"0".equals(lat) && !"0".equals(lng);
                    java.util.List<android.content.Intent> cands = new java.util.ArrayList<>();
                    if (hasLL) {
                        cands.add(new android.content.Intent(android.content.Intent.ACTION_VIEW,
                                android.net.Uri.parse("androidamap://viewMap?sourceApplication=gdzk&poiname="
                                        + android.net.Uri.encode(nm) + "&lat=" + lat + "&lon=" + lng + "&dev=0")));
                        cands.add(new android.content.Intent(android.content.Intent.ACTION_VIEW,
                                android.net.Uri.parse("baidumap://map/marker?location=" + lat + "," + lng
                                        + "&title=" + android.net.Uri.encode(nm) + "&content=" + android.net.Uri.encode(ad)
                                        + "&coord_type=gcj02&src=android.gdzk")));
                        cands.add(new android.content.Intent(android.content.Intent.ACTION_VIEW,
                                android.net.Uri.parse("qqmap://map/marker?marker=coord:" + lat + "," + lng
                                        + ";title:" + android.net.Uri.encode(nm) + ";addr:" + android.net.Uri.encode(ad)
                                        + "&referer=gdzk")));
                    }
                    String q = (nm + (ad.length() > 0 ? (" " + ad) : "")).trim();
                    if (q.length() == 0) q = ad;
                    cands.add(new android.content.Intent(android.content.Intent.ACTION_VIEW,
                            android.net.Uri.parse("geo:0,0?q=" + android.net.Uri.encode(q))));
                    for (android.content.Intent it : cands) {
                        it.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                        try {
                            if (it.resolveActivity(getPackageManager()) != null) {
                                startActivity(it);
                                return "ok";
                            }
                        } catch (Throwable ignore) { }
                    }
                    return "none";
                } catch (Throwable e) { return "err"; }
            }

            @JavascriptInterface
            public String devLabel() {
                try {
                    String mk = android.os.Build.MANUFACTURER == null ? "" : android.os.Build.MANUFACTURER;
                    String md = android.os.Build.MODEL == null ? "" : android.os.Build.MODEL;
                    if (md.toLowerCase().startsWith(mk.toLowerCase())) mk = "";
                    String name = (mk + " " + md).trim();
                    if (name.length() == 0) name = "Android";
                    String rel = android.os.Build.VERSION.RELEASE == null ? "" : android.os.Build.VERSION.RELEASE;
                    if (rel.length() > 0 && rel.indexOf('.') > 0) {
                        String[] pa = rel.split("\\.");
                        if (pa.length >= 2) rel = pa[0] + "." + pa[1];
                    }
                    return (name + (rel.length() > 0 ? (" · Android " + rel) : "")).trim();
                } catch (Exception e) { return "Android"; }
            }

            @JavascriptInterface
            public String devId() {
                try {
                    android.content.SharedPreferences sp = getSharedPreferences("gdzk_id", MODE_PRIVATE);
                    String id = sp.getString("id", "");
                    if (id == null || id.length() < 8) {
                        id = "a" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
                        sp.edit().putString("id", id).apply();
                    }
                    return id;
                } catch (Exception e) { return ""; }
            }

            @JavascriptInterface
            public void pickImage(final String cbId) {
                pickCb = cbId;
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            Intent it = new Intent(Intent.ACTION_GET_CONTENT);
                            it.setType("image/*");
                            it.addCategory(Intent.CATEGORY_OPENABLE);
                            startActivityForResult(Intent.createChooser(it, "\u9009\u62e9\u5934\u50cf"), REQ_PICK);
                        } catch (Exception e) {
                            replyPick("");
                        }
                    }
                });
            }

            @JavascriptInterface
            public void saveImage(final String url, final String cbId) {
                new Thread(new Runnable() {
                    @Override public void run() {
                        String res = "err";
                        try {
                            Bitmap bm = null;
                            if (url.startsWith("data:image")) {
                                /* 前端已合成水印图，直接解码 base64 */
                                int comma = url.indexOf(',');
                                byte[] raw = Base64.decode(url.substring(comma + 1), Base64.DEFAULT);
                                bm = BitmapFactory.decodeByteArray(raw, 0, raw.length);
                            } else {
                                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                                c.setConnectTimeout(15000); c.setReadTimeout(20000);
                                c.setRequestProperty("User-Agent", "gdzk/1.0");
                                java.io.InputStream in = c.getInputStream();
                                bm = BitmapFactory.decodeStream(in);
                                if (in != null) in.close();
                            }
                            if (bm != null && saveToGallery(bm)) res = "ok";
                        } catch (Exception e) { }
                        replySave(cbId, res);
                    }
                }).start();
            }

            @JavascriptInterface
            public String httpGet(final String url) {
                return httpGetToken(url, "");
            }

            @JavascriptInterface
            public String httpGetToken(final String url, final String token) {
                HttpURLConnection c = null;
                try {
                    c = (HttpURLConnection) new URL(url).openConnection();
                    c.setConnectTimeout(9000);
                    c.setReadTimeout(9000);
                    c.setRequestProperty("User-Agent", "gdzk-app");
                    c.setRequestProperty("Accept", "application/json,*/*");
                    if (token != null && token.length() > 0) c.setRequestProperty("x-token", token);
                    int code = c.getResponseCode();
                    if (code < 200 || code >= 300) return "";
                    InputStream in = c.getInputStream();
                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                    in.close();
                    return new String(bo.toByteArray(), "UTF-8");
                } catch (Exception e) {
                    return "";
                } finally {
                    if (c != null) c.disconnect();
                }
            }

            @JavascriptInterface
            public void post(final String url, final String body, final String cbId) {
                final String cb = (cbId == null) ? "" : cbId;
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        int code = 0;
                        String text = "";
                        HttpURLConnection c = null;
                        try {
                            c = (HttpURLConnection) new URL(url).openConnection();
                            c.setRequestMethod("POST");
                            c.setConnectTimeout(12000);
                            c.setReadTimeout(12000);
                            c.setDoOutput(true);
                            c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                            c.setRequestProperty("Accept", "application/json,*/*");
                            c.setRequestProperty("User-Agent", "gdzk-app");
                            byte[] data = ((body == null || body.length() == 0) ? "{}" : body).getBytes("UTF-8");
                            c.setFixedLengthStreamingMode(data.length);
                            OutputStream os = c.getOutputStream();
                            os.write(data);
                            os.flush();
                            os.close();
                            code = c.getResponseCode();
                            InputStream in = (code >= 200 && code < 300) ? c.getInputStream() : c.getErrorStream();
                            if (in != null) {
                                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                                byte[] buf = new byte[4096];
                                int n;
                                while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                                in.close();
                                text = new String(bo.toByteArray(), "UTF-8");
                            }
                        } catch (Exception e) {
                            text = "{\"ok\":false,\"msg\":\"联不上服务器，检查网络\"}";
                        } finally {
                            if (c != null) c.disconnect();
                        }
                        String q;
                        try { q = org.json.JSONObject.quote(text); }
                        catch (Throwable t) { q = "\"\""; }
                        final String js = "window.__acctCb&&window.__acctCb['" + cb
                                + "']&&window.__acctCb['" + cb + "'](" + code + "," + q + ");";
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                try { web.evaluateJavascript(js, null); } catch (Exception e) {}
                            }
                        });
                    }
                }).start();
            }

            @JavascriptInterface
            public void forcePatch() {
                final int before = localPatchV();
                new Thread(new Runnable() {
                    public void run() {
                        checkPatch();
                        final int after = localPatchV();
                        runOnUiThread(new Runnable() {
                            public void run() {
                                if (after > before || after > pagePatchV) {
                                    pagePatchV = after;
                                    toast("界面已更新到 " + (after / 100) + "." + (after % 100));
                                    String nu = patchUrlOf(after);
                                    try {
                                        if (nu != null) web.loadUrl(nu);
                                        else web.reload();
                                    } catch (Throwable t) {}
                                } else {
                                    toast("界面已是最新（补丁 " + (after > 0 ? ((after / 100) + "." + (after % 100)) : "内置") + "）");
                                }
                            }
                        });
                    }
                }).start();
            }

            @JavascriptInterface
            public void toast(final String msg) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try { Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show(); } catch (Exception e) {}
                    }
                });
            }

            @JavascriptInterface
            public void copy(final String text) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                            cm.setPrimaryClip(android.content.ClipData.newPlainText("gdzk", text));
                            Toast.makeText(MainActivity.this, "已复制", Toast.LENGTH_SHORT).show();
                        } catch (Exception e) {}
                    }
                });
            }

            @JavascriptInterface
            public void openUrl(final String url) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(i);
                        } catch (Exception e) {
                            Toast.makeText(MainActivity.this, "打不开这个链接", Toast.LENGTH_SHORT).show();
                        }
                    }
                });
            }

            @JavascriptInterface
            public String versionName() {
                try {
                    return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
                } catch (Exception e) {
                    return "";
                }
            }

            @JavascriptInterface
            public String versionCode() {
                try {
                    return String.valueOf(
                            getPackageManager().getPackageInfo(getPackageName(), 0).versionCode);
                } catch (Exception e) {
                    return "0";
                }
            }

            /* 打开在线客服（独立页面） */
            @JavascriptInterface
            public void openChat() { openChatMsg(""); }

            /* 带一句开场白打开客服：封号申诉之类可以直接把情况发给管理员 */
            @JavascriptInterface
            public void openChatMsg(final String firstLine) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            Intent it = new Intent(MainActivity.this, ChatActivity.class);
                            if (firstLine != null && firstLine.length() > 0) it.putExtra("auto", firstLine);
                            startActivity(it);
                        } catch (Exception e) {
                            Toast.makeText(MainActivity.this, "打开客服失败", Toast.LENGTH_SHORT).show();
                        }
                    }
                });
            }

            @JavascriptInterface
            public void checkUpdate() {
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        String res = "";
                        int bestCode = -1;
                        int maxForceBelow = 0;
                        boolean anyForce = false;
                        for (int i = 0; i < VER_URLS.length; i++) {
                            HttpURLConnection c = null;
                            try {
                                String vurl = VER_URLS[i];
                                vurl = vurl + (vurl.indexOf('?') >= 0 ? "&" : "?") + "_t=" + System.currentTimeMillis();
                                c = (HttpURLConnection) new URL(vurl).openConnection();
                                c.setConnectTimeout(8000);
                                c.setReadTimeout(8000);
                                c.setRequestProperty("User-Agent", "gdzk-android");
                                c.setRequestProperty("Cache-Control", "no-cache");
                                c.setInstanceFollowRedirects(true);
                                if (c.getResponseCode() == 200) {
                                    InputStream in = c.getInputStream();
                                    ByteArrayOutputStream bo = new ByteArrayOutputStream();
                                    byte[] b = new byte[4096];
                                    int n;
                                    while ((n = in.read(b)) > 0) bo.write(b, 0, n);
                                    in.close();
                                    String got = bo.toString("UTF-8");
                                    if (got.indexOf("versionCode") >= 0) {
                                        int vc = 0;
                                        try {
                                            java.util.regex.Matcher mm = java.util.regex.Pattern
                                                    .compile("\"versionCode\"\\s*:\\s*(\\d+)").matcher(got);
                                            if (mm.find()) vc = Integer.parseInt(mm.group(1));
                                        } catch (Throwable ignored2) {}
                                        int fb = 0;
                                        try {
                                            java.util.regex.Matcher mf = java.util.regex.Pattern
                                                    .compile("\"forceBelow\"\\s*:\\s*(\\d+)").matcher(got);
                                            if (mf.find()) fb = Integer.parseInt(mf.group(1));
                                        } catch (Throwable ignored3) {}
                                        if (fb > maxForceBelow) maxForceBelow = fb;
                                        if (got.indexOf("\"force\"") >= 0 && got.matches("(?s).*\"force\"\\s*:\\s*true.*")) anyForce = true;
                                        if (vc > bestCode) { bestCode = vc; res = got; }
                                    }
                                }
                            } catch (Throwable ignored) {
                            } finally {
                                if (c != null) c.disconnect();
                            }
                        }
                        /* 多个源里旧缓存可能缺少 forceBelow：合并取最严，避免该强制却成了可选 */
                        if (res.length() > 0) {
                            if (maxForceBelow > 0) {
                                if (res.indexOf("\"forceBelow\"") >= 0) {
                                    res = res.replaceAll("\"forceBelow\"\\s*:\\s*\\d+", "\"forceBelow\":" + maxForceBelow);
                                } else {
                                    res = res.replaceFirst("\\{", "{\"forceBelow\":" + maxForceBelow + ",");
                                }
                            }
                            if (anyForce && res.indexOf("\"force\":true") < 0) {
                                if (res.indexOf("\"force\"") >= 0) {
                                    res = res.replaceAll("\"force\"\\s*:\\s*false", "\"force\":true");
                                } else {
                                    res = res.replaceFirst("\\{", "{\"force\":true,");
                                }
                            }
                        }

                        // GitHub API 的 tag 更可信：API 无 CDN 缓存
                        String tag = "", apkDirect = "";
                        HttpURLConnection ac = null;
                        try {
                            ac = (HttpURLConnection) new URL(API_URL).openConnection();
                            ac.setConnectTimeout(8000);
                            ac.setReadTimeout(8000);
                            ac.setRequestProperty("User-Agent", "gdzk-android");
                            ac.setRequestProperty("Accept", "application/vnd.github+json");
                            ac.setInstanceFollowRedirects(true);
                            if (ac.getResponseCode() == 200) {
                                InputStream in2 = ac.getInputStream();
                                ByteArrayOutputStream bo2 = new ByteArrayOutputStream();
                                byte[] b2 = new byte[4096];
                                int n2;
                                while ((n2 = in2.read(b2)) > 0) bo2.write(b2, 0, n2);
                                in2.close();
                                String api = bo2.toString("UTF-8");
                                java.util.regex.Matcher mm = java.util.regex.Pattern
                                        .compile("\"tag_name\"\\s*:\\s*\"v?([0-9][0-9.]*)\"").matcher(api);
                                if (mm.find()) {
                                    tag = mm.group(1);
                                    /* 历史遗留的 7.x 老版本号不再参与比较，只认 1.x 主线 */
                                    if (tag.startsWith("7.")) tag = "";
                                }
                                java.util.regex.Matcher ma = java.util.regex.Pattern
                                        .compile("\"browser_download_url\"\\s*:\\s*\"([^\"]*\\.apk[^\"]*)\"").matcher(api);
                                if (ma.find()) apkDirect = ma.group(1);
                            }
                        } catch (Throwable ignored3) {
                        } finally {
                            if (ac != null) ac.disconnect();
                        }
                        if (tag.length() > 0) {
                            String jsonVer = "";
                            try {
                                java.util.regex.Matcher mv = java.util.regex.Pattern
                                        .compile("\"versionName\"\\s*:\\s*\"([0-9.]+)\"").matcher(res);
                                if (mv.find()) jsonVer = mv.group(1);
                            } catch (Throwable ignored4) {}
                            long a = verNum(tag), b = verNum(jsonVer);
                            if (a > b) {
                                String dl = apkDirect.length() > 0 ? apkDirect : (APK_ALIAS + "?v=" + tag);
                                res = "{\"versionName\":\"" + tag + "\",\"versionCode\":0,"
                                        + "\"apk\":\"gdzk-score-latest.apk\",\"apkUrl\":\"" + dl + "\","
                                        + "\"size\":0,\"note\":\"GitHub 已发布 v" + tag + "\"}";
                            }
                        }
                        final String out = res.replace("\\", "\\\\")
                                .replace("'", "\\'")
                                .replace("\r", " ")
                                .replace("\n", " ");
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                if (web == null) return;
                                web.evaluateJavascript(
                                        "try{window.__updateInfo&&window.__updateInfo('" + out + "')}catch(e){}",
                                        null);
                            }
                        });
                    }
                }).start();
            }

            @JavascriptInterface
            public String patchVer() {
                return patchVerStr;
            }

            @JavascriptInterface
            public void downloadApk(final String url, final String verName) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        doDownload(url, verName);
                    }
                });
            }
        }, "Android");

        registerDlReceiver();

        String patchUrl = patchEntry();
        web.loadUrl(patchUrl != null ? patchUrl : "file:///android_asset/index.html");
        setContentView(web);
        if (patchUrl != null) patchReady = true;
        cleanupOldPatches();
        new Thread(new Runnable() { public void run() { checkPatch(); } }).start();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().setStatusBarColor(Color.parseColor("#1B3F8F"));
        }
    }

    /* APK 下载线路：CDN（国内可直连）→ 精确 tag → GitHub Release → 镜像，逐条失败自动换下一条 */
    private java.util.ArrayList<String> apkSources(String url, String verName) {
        java.util.ArrayList<String> a = new java.util.ArrayList<String>();
        String v = (verName == null) ? "" : verName.trim();
        if (url != null && url.length() > 10 && !a.contains(url)) a.add(url);
        if (v.length() > 0) {
            String t = "https://cdn.jsdelivr.net/gh/jx0529/gdzk-score@v" + v + "/gdzk-score-latest.apk";
            if (!a.contains(t)) a.add(t);
        }
        String m2 = "https://cdn.jsdelivr.net/gh/jx0529/gdzk-score@main/gdzk-score-latest.apk";
        if (!a.contains(m2)) a.add(m2);
        if (!a.contains(APK_ALIAS)) a.add(APK_ALIAS);
        String mirror = "https://ghfast.top/" + APK_ALIAS;
        if (!a.contains(mirror)) a.add(mirror);
        return a;
    }

    private void doDownload(String url, String verName) {
        dlVer = (verName == null) ? "" : verName;
        dlQueue = apkSources(url, dlVer);
        dlIdx = 0;
        enqueueDownload();
    }

    private void enqueueDownload() {
        try {
            if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                toast("请先允许本应用「安装未知应用」");
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())));
                return;
            }
            if (dlQueue == null || dlIdx >= dlQueue.size()) { toast("下载失败，请检查网络后重试"); return; }
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) { toast("系统下载服务不可用"); return; }
            String url = dlQueue.get(dlIdx);
            String fname = "gdzk-score-" + (dlVer.length() == 0 ? "new" : dlVer) + "-" + dlIdx + ".apk";
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            r.setTitle("3+证书 分数线定位 " + dlVer);
            r.setDescription("正在下载新版本…");
            r.setMimeType("application/vnd.android.package-archive");
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, fname);
            dlId = dm.enqueue(r);
            toast(dlIdx == 0 ? "开始下载，完成后会自动弹出安装" : "正在切换下载线路…");
            if (web != null) {
                web.evaluateJavascript("try{window.__dlStarted&&window.__dlStarted()}catch(e){}", null);
            }
        } catch (Throwable e) {
            toast("下载失败：" + e.getClass().getSimpleName());
        }
    }

    private void registerDlReceiver() {
        dlRecv = new BroadcastReceiver() {
            @Override
            public void onReceive(Context ctx, Intent intent) {
                try {
                    long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
                    if (id != dlId || dlId < 0) return;
                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm == null) return;
                    Uri u = dm.getUriForDownloadedFile(id);
                    if (u == null) {
                        dlIdx++;
                        if (dlIdx < dlQueue.size()) { toast("这条线路下载失败，正在换线路重试…"); enqueueDownload(); }
                        else toast("下载失败，请检查网络后再点「下载失败重试」");
                        return;
                    }
                    // 核对下载到的包版本，防止装成旧文件
                    try {
                        String path = null;
                        android.database.Cursor q = dm.query(new DownloadManager.Query().setFilterById(id));
                        if (q != null) {
                            if (q.moveToFirst()) {
                                String lu = q.getString(q.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI));
                                if (lu != null) {
                                    if (lu.startsWith("file://")) path = lu.substring(7);
                                    else path = lu;
                                }
                            }
                            q.close();
                        }
                        if (path != null) {
                            android.content.pm.PackageInfo pi = getPackageManager()
                                    .getPackageArchiveInfo(path, 0);
                            if (pi != null) {
                                int cur = 0;
                                try { cur = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; }
                                catch (Throwable ignored) {}
                                if (pi.versionCode <= cur) {
                                    toast("下到的还不是新版本（v" + pi.versionName + "），请重新检测更新");
                                    return;
                                }
                            }
                        }
                    } catch (Throwable ignored) {}
                    Intent it = new Intent(Intent.ACTION_VIEW);
                    it.setDataAndType(u, "application/vnd.android.package-archive");
                    it.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(it);
                } catch (Throwable e) {
                    toast("请到「文件管理」里手动安装下载好的 apk");
                }
            }
        };
        IntentFilter f = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(dlRecv, f, Context.RECEIVER_EXPORTED);
        } else {
            registerReceiver(dlRecv, f);
        }
    }

    /* ================= 导出目录（SAF）辅助 ================= */
    private String exportTreeUri() {
        try {
            return getSharedPreferences(SP_EXPORT, MODE_PRIVATE).getString("tree", "");
        } catch (Throwable t) { return ""; }
    }

    private void saveExportTreeUri(String v) {
        try {
            getSharedPreferences(SP_EXPORT, MODE_PRIVATE).edit().putString("tree", v == null ? "" : v).apply();
        } catch (Throwable ignored) {}
    }

    /** 把 content:// 的目录树转成人能看懂的位置，如「内部存储/Download/报考指引/」 */
    private String treeLabel(Uri tree) {
        try {
            String id = DocumentsContract.getTreeDocumentId(tree);   // primary:Download/报考指引
            int i = id.indexOf(':');
            String vol = i > 0 ? id.substring(0, i) : "";
            String path = i > 0 ? id.substring(i + 1) : id;
            String base = (vol.length() == 0 || "primary".equals(vol)) ? "内部存储" : vol;
            if (path == null) path = "";
            path = path.replaceAll("^/+", "");
            return path.length() == 0 ? (base + "/") : (base + "/" + path + "/");
        } catch (Throwable t) { return "未知位置"; }
    }

    private String humanSize(long sz) {
        if (sz <= 0) return "";
        if (sz >= 1048576L) return String.format(java.util.Locale.CHINA, "%.1f MB", sz / 1048576.0);
        return Math.max(1, sz / 1024) + " KB";
    }

    /** 实时扫描所选文件夹里的 PDF：系统里删掉后，这里也自然不再出现 */
    private java.util.List<JSONObject> scanExports(Uri tree) {
        java.util.List<JSONObject> out = new java.util.ArrayList<JSONObject>();
        android.database.Cursor c = null;
        try {
            Uri kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree,
                    DocumentsContract.getTreeDocumentId(tree));
            c = getContentResolver().query(kids, new String[]{
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                    DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_SIZE,
                    DocumentsContract.Document.COLUMN_LAST_MODIFIED,
                    DocumentsContract.Document.COLUMN_MIME_TYPE
            }, null, null, DocumentsContract.Document.COLUMN_LAST_MODIFIED + " DESC");
            while (c != null && c.moveToNext()) {
                String mime = c.getString(4);
                if (mime != null && mime.equals(DocumentsContract.Document.MIME_TYPE_DIR)) continue;
                String nm = c.getString(1);
                if (nm == null || !nm.toLowerCase().endsWith(".pdf")) continue;
                JSONObject o = new JSONObject();
                o.put("id", c.getString(0));
                o.put("n", nm);
                o.put("s", humanSize(c.getLong(2)));
                long t = c.getLong(3);
                o.put("t", t > 0 ? new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm",
                        java.util.Locale.CHINA).format(new java.util.Date(t)) : "");
                out.add(o);
            }
        } catch (Throwable t) {
        } finally {
            if (c != null) { try { c.close(); } catch (Throwable ignored) {} }
        }
        return out;
    }

    private void doPrint(String title) {
        try {
            String job = (title == null || title.trim().length() == 0)
                    ? "广东3+证书报考指引" : title.trim();
            PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
            if (pm == null) { toast("本机不支持打印服务"); return; }
            PrintDocumentAdapter adapter = web.createPrintDocumentAdapter(job);
            PrintAttributes attrs = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 300, 300))
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build();
            pm.print(job, adapter, attrs);
        } catch (Throwable e) {
            toast("无法调起打印：" + e.getClass().getSimpleName());
        }
    }

    /* ================= 云端热更新（界面补丁） =================
       站点目录 app/patch/ 下放 current.json 与 patch.zip：
       current.json = {"v":6601,"base":66,"zip":"v6601.zip","hash":"<sha256>","note":"..."}
       base 为补丁适配的版本号，新装的 APK 允许套用更早 base 的补丁（界面文件一致），v 单调递增。 */
    private static final String PATCH_HOST = "https://xinyu828.asia/app/patch/";
    private boolean patchReady = false;
    private String patchVerStr = "内置";
    private int pagePatchV = 0;            // 当前 WebView 实际渲染的补丁版本
    private boolean patchReloaded = false; // 本次启动是否已因补丁自动重载过

    private File patchRoot() { return new File(getFilesDir(), "patch"); }

    /** 页面当前正在用的补丁目录名（如 v6624），删除旧目录时不能碰它 */
    private String currentPatchDirName() {
        try {
            String u = (web == null) ? null : web.getUrl();
            if (u == null) return null;
            int i = u.lastIndexOf("/patch/");
            if (i < 0) return null;
            String rest = u.substring(i + "/patch/".length());
            int j = rest.indexOf('/');
            return j > 0 ? rest.substring(0, j) : null;
        } catch (Throwable t) { return null; }
    }

    /** 某版本补丁首页的 file:// 地址，文件不完整就返回 null */
    private String patchUrlOf(int v) {
        try {
            File idx = new File(new File(patchRoot(), "v" + v), "index.html");
            if (!idx.exists() || idx.length() < 20000) return null;
            return "file://" + idx.getAbsolutePath();
        } catch (Throwable t) { return null; }
    }

    /** 启动后清理除了当前版本以外的旧补丁目录（这时页面已经在新目录上） */
    private void cleanupOldPatches() {
        try {
            JSONObject o = new JSONObject(readTxt(patchStateFile()));
            String cur = "v" + o.optInt("v", 0);
            File[] all = patchRoot().listFiles();
            if (all == null) return;
            for (File f : all) {
                if (!f.isDirectory()) continue;
                if (f.getName().equals(cur)) continue;
                deleteTree(f);
            }
        } catch (Throwable ignored) {}
    }

    /** 首屏打不开时回到内置页面，并清掉坏掉的补丁状态，避免下次继续踩同一个坑 */
    private void fallbackBuiltin() {
        try {
            if (web == null) return;
            final String cur = web.getUrl();
            if (cur != null && cur.contains("android_asset/index.html")) return;   // 内置页也失败就不要再循环
            File st = patchStateFile();
            if (st != null && st.exists()) {
                //noinspection ResultOfMethodCallIgnored
                st.delete();
            }
            patchReady = false;
            pagePatchV = 0;
            patchVerStr = "内置";
            web.loadUrl("file:///android_asset/index.html");
        } catch (Throwable ignored) {}
    }

    private File patchStateFile() { return new File(patchRoot(), "state.json"); }

    private String readTxt(File f) {
        try {
            FileInputStream in = new FileInputStream(f);
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] b = new byte[8192]; int n;
            while ((n = in.read(b)) > 0) bo.write(b, 0, n);
            in.close();
            return new String(bo.toByteArray(), "UTF-8");
        } catch (Throwable t) { return ""; }
    }

    private int myCode() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; }
        catch (Throwable t) { return -1; }
    }

    /* 返回可用的补丁入口，没有就 null（回退内置） */
    private String patchEntry() {
        try {
            JSONObject o = new JSONObject(readTxt(patchStateFile()));
            if (o.optInt("base", -1) > myCode()) return null;
            File idx = new File(new File(patchRoot(), o.optString("dir", "")), "index.html");
            if (!idx.exists() || idx.length() < 20000) return null;
            pagePatchV = o.optInt("v", 0);
            patchVerStr = "补丁 " + (o.optInt("v", 0) / 100) + "." + (o.optInt("v", 0) % 100);
            return "file://" + idx.getAbsolutePath();
        } catch (Throwable t) { return null; }
    }

    private int localPatchV() {
        try { return new JSONObject(readTxt(patchStateFile())).optInt("v", 0); }
        catch (Throwable t) { return 0; }
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        FileInputStream in = new FileInputStream(f);
        byte[] b = new byte[8192]; int n;
        while ((n = in.read(b)) > 0) md.update(b, 0, n);
        in.close();
        StringBuilder sb = new StringBuilder();
        for (byte x : md.digest()) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    private void checkPatch() {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(PATCH_HOST + "current.json?t=" + System.currentTimeMillis()).openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            c.setRequestProperty("Cache-Control", "no-cache");
            if (c.getResponseCode() != 200) return;
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            InputStream in = c.getInputStream();
            byte[] b = new byte[8192]; int n;
            while ((n = in.read(b)) > 0) bo.write(b, 0, n);
            in.close();
            JSONObject o = new JSONObject(new String(bo.toByteArray(), "UTF-8"));
            int v = o.optInt("v", 0), base = o.optInt("base", -1);
            if (base > myCode() || v <= localPatchV()) return;
            String zipName = o.optString("zip", "");
            String hash = o.optString("hash", "");
            if (zipName.length() == 0) return;

            File tmp = new File(getCacheDir(), "patch.zip");
            HttpURLConnection d = (HttpURLConnection) new URL(PATCH_HOST + zipName).openConnection();
            d.setConnectTimeout(12000);
            d.setReadTimeout(20000);
            if (d.getResponseCode() != 200) return;
            InputStream di = d.getInputStream();
            OutputStream out = new FileOutputStream(tmp);
            byte[] buf = new byte[16384]; int r;
            while ((r = di.read(buf)) > 0) out.write(buf, 0, r);
            out.close(); di.close();
            if (hash.length() > 0 && !hash.equalsIgnoreCase(sha256(tmp))) return;

            File dir = new File(patchRoot(), "v" + v);
            deleteTree(dir);
            if (!dir.mkdirs()) return;
            ZipInputStream zi = new ZipInputStream(new FileInputStream(tmp));
            ZipEntry e;
            byte[] zb = new byte[16384];
            while ((e = zi.getNextEntry()) != null) {
                String nm = e.getName();
                if (nm.contains("..") || nm.startsWith("/")) continue;
                File target = new File(dir, nm);
                if (e.isDirectory()) { target.mkdirs(); continue; }
                File parent = target.getParentFile();
                if (parent != null) parent.mkdirs();
                FileOutputStream fo = new FileOutputStream(target);
                int z;
                while ((z = zi.read(zb)) > 0) fo.write(zb, 0, z);
                fo.close();
                zi.closeEntry();
            }
            zi.close();

            JSONObject stt = new JSONObject();
            stt.put("v", v);
            stt.put("base", base);
            stt.put("dir", "v" + v);
            stt.put("note", o.optString("note", ""));
            FileOutputStream so = new FileOutputStream(patchStateFile());
            so.write(stt.toString().getBytes("UTF-8"));
            so.close();
            // 清掉旧补丁目录；正在显示的那一份先留着，否则页面会当场变成 ERR_FILE_NOT_FOUND
            final String inUse = currentPatchDirName();
            File[] all = patchRoot().listFiles();
            if (all != null) for (File f : all) {
                if (!f.isDirectory()) continue;
                if (f.getName().equals("v" + v)) continue;
                if (inUse != null && f.getName().equals(inUse)) continue;
                deleteTree(f);
            }

            // 下载完成即刻切换：直接载入新补丁的首页（不能 reload，旧目录已被替换）
            if (v > pagePatchV && !patchReloaded) {
                patchReloaded = true;
                pagePatchV = v;
                final String nu = patchUrlOf(v);
                runOnUiThread(new Runnable() {
                    public void run() {
                        try {
                            if (nu != null) web.loadUrl(nu);
                            else web.reload();
                        } catch (Throwable t) {}
                    }
                });
            }
        } catch (Throwable t) {
            // 静默失败，继续用当前界面
        }
    }

    private void deleteTree(File f) {
        try {
            if (f == null || !f.exists()) return;
            if (f.isDirectory()) {
                File[] cs = f.listFiles();
                if (cs != null) for (File c : cs) deleteTree(c);
            }
            f.delete();
        } catch (Throwable t) {}
    }

    private void toast(String msg) {
        try { Toast.makeText(this, msg, Toast.LENGTH_SHORT).show(); } catch (Exception ignored) {}
    }

    @Override
    public void onBackPressed() {
        if (web == null) {
            moveTaskToBack(true);
            return;
        }
        web.evaluateJavascript(
                "(function(){try{return window.__back?(''+window.__back()):'0'}catch(e){return '0'}})()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        boolean handled = value != null && value.indexOf('1') >= 0;
                        if (handled) return;
                        if (web != null && web.canGoBack()) {
                            web.goBack();
                        } else {
                            moveTaskToBack(true);
                        }
                    }
                });
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.evaluateJavascript("try{window.__printDone&&window.__printDone()}catch(e){}", null);
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) {
            web.evaluateJavascript("try{window.__save&&window.__save()}catch(e){}", null);
        }
    }

    @Override
    protected void onDestroy() {
        try { if (dlRecv != null) unregisterReceiver(dlRecv); } catch (Exception ignored) {}
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }


    /* ---------- 保存图片到系统相册（校情照片用） ---------- */
    private boolean saveToGallery(Bitmap bm) {
        try {
            String name = "gdzk_" + System.currentTimeMillis() + ".jpg";
            if (android.os.Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                v.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/gdzk");
                v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
                v.put(MediaStore.Images.Media.IS_PENDING, 1);
                android.net.Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                if (uri == null) return false;
                java.io.OutputStream os = getContentResolver().openOutputStream(uri);
                bm.compress(Bitmap.CompressFormat.JPEG, 92, os);
                if (os != null) os.close();
                v.clear();
                v.put(MediaStore.Images.Media.IS_PENDING, 0);
                getContentResolver().update(uri, v, null, null);
                return true;
            }
            java.io.File dir = new java.io.File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "gdzk");
            if (!dir.exists()) dir.mkdirs();
            java.io.File f = new java.io.File(dir, name);
            FileOutputStream fo = new FileOutputStream(f);
            bm.compress(Bitmap.CompressFormat.JPEG, 92, fo);
            fo.close();
            ContentValues v2 = new ContentValues();
            v2.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            v2.put(MediaStore.Images.Media.DATA, f.getAbsolutePath());
            getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v2);
            sendBroadcast(new Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE, android.net.Uri.fromFile(f)));
            return true;
        } catch (Exception e) { return false; }
    }

    private void replySave(final String cbId, final String res) {
        if (cbId == null || cbId.length() == 0) return;
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    web.evaluateJavascript("window.__clbSaved&&window.__clbSaved("
                        + org.json.JSONObject.quote(cbId) + "," + org.json.JSONObject.quote(res) + ")", null);
                } catch (Exception e) { }
            }
        });
    }

    /* ---------- 选头像：相册取图 → 裁成 192 方图 → base64 回传前端 ---------- */
    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_DIR) {
            if (res != RESULT_OK || data == null || data.getData() == null) return;
            Uri u = data.getData();
            try {
                getContentResolver().takePersistableUriPermission(u,
                        Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            } catch (Throwable ignored) {}
            saveExportTreeUri(u.toString());
            final String lbl = treeLabel(u);
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        web.evaluateJavascript("window.__onExportDir&&window.__onExportDir(" + JSONObject.quote(lbl) + ")", null);
                    } catch (Throwable ignored) {}
                }
            });
            return;
        }
        if (req != REQ_PICK) return;
        if (res != RESULT_OK || data == null || data.getData() == null) { replyPick(""); return; }
        try {
            InputStream in = getContentResolver().openInputStream(data.getData());
            Bitmap src = BitmapFactory.decodeStream(in);
            if (in != null) in.close();
            if (src == null) { replyPick(""); return; }
            int S = 192;
            int m = Math.min(src.getWidth(), src.getHeight());
            int sx = (src.getWidth() - m) / 2, sy = (src.getHeight() - m) / 2;
            Bitmap out = Bitmap.createBitmap(S, S, Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(out);
            cv.drawBitmap(src, new Rect(sx, sy, sx + m, sy + m), new Rect(0, 0, S, S), new Paint(Paint.FILTER_BITMAP_FLAG));
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            out.compress(Bitmap.CompressFormat.JPEG, 82, bo);
            String b64 = Base64.encodeToString(bo.toByteArray(), Base64.NO_WRAP);
            replyPick("data:image/jpeg;base64," + b64);
        } catch (Exception e) {
            replyPick("");
        }
    }

    private void replyPick(final String data) {
        final String cb = pickCb;
        pickCb = null;
        if (cb == null) return;
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    String q = JSONObject.quote(data == null ? "" : data);
                    String js = "if(window.__pickCb&&window.__pickCb['" + cb + "']){window.__pickCb['" + cb + "'](" + q + ");delete window.__pickCb['" + cb + "'];}"
                              + "else if(window.__pickCb&&window.__pickCb.inbox){window.__pickCb.inbox(" + q + ");}";
                    web.evaluateJavascript(js, null);
                } catch (Exception e) { }
            }
        });
    }
}
