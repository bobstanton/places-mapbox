import { routeDetails, vectorTilePresets, rasterTilePreset, type OverlayPreset } from 'places-shared/overlay';

const ATTRIBUTION = '<a class="mapboxgl-ctrl-logo places-mapbox-overlay-logo" href="https://www.mapbox.com/" aria-label="Mapbox"></a> © <a href="https://www.mapbox.com/about/maps/">Mapbox</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> <a href="https://www.mapbox.com/map-feedback/">Improve this map</a>';

export function createMapboxOverlayPresets(getAccessToken: () => string | undefined): OverlayPreset[] {
  const url = (path: string) => {
    const key = getAccessToken()?.trim();

    if (!key) throw new Error('Mapbox tilesets need the access token in Settings > Places > Mapbox.');

    return `https://api.mapbox.com/v4/${path}?access_token=${encodeURIComponent(key)}`;
  };

  return [...vectorTilePresets({
    provider: 'mapbox', attribution: ATTRIBUTION, bypassCache: true,
    tiles: () => [url('mapbox.mapbox-terrain-v2/{z}/{x}/{y}.mvt')],
  }, [{
    id: 'mapbox-contours',
    description: 'Elevation contours. `index` marks every fifth line and `ele` is the elevation in meters',
    layers: [{ sourceLayer: 'contour', layerType: 'line', style: { color: '#a06a3a', width: 1, opacity: 0.8 } }],
  }, {
    id: 'mapbox-landcover', description: 'Woodland, scrub, grass, crops and snow',
    layers: [{
      sourceLayer: 'landcover', layerType: 'fill', style: { fillOpacity: 0.35 },
      colorExpression: ['match', ['get', 'class'], 'wood', '#27783c', 'scrub', '#87a960', 'grass', '#afcf70', 'crop', '#e4c266', 'snow', '#e9f8ff', '#b7aa90'],
    }],
  }]), rasterTilePreset({
    id: 'mapbox-imagery', provider: 'mapbox', description: 'Satellite and aerial imagery',
    url: () => url('mapbox.satellite/{z}/{x}/{y}@2x.jpg90'),
    tileSize: 512, maxZoom: 22, attribution: ATTRIBUTION, bypassCache: true,
  }), {
    id: 'mapbox-traffic', provider: 'mapbox', description: 'Current traffic congestion',
    attribution: ATTRIBUTION, bypassCache: true, tileZoom: { minZoom: 6, maxZoom: 14 },
    tiles: () => [url('mapbox.mapbox-traffic-v1/{z}/{x}/{y}.mvt')],
    layers: [{
      ...routeDetails('Traffic', 'congestion'), sourceLayer: 'traffic', layerType: 'line', filter: ['in', 'congestion', 'low', 'moderate', 'heavy', 'severe'], style: { width: 3 },
      colorExpression: ['match', ['get', 'congestion'], 'low', '#24964a', 'moderate', '#edac28', 'heavy', '#dc481f', 'severe', '#8e1532', 'transparent'],
    }],
  }];
}
