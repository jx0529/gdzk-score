package com.gdzk.score;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/** 在线客服：独立页面，和主界面共用 file:// 下的 localStorage（登录 token） */
public class ChatActivity extends Activity {

    private static final int REQ_IMG = 9401;
    private WebView web;
    private int mPickId = -1;
    private String mAuto = "";

    private static String jsStr(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c == '\n') b.append("\\n");
            else b.append(c);
        }
        return b.append('"').toString();
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);

        web = new WebView(this);
        web.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.setBackgroundColor(Color.parseColor("#f5f8ff"));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setAllowContentAccess(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);

        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "CH");
        web.setWebViewClient(new android.webkit.WebViewClient() {
            @Override
            public void onPageFinished(android.webkit.WebView v, String url) {
                if (mAuto != null && mAuto.length() > 0) {
                    String js = "window.__autoSend && window.__autoSend(" + jsStr(mAuto) + ")";
                    try { v.evaluateJavascript(js, null); } catch (Throwable ignored) {}
                    mAuto = "";
                }
            }
        });
        /* 已注入过就不叠加 */

        setContentView(web);
        String auto = "";
        try { auto = getIntent().getStringExtra("auto"); } catch (Throwable ignored) {}
        mAuto = (auto == null) ? "" : auto;
        web.loadUrl("file:///android_asset/chat.html");
    }

    public class Bridge {
        @JavascriptInterface
        public String devId() {
            try {
                android.content.SharedPreferences sp = getSharedPreferences("gdzk_id", MODE_PRIVATE);
                String id = sp.getString("id", "");
                if (id == null || id.length() < 8) {
                    id = "a" + java.util.UUID.randomUUID().toString().replace("-", "").substring(0, 20);
                    sp.edit().putString("id", id).apply();
                }
                return id;
            } catch (Exception e) { return ""; }
        }

        @JavascriptInterface
        public String devLabel() {
            try {
                String mk = android.os.Build.MANUFACTURER == null ? "" : android.os.Build.MANUFACTURER;
                String md = android.os.Build.MODEL == null ? "" : android.os.Build.MODEL;
                if (md.toLowerCase().startsWith(mk.toLowerCase())) mk = "";
                String name = (mk + " " + md).trim();
                if (name.length() == 0) name = "Android";
                return name;
            } catch (Exception e) { return "Android"; }
        }

        /* 异步 HTTP：结果回 window.__httpCb(id, code, text) */
        @JavascriptInterface
        public void http(final String method, final String url, final String body, final int cbId) {
            new Thread(new Runnable() {
                public void run() {
                    int code = 0;
                    String text = "";
                    java.net.HttpURLConnection c = null;
                    try {
                        c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                        c.setRequestMethod(method);
                        c.setConnectTimeout(15000);
                        c.setReadTimeout(30000);
                        c.setRequestProperty("Accept", "application/json");
                        c.setRequestProperty("User-Agent", "gdzk-score/chat");
                        if (body != null && body.length() > 0) {
                            c.setDoOutput(true);
                            c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                            java.io.OutputStream os = c.getOutputStream();
                            os.write(body.getBytes("UTF-8"));
                            os.flush();
                            os.close();
                        }
                        code = c.getResponseCode();
                        InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
                        ByteArrayOutputStream bo = new ByteArrayOutputStream();
                        if (is != null) {
                            byte[] buf = new byte[8192];
                            int n;
                            while ((n = is.read(buf)) > 0) bo.write(buf, 0, n);
                            is.close();
                        }
                        text = new String(bo.toByteArray(), "UTF-8");
                    } catch (Exception e) {
                        code = -1;
                        text = String.valueOf(e.getMessage());
                    } finally {
                        if (c != null) c.disconnect();
                    }
                    final int fc = code;
                    final String ft = text;
                    runOnUiThread(new Runnable() {
                        public void run() {
                            try {
                                web.evaluateJavascript("window.__httpCb&&window.__httpCb(" + cbId + ","
                                        + fc + "," + JSONObject.quote(ft) + ")", null);
                            } catch (Exception e) { }
                        }
                    });
                }
            }).start();
        }

        @JavascriptInterface
        public void pickImage() {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        Intent it = new Intent(Intent.ACTION_GET_CONTENT);
                        it.setType("image/*");
                        it.addCategory(Intent.CATEGORY_OPENABLE);
                        startActivityForResult(Intent.createChooser(it, "选择图片"), REQ_IMG);
                    } catch (Exception e) {
                        pickBack("");
                    }
                }
            });
        }

        @JavascriptInterface
        public void openImg(String url) {
            try {
                Intent it = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                startActivity(it);
            } catch (Exception e) { }
        }

        @JavascriptInterface
        public void close() {
            runOnUiThread(new Runnable() {
                public void run() { finish(); }
            });
        }

        @JavascriptInterface
        public void toast(String msg) {
            final String m = msg;
            runOnUiThread(new Runnable() {
                public void run() { Toast.makeText(ChatActivity.this, m, Toast.LENGTH_SHORT).show(); }
            });
        }
    }

    private void pickBack(final String dataUrl) {
        runOnUiThread(new Runnable() {
            public void run() {
                try {
                    web.evaluateJavascript("window.__pickCb&&window.__pickCb("
                            + JSONObject.quote(dataUrl == null ? "" : dataUrl) + ")", null);
                } catch (Exception e) { }
            }
        });
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_IMG) return;
        if (res != RESULT_OK || data == null || data.getData() == null) { pickBack(""); return; }
        try {
            Uri u = data.getData();
            InputStream is = getContentResolver().openInputStream(u);
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeStream(is, null, o);
            try { is.close(); } catch (Exception e) { }
            int scale = 1;
            while (o.outWidth / (scale * 2) >= 1100) scale *= 2;
            BitmapFactory.Options o2 = new BitmapFactory.Options();
            o2.inSampleSize = scale;
            is = getContentResolver().openInputStream(u);
            Bitmap bm = BitmapFactory.decodeStream(is, null, o2);
            try { is.close(); } catch (Exception e) { }
            if (bm == null) { pickBack(""); return; }
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            bm.compress(Bitmap.CompressFormat.JPEG, 78, bo);
            bm.recycle();
            byte[] bytes = bo.toByteArray();
            if (bytes.length > 1400000) {
                pickBack("");
                Toast.makeText(this, "图片太大，换一张", Toast.LENGTH_SHORT).show();
                return;
            }
            pickBack("data:image/jpeg;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP));
        } catch (Exception e) {
            pickBack("");
        }
    }
}
