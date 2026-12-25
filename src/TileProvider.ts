const requests = new BroadcastChannel(import.meta.url);

function read(url: string, json: boolean, signal?: AbortSignal) {
  return new Promise<unknown>((resolve, reject) => {
    const id = crypto.randomUUID();
    const reply = new BroadcastChannel(id);
    const finish = () => {
      self.clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      reply.close();
    };
    const cancel = () => {
      finish();
      requests.postMessage({ id, cancel: true });
      reject(signal?.aborted ? new DOMException('Tile canceled', 'AbortError') : new Error('Places tile request timed out.'));
    };
    const timer = self.setTimeout(cancel, 60000);
    if (signal?.aborted) return cancel();
    signal?.addEventListener('abort', cancel, { once: true });
    reply.onmessage = ({ data }: MessageEvent<{ error?: string; result: unknown }>) => {
      finish();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    requests.postMessage({ id, url, json });
  });
}

export default class PlacesTileProvider {
  constructor(private readonly source: { url: string; tiles?: string[] }) {}

  load() {
    return read(this.source.url, true);
  }

  loadTile({ z, x, y }: { z: number; x: number; y: number }, { signal }: { signal: AbortSignal }) {
    const template = this.source.tiles?.[0] ?? this.source.url + '/{z}/{x}/{y}';
    return read(template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)), false, signal);
  }
}
