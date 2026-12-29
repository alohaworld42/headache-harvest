package de.schmerzverlauf.android;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Host-testable origin, asset and file boundary. No Android I/O here. */
final class NativePolicy {
    static final String ORIGIN = "https://appassets.androidplatform.net";
    static final String HOME = ORIGIN + "/app/";
    static final int MAX_BYTES = 1024 * 1024;
    private static final Set<String> ROUTES = new HashSet<>(Arrays.asList("", "index.html", "calendar", "insights", "report", "settings", "clinicians", "legal/privacy", "legal/terms"));
    private static final Set<String> STATIC = new HashSet<>(Arrays.asList("manifest.webmanifest", "favicon-32.png", "apple-touch-icon.png", "icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "og-image.png"));
    private NativePolicy() { }

    static boolean bridgeOrigin(String value) {
        return ORIGIN.equals(value) || (ORIGIN + "/").equals(value);
    }
    private static URI localUri(String value) {
        try {
            URI uri=URI.create(value);
            if (!"https".equals(uri.getScheme()) || !"appassets.androidplatform.net".equals(uri.getRawAuthority()) || uri.getRawQuery()!=null) return null;
            return uri;
        } catch (RuntimeException malformed) { return null; }
    }
    static String resolveRelative(String path) {
        if (path==null || path.contains("..") || path.contains("%") || path.contains("\\") || path.startsWith("/")) return null;
        String route=path.endsWith("/")?path.substring(0,path.length()-1):path;
        if (ROUTES.contains(route)) return "index.html";
        if (STATIC.contains(path) || path.matches("assets/[A-Za-z0-9_-][A-Za-z0-9_.-]*\\.(js|css|png|svg|woff2)")) return path;
        return null;
    }
    static String assetPath(String value) {
        URI uri=localUri(value);
        if(uri==null || uri.getRawPath()==null || !uri.getRawPath().startsWith("/app/")) return null;
        return resolveRelative(uri.getRawPath().substring(5));
    }
    static boolean localPage(String value) { return "index.html".equals(assetPath(value)); }
    static boolean id(String value) { return value!=null && value.matches("[a-f0-9]{32}"); }
    static boolean content(String value) { return value!=null && !value.isEmpty() && value.getBytes(StandardCharsets.UTF_8).length<=MAX_BYTES; }
    static boolean saveName(String filename,String mime) {
        if(filename==null || mime==null)return false;
        if("application/json".equals(mime))return filename.matches("schmerzverlauf-backup-[0-9]{4}-[0-9]{2}-[0-9]{2}\\.(json|schmerzverlauf)");
        return "text/csv".equals(mime) && filename.matches("schmerzverlauf-export-[0-9]{4}-[0-9]{2}-[0-9]{2}\\.csv");
    }
}
