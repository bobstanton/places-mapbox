import { transform } from 'esbuild';
import { readFile } from 'node:fs/promises';

export const mapboxWorkerRegistryPlugin = {
  name: 'mapbox-worker-registry',
  setup(build) {
    build.onResolve({ filter: /^places-tile-provider$/ }, () => ({ path: 'places-tile-provider', namespace: 'places' }));
    build.onLoad({ filter: /.*/, namespace: 'places' }, async () => {
      const file = new URL('./src/TileProvider.ts', import.meta.url);
      const { code } = await transform(await readFile(file, 'utf8'), { loader: 'ts', format: 'esm', target: 'es2022' });
      return { contents: code, loader: 'text', watchFiles: [file.pathname] };
    });
    build.onLoad({ filter: /mapbox-gl[/\\]dist[/\\]mapbox-gl\.js$/ }, async ({ path }) => {
      const source = await readFile(path, 'utf8');

      if (!source.includes('_classRegistryKey')) throw new Error('Mapbox worker registry changed; review engine isolation');

      // MapLibre 6 registers Set and Error on the shared built-in constructors.
      // Namespace Mapbox's key in both its main thread and embedded worker so
      // those foreign registrations cannot bypass Mapbox's built-in serializers.
      return { contents: source.replaceAll('_classRegistryKey', '_placesMapboxClassRegistryKey'), loader: 'js' };
    });
  },
};
