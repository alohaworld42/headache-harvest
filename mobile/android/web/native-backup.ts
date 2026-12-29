/** Native-only overlay; never bundled into the public PWA. */
const ORIGIN = 'https://appassets.androidplatform.net';
const MAX_BYTES = 1024 * 1024;
type Reply = { id: string; status: 'ok' | 'cancel' | 'error' | 'busy'; content?: string };
type NativePort = { postMessage(message: string): void; onmessage: ((event: { data: unknown }) => void) | null };
type Request = { action: 'open' } | { action: 'save'; filename: string; mime: string; content: string };
let active = false;

function send(request: Request): Promise<Reply> {
  const port = (window as Window & { HeadacheNative?: NativePort }).HeadacheNative;
  if (window.location.origin !== ORIGIN || window.top !== window || !port || typeof port.postMessage !== 'function') {
    return Promise.reject(new Error('native_file_unavailable'));
  }
  if (active) return Promise.reject(new Error('native_file_busy'));
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  active = true;
  return new Promise((resolve, reject) => {
    // Timeout also clears the in-memory listener if the activity was killed or its reply became stale.
    const timer = window.setTimeout(() => { finish(); reject(new Error('native_file_timeout')); }, 5 * 60_000);
    function finish() { window.clearTimeout(timer); port!.onmessage=null; active=false; }
    port.onmessage = event => {
      if (typeof event.data !== 'string' || event.data.length > MAX_BYTES * 6 + 1024) return;
      try {
        const reply = JSON.parse(event.data) as Reply;
        if (reply.id !== id || !['ok','cancel','error','busy'].includes(reply.status)) return;
        finish();
        if (reply.status === 'ok' || reply.status === 'cancel') resolve(reply);
        else reject(new Error('native_file_failed'));
      } catch { /* ignore unrelated/malformed messages; bounded timeout remains */ }
    };
    try { port.postMessage(JSON.stringify({version:1,id,...request})); }
    catch { finish(); reject(new Error('native_file_failed')); }
  });
}

export async function nativeSave(content: string, filename: string, mime: string): Promise<boolean> {
  if (!content || new TextEncoder().encode(content).length > MAX_BYTES) throw new Error('native_file_size');
  const normalized = mime === 'text/csv;charset=utf-8' ? 'text/csv' : mime;
  const result = await send({action:'save',filename,mime:normalized,content});
  return result.status === 'ok';
}

export async function nativeOpen(): Promise<string | null> {
  const result = await send({action:'open'});
  if (result.status === 'cancel') return null;
  if (typeof result.content !== 'string' || !result.content || new TextEncoder().encode(result.content).length > MAX_BYTES) throw new Error('native_file_failed');
  return result.content;
}
