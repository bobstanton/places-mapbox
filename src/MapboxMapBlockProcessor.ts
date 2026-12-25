import { MapLibreProviderBase, setGlRuntime, type MapGlRuntime } from "places-shared/obsidian/maplibre";
import type { ResolvedMapConfig } from "places-shared/settings";
import { registerTileProtocol, routeTileSource, installTileBridge } from './TileBridge';
import { getMapboxStyleUrl, MAPBOX_STYLES } from "./MapboxStyles";

let mapboxRuntime: Promise<typeof import("mapbox-gl").default> | undefined;

function registerRuntime(mapboxgl: Pick<typeof import("mapbox-gl").default, 'Map' | 'Marker' | 'Popup' | 'LngLatBounds' | 'version'>): void {
  setGlRuntime({
    Map: mapboxgl.Map as unknown as MapGlRuntime['Map'],
    Marker: mapboxgl.Marker as unknown as MapGlRuntime['Marker'],
    Popup: mapboxgl.Popup as unknown as MapGlRuntime['Popup'],
    LngLatBounds: mapboxgl.LngLatBounds as unknown as MapGlRuntime['LngLatBounds'],
    addProtocol: registerTileProtocol,
    getVersion: () => mapboxgl.version,
  });
}

export async function loadMapbox(accessToken: string): Promise<void> {
  mapboxRuntime ??= import("mapbox-gl").then(({ default: mapboxgl }) => {
    installTileBridge(mapboxgl);
    class PlacesMap extends mapboxgl.Map {
      constructor(options: import("mapbox-gl").MapOptions) {
        const { style } = options;
        if (style && typeof style === 'object') {
          if (style.metadata && typeof style.metadata === 'object' && 'places:offline' in style.metadata) {
            options.localFontFamily = 'sans-serif';
            style.glyphs = 'places-local://{fontstack}/{range}.pbf';
          }
          for (const source of Object.values(style.sources)) routeTileSource(source);
        }
        super({ ...options, performanceMetricsCollection: false });
      }

      override addSource(id: string, source: Parameters<import('mapbox-gl').Map['addSource']>[1]) {
        routeTileSource(source);
        return super.addSource(id, source);
      }

      override _postStyleLoadEvent(): void {}
      override _postStyleWithAppearanceEvent(): void {}
      override _postAddingAppearancesToStyleEvent(): void {}
    }

    registerRuntime({ Map: PlacesMap, Marker: mapboxgl.Marker, Popup: mapboxgl.Popup,
      LngLatBounds: mapboxgl.LngLatBounds, version: mapboxgl.version });

    return mapboxgl;
  });
  (await mapboxRuntime).accessToken = accessToken;
}

// MapLibreProviderBase drives a mapbox-gl map through the injected GL runtime;
// the two engines share their Map/Marker/Popup APIs (maplibre forked mapbox-gl v1).
//
// mapbox-gl has no addProtocol: the Places tile cache stays unsupported.
export class MapboxMapBlockProcessor extends MapLibreProviderBase {
  protected override getMapOptions(blockSettings: ResolvedMapConfig) {
    const options = super.getMapOptions(blockSettings);
    const { projection } = blockSettings;

    return projection && projection !== 'auto' ? { ...options, projection } : options;
  }

  protected override supportsTileSources() {
    return typeof BroadcastChannel !== 'undefined';
  }

  override async processPlaceCodeBlock(...args: Parameters<MapLibreProviderBase['processPlaceCodeBlock']>) {
    await loadMapbox(this.extensionSettings.apiKey);
    return super.processPlaceCodeBlock(...args);
  }

  protected getStyleUrl(style: string): string | undefined {
    const styleKey = style;

    // Custom studio styles and full URLs pass through untouched.
    if (styleKey.startsWith('mapbox://') || styleKey.startsWith('https://')) return styleKey;

    return getMapboxStyleUrl(styleKey);
  }

  protected override getSupportedStyles(): string[] {
    return MAPBOX_STYLES.map((style) => style.key);
  }

  protected getProviderClassName(): string {
    return 'mapbox';
  }

  protected override getProviderIntegration(): string {
    return 'mapbox-gl';
  }
}
