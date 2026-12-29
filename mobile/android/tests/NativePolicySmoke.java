package de.schmerzverlauf.android;

public final class NativePolicySmoke {
    private static int checked;
    private static void check(boolean value){if(!value)throw new AssertionError("boundary contract failed #"+checked);checked++;}
    public static void main(String[] args){
        String base=NativePolicy.HOME;
        check(NativePolicy.bridgeOrigin(NativePolicy.ORIGIN));check(NativePolicy.bridgeOrigin(NativePolicy.ORIGIN+"/"));
        for(String bad:new String[]{"https://appassets.androidplatform.net.evil.example","https://evil@appassets.androidplatform.net","http://appassets.androidplatform.net","https://appassets.androidplatform.net:443","https://appassets.androidplatform.net/app/"})check(!NativePolicy.bridgeOrigin(bad));
        for(String route:new String[]{"", "calendar", "insights", "report", "settings", "legal/privacy", "legal/terms", "clinicians", "settings/"})check(NativePolicy.localPage(base+route));
        check("assets/index-Fixture.js".equals(NativePolicy.assetPath(base+"assets/index-Fixture.js")));
        check(!NativePolicy.localPage(base+"assets/index-Fixture.js"));
        for(String bad:new String[]{"https://outside.invalid/app/settings",base+"sw.js",base+"native-package.json",base+"../settings",base+"%2e%2e/settings",base+"assets/../index.html",base+"settings?redirect=x",base+"assets/evil.html","file:///android_asset/index.html","content://fixture/data",base+"unknown"})check(NativePolicy.assetPath(bad)==null);
        check(NativePolicy.saveName("schmerzverlauf-backup-2026-01-01.json","application/json"));
        check(NativePolicy.saveName("schmerzverlauf-backup-2026-01-01.schmerzverlauf","application/json"));
        check(NativePolicy.saveName("schmerzverlauf-export-2026-01-01.csv","text/csv"));
        for(String bad:new String[]{"../backup.json","/tmp/schmerzverlauf-backup-2026-01-01.json","schmerzverlauf-backup-2026-01-01.json/extra","schmerzverlauf-export-2026-01-01.csv"})check(!NativePolicy.saveName(bad,"application/json"));
        check(NativePolicy.id("0123456789abcdef0123456789abcdef"));check(!NativePolicy.id("fixture"));
        check(NativePolicy.content("Harmless synthetic text"));check(!NativePolicy.content(""));
        check(NativePolicy.content("x".repeat(NativePolicy.MAX_BYTES)));check(!NativePolicy.content("é".repeat(NativePolicy.MAX_BYTES)));
        PickerGate gate=new PickerGate(PickerGate.FIRST);
        int first=gate.reserve();check(first==PickerGate.FIRST);check(gate.busy());
        // Even when the page discarded its payload, no new picker until the exact old result retires.
        check(gate.reserve()==PickerGate.NONE);check(!gate.retire(first+1));check(gate.busy());check(gate.retire(first));
        int second=gate.reserve();check(second>first);check(!gate.retire(first));check(gate.busy());
        // Activity recreation restores only the next counter. The old code cannot complete the new operation.
        PickerGate restored=new PickerGate(gate.nextCode());int third=restored.reserve();check(third>second);check(!restored.retire(second));check(restored.retire(third));
        PickerGate edge=new PickerGate(PickerGate.LAST);check(edge.reserve()==PickerGate.LAST);check(edge.retire(PickerGate.LAST));check(edge.reserve()==PickerGate.NONE);
        check(new PickerGate(edge.nextCode()).reserve()==PickerGate.NONE);check(new PickerGate(-50).reserve()==PickerGate.NONE);
        System.out.println("PASS "+checked+" local origin, path, filename, byte-boundary and stale/restore/exhausted picker checks (host JVM only)");
    }
}
