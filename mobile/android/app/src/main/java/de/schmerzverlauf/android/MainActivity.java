package de.schmerzverlauf.android;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Offline packaged app only. No external URL, network permission, or generic JavaScript interface. */
public final class MainActivity extends Activity {
    private static final String PENDING_COUNTER="nativePickerNextCode";
    private static final String CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'; worker-src 'none'";
    private WebView web;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private volatile Pending pending;
    private PickerGate pickerGate;
    private Pending pickerJob;
    private volatile boolean destroyed;

    private static final class Pending {
        final String id, action, filename, mime, content, page;
        final JavaScriptReplyProxy reply;
        final long deadline=SystemClock.elapsedRealtime()+5*60_000L;
        Pending(String id,String action,String filename,String mime,String content,String page,JavaScriptReplyProxy reply) {
            this.id=id;this.action=action;this.filename=filename;this.mime=mime;this.content=content;this.page=page;this.reply=reply;
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        pickerGate=new PickerGate(state==null?PickerGate.FIRST:state.getInt(PENDING_COUNTER,PickerGate.LAST+1));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        web=new WebView(this);
        web.setSaveEnabled(false);web.setSaveFromParentEnabled(false); // no WebView/form payload in Activity state
        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true); // packaged local application only
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setBlockNetworkLoads(true);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        // The entire app is served as HTTPS assets. No browser cache or service worker is needed.
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest request){request.deny();}
        });
        WebViewAssetLoader.AssetsPathHandler assets=new WebViewAssetLoader.AssetsPathHandler(this);
        WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/app/", path -> {
            String resolved=NativePolicy.resolveRelative(path);
            if(resolved==null)return denied(404);
            WebResourceResponse response=assets.handle(resolved);
            if(response==null)return denied(404);
            Map<String,String> headers=new HashMap<>();
            if(response.getResponseHeaders()!=null)headers.putAll(response.getResponseHeaders());
            headers.put("Cache-Control","no-store");headers.put("X-Content-Type-Options","nosniff");
            if("index.html".equals(resolved))headers.put("Content-Security-Policy",CSP);
            response.setResponseHeaders(headers);
            return response;
        }).build();
        web.setWebViewClient(new WebViewClientCompat(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request){
                if(!"GET".equals(request.getMethod()) || NativePolicy.assetPath(request.getUrl().toString())==null)return denied(403);
                WebResourceResponse response=loader.shouldInterceptRequest(request.getUrl());
                return response==null?denied(404):response;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                return !request.isForMainFrame() || !NativePolicy.localPage(request.getUrl().toString());
            }
            @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap favicon){
                if(pending!=null)finish(pending,"cancel",null);
                if(!NativePolicy.localPage(url))view.stopLoading();
            }
        });
        boolean bridge=WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER);
        if(bridge)WebViewCompat.addWebMessageListener(web,"HeadacheNative",Collections.singleton(NativePolicy.ORIGIN),
            (view,message,sourceOrigin,isMainFrame,reply)-> {
                if(view!=web || !isMainFrame || !NativePolicy.bridgeOrigin(sourceOrigin.toString()) || !NativePolicy.localPage(view.getUrl())) return;
                try { receive(message.getData(),reply); } catch(RuntimeException ignored) { /* no health data/logs */ }
            });
        setContentView(web);
        web.loadUrl(NativePolicy.HOME);
        if(!bridge)new AlertDialog.Builder(this).setMessage(R.string.unsupported).setPositiveButton(android.R.string.ok,null).show();
    }

    private static WebResourceResponse denied(int status){
        return new WebResourceResponse("text/plain","UTF-8",status,status==404?"Not Found":"Forbidden",Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(new byte[0]));
    }
    private static boolean exactKeys(JSONObject value,String... wanted){
        Set<String> keys=new HashSet<>();Iterator<String> it=value.keys();while(it.hasNext())keys.add(it.next());
        return keys.equals(new HashSet<>(Arrays.asList(wanted)));
    }
    private static String text(JSONObject value,String key){Object field=value.opt(key);return field instanceof String?(String)field:null;}
    private void receive(String raw,JavaScriptReplyProxy reply){
        if(raw==null || raw.length()>NativePolicy.MAX_BYTES*6+1024 || destroyed)return;
        String id=null;
        try {
            JSONObject v=new JSONObject(raw);id=text(v,"id");
            if(!NativePolicy.id(id))return;
            if(!(v.opt("version") instanceof Integer) || v.optInt("version")!=1){respond(reply,id,"error",null);return;}
            String action=text(v,"action");String filename=null,mime=null,content=null;
            if("save".equals(action)){
                if(!exactKeys(v,"version","id","action","filename","mime","content")){respond(reply,id,"error",null);return;}
                filename=text(v,"filename");mime=text(v,"mime");content=text(v,"content");
                if(!NativePolicy.saveName(filename,mime)||!NativePolicy.content(content)){respond(reply,id,"error",null);return;}
            }else if(!"open".equals(action)||!exactKeys(v,"version","id","action")){
                respond(reply,id,"error",null);return;
            }
            if(pending!=null||pickerGate.busy()){respond(reply,id,"busy",null);return;}
            // File operations always require an explicit native confirmation and SAF choice.
            Pending job=new Pending(id,action,filename,mime,content,web.getUrl(),reply);pending=job;
            boolean saving="save".equals(action);
            new AlertDialog.Builder(this).setTitle(saving?R.string.save_title:R.string.open_title)
                .setMessage(saving?R.string.save_message:R.string.open_message)
                .setNegativeButton(R.string.cancel_label,(dialog,which)->finish(job,"cancel",null))
                .setPositiveButton(R.string.continue_label,(dialog,which)->choose(job))
                .setOnCancelListener(dialog->finish(job,"cancel",null)).show();
        }catch(Exception invalid){
            Pending job=pending;
            if(job!=null&&job.id.equals(id))finish(job,"error",null);
            else if(NativePolicy.id(id))respond(reply,id,"error",null);
        }
    }
    private boolean active(Pending job){return !destroyed&&pending==job;}
    private boolean fresh(Pending job){return SystemClock.elapsedRealtime()<=job.deadline;}
    private boolean samePage(Pending job){return active(job)&&fresh(job)&&NativePolicy.localPage(web.getUrl())&&job.page.equals(web.getUrl());}
    private void choose(Pending job){
        if(!samePage(job)){finish(job,"cancel",null);return;}
        boolean saving="save".equals(job.action);
        Intent intent=new Intent(saving?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        if(saving){intent.setType(job.mime);intent.putExtra(Intent.EXTRA_TITLE,job.filename);intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);}
        else{intent.setType("*/*");intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);}
        int code=pickerGate.reserve();
        if(code==PickerGate.NONE){finish(job,"error",null);return;}
        pickerJob=job;
        try{startActivityForResult(intent,code);}catch(RuntimeException unavailable){pickerGate.retire(code);pickerJob=null;finish(job,"error",null);}
    }
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data){
        super.onActivityResult(requestCode,resultCode,data);
        // Only the exact picker request code is retired. A page reload may have
        // discarded its job; never attach that old URI to a different operation.
        if(!pickerGate.retire(requestCode))return;
        Pending job=pickerJob;pickerJob=null;
        if(job==null||pending!=job)return;
        if(resultCode!=RESULT_OK||data==null||data.getData()==null||!samePage(job)){finish(job,"cancel",null);return;}
        Uri uri=data.getData();if(!"content".equals(uri.getScheme())){finish(job,"error",null);return;}
        io.execute(()->{
            if(!active(job)||!fresh(job)){runOnUiThread(()->finish(job,"cancel",null));return;}
            try{
                String imported=null;
                if("save".equals(job.action)){
                    try(OutputStream stream=getContentResolver().openOutputStream(uri,"w")){
                        if(stream==null)throw new IllegalStateException();
                        stream.write(job.content.getBytes(StandardCharsets.UTF_8));stream.flush();
                    }
                }else{
                    try(InputStream stream=getContentResolver().openInputStream(uri)){
                        if(stream==null)throw new IllegalStateException();
                        ByteArrayOutputStream bytes=new ByteArrayOutputStream();byte[] buffer=new byte[8192];int count,total=0;
                        while((count=stream.read(buffer))!=-1){total+=count;if(total>NativePolicy.MAX_BYTES)throw new IllegalArgumentException();bytes.write(buffer,0,count);}
                        imported=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes.toByteArray())).toString();
                        if(!NativePolicy.content(imported))throw new IllegalArgumentException();
                    }
                }
                final String result=imported;runOnUiThread(()->finish(job,"ok",result));
            }catch(Exception failure){runOnUiThread(()->finish(job,"error",null));}
        });
    }
    private void finish(Pending job,String status,String content){
        if(!active(job))return;
        boolean same=samePage(job);pending=null;
        // Clear sensitive bytes immediately on navigation/cancellation; the gate
        // still reserves the numeric picker code until Android returns its result.
        if(pickerJob==job)pickerJob=null;
        if(same)respond(job.reply,job.id,status,content);
    }
    private static void respond(JavaScriptReplyProxy reply,String id,String status,String content){
        try{JSONObject payload=new JSONObject().put("id",id).put("status",status);if(content!=null)payload.put("content",content);reply.postMessage(payload.toString());}
        catch(Exception unavailable){/* no health data/logs, never retry automatically */}
    }
    @Override protected void onSaveInstanceState(Bundle state){
        // Save the next counter only, never a Pending object, URI, bytes or WebView state.
        state.putInt(PENDING_COUNTER,pickerGate.nextCode());super.onSaveInstanceState(state);
    }
    @Override public void onBackPressed(){if(web!=null&&web.canGoBack()&&pending==null)web.goBack();else if(pending==null)super.onBackPressed();}
    @Override protected void onDestroy(){destroyed=true;pending=null;pickerJob=null;io.shutdownNow();if(web!=null)web.destroy();super.onDestroy();}
}
