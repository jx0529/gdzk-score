package com.gdzk.support;

import android.app.Activity;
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

/** 客服工作台：接收主程序用户发来的消息，可回文字和图片 */
public class MainActivity extends Activity {

    private static final int REQ_IMG = 9501;
    private WebView web;
    private int mPickId = -1;
    private volatile boolean mInRoom = false;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);

        web = new WebView(this);
        web.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.setBackgroundColor(Color.parseColor("#f4f6fb"));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);

        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "Native");

        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    public class Bridge {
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
                        c.setRequestProperty("User-Agent", "gdzk-support/1.0");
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
        public void pickImage(final int cbId) {
            mPickId = cbId;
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
        public void setRoom(boolean in) { mInRoom = in; }

        @JavascriptInterface
        public void toast(String msg) {
            final String m = msg;
            runOnUiThread(new Runnable() {
                public void run() { Toast.makeText(MainActivity.this, m, Toast.LENGTH_SHORT).show(); }
            });
        }

        @JavascriptInterface
        public void openUrl(String url) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (Exception e) { }
        }
    }

    private void pickBack(final String dataUrl) {
        final int id = mPickId;
        mPickId = -1;
        if (id < 0) return;
        runOnUiThread(new Runnable() {
            public void run() {
                try {
                    web.evaluateJavascript("window.__pickCb&&window.__pickCb(" + id + ","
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

    @Override
    public void onBackPressed() {
        if (web != null && mInRoom) {
            web.evaluateJavascript("window.__onBack&&window.__onBack()", null);
            return;
        }
        super.onBackPressed();
    }
}
