import type { AddProtocolAction } from 'maplibre-gl';
import { getErrorMessage } from 'places-shared/utils';
import providerModule from 'places-tile-provider';

const handlers = new Map<string, AddProtocolAction>();
const active = new Map<string, AbortController>();
let channel: BroadcastChannel | undefined;

export function registerTileProtocol(name: string, load: AddProtocolAction) {
  if (name === 'places-asset') throw new Error('Mapbox cannot load vault glyph or sprite files.');
  if (name === 'pmtiles' || name === 'places-query') handlers.set(name, load);
}

export function installTileBridge(gl: Pick<typeof import('mapbox-gl').default, 'addTileProvider'>) {
  if (channel || typeof BroadcastChannel === 'undefined' || typeof gl.addTileProvider !== 'function') return;
  const url = URL.createObjectURL(new Blob([providerModule], { type: 'text/javascript' }));
  gl.addTileProvider('places', url);
  channel = new BroadcastChannel(url);
  channel.onmessage = async ({ data }: MessageEvent<{ id: string; cancel?: boolean; url: string; json: boolean }>) => {
    const { id, url, json } = data;
    if (data.cancel) {
      active.get(id)?.abort();
      return;
    }
    const controller = new AbortController();
    const reply = new BroadcastChannel(id);
    active.set(id, controller);
    try {
      const load = handlers.get(url.split(':', 1)[0]);
      if (!load) throw new Error('Unknown Places tile source.');
      const response = await load({ url, type: json ? 'json' : 'arrayBuffer' }, controller);
      const bytes = response.data;
      const payload = bytes instanceof Uint8Array
        ? bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer
        : bytes;
      reply.postMessage({ result: json ? bytes : { data: payload } });
    } catch (error) {
      if (!controller.signal.aborted) reply.postMessage({ error: getErrorMessage(error) });
    } finally {
      active.delete(id);
      reply.close();
    }
  };
}

export function closeTileBridge() {
  if (!channel) return;
  for (const controller of active.values()) controller.abort();
  channel.close();
  URL.revokeObjectURL(channel.name);
  channel = undefined;
}

export function routeTileSource(source: object) {
  if (!('type' in source) || !['vector', 'raster', 'raster-dem'].includes(String(source.type))) return;
  const url: unknown = 'url' in source ? source.url : 'tiles' in source && Array.isArray(source.tiles) ? source.tiles[0] : undefined;
  if (typeof url !== 'string' || !/^(pmtiles|places-query):\/\//.test(url)) return;
  if ('encoding' in source && source.encoding === 'mlt') throw new Error('Mapbox does not support MLT vector tiles.');
  if (!channel) throw new Error('This Mapbox runtime cannot load Places tiles.');
  Object.assign(source, { provider: 'places' });
}
