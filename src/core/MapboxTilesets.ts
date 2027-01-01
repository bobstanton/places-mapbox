import { featureDetails, vectorTilePresets, rasterTilePreset, type OverlayPreset } from 'places-shared/overlay';

const ATTRIBUTION = '<a class="mapboxgl-ctrl-logo places-mapbox-overlay-logo" href="https://www.mapbox.com/" aria-label="Mapbox"></a> © <a href="https://www.mapbox.com/about/maps/">Mapbox</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> <a href="https://www.mapbox.com/map-feedback/">Improve this map</a>';

export function createMapboxOverlayPresets(getAccessToken: () => string | undefined): OverlayPreset[] {
  const url = (path: string) => {
    const key = getAccessToken()?.trim();

    if (!key) throw new Error('Mapbox tilesets need the access token in Settings > Places > Mapbox.');

    return `https://api.mapbox.com/v4/${path}?access_token=${encodeURIComponent(key)}`;
  };

  return [...vectorTilePresets({
    provider: 'mapbox', attribution: ATTRIBUTION, bypassCache: true,
    tileJson: () => url('mapbox.mapbox-terrain-v2.json') + '&secure',
  }, [{
    id: 'contours-mapbox',
    description: 'Elevation contours. `index` marks every fifth line and `ele` is the elevation in meters',
    layers: [{ ...featureDetails('Contour', 'ele'), sourceLayer: 'contour', layerType: 'line', style: { color: '#a06a3a', width: 1, opacity: 0.8 } }],
  }, {
    id: 'landcover-mapbox', description: 'Woodland, scrub, grass, crops and snow',
    layers: [{
      ...featureDetails('Land cover', 'class'), sourceLayer: 'landcover', layerType: 'fill', style: { fillOpacity: 0.35 },
      colorExpression: ['match', ['get', 'class'], 'wood', '#27783c', 'scrub', '#87a960', 'grass', '#afcf70', 'crop', '#e4c266', 'snow', '#e9f8ff', '#b7aa90'],
    }],
  }, {
    id: 'hillshade-mapbox', description: 'Shaded relief',
    layers: [{ sourceLayer: 'hillshade', layerType: 'fill', style: { fillOpacity: 0.2 },
      colorExpression: ['match', ['get', 'class'], 'highlight', '#fff', '#182132'] }],
  }]), ...vectorTilePresets({
    provider: 'mapbox', attribution: ATTRIBUTION, bypassCache: true,
    tileJson: () => url('mapbox.mapbox-streets-v8.json') + '&secure',
  }, [
    { id: 'buildings-mapbox', description: 'Building footprints', layers: [{ ...featureDetails('Building'), sourceLayer: 'building', layerType: 'fill', style: { fillColor: '#985849', fillOpacity: 0.38 } }] },
    { id: 'water-mapbox', description: 'Waterways and water bodies', layers: [{ sourceLayer: 'water', layerType: 'fill', style: { fillColor: '#308bd1', fillOpacity: 0.38 } }, { ...featureDetails('Waterway', 'class', 'type'), sourceLayer: 'waterway', layerType: 'line', style: { color: '#308bd1', width: 2 } }] },
    { id: 'roads-mapbox', description: 'Road network', layers: [{ sourceLayer: 'road', layerType: 'line', style: { color: '#b55428', width: 2 } }] },
    { id: 'pois-mapbox', description: 'Points of interest', layers: [{ sourceLayer: 'poi_label', layerType: 'circle', ...featureDetails('Point of interest'), hoverStyle: { circleRadius: 7 }, style: { color: '#7a3ca3', circleRadius: 4, strokeColor: '#fff', strokeWidth: 1 } }] },
    { id: 'parks-mapbox', description: 'Parks', layers: [{ ...featureDetails('Park'), sourceLayer: 'landuse', layerType: 'fill', filter: ['==', 'class', 'park'], style: { fillColor: '#399555', fillOpacity: 0.38 } }] },
    { id: 'peaks-mapbox', description: 'Mountain peaks', layers: [{ sourceLayer: 'natural_label', layerType: 'symbol', filter: ['==', 'maki', 'mountain'], ...featureDetails('Peak', 'elevation_m'), hoverStyle: { textSize: 15 }, symbolPlacement: 'point', textField: 'name', style: { textColor: '#433738', textHaloColor: '#fff', textHaloWidth: 1.5, textSize: 12 } }] },
    { id: 'transit-mapbox', description: 'Public transit stops', layers: [{ sourceLayer: 'transit_stop_label', layerType: 'circle', ...featureDetails('Point of interest'), hoverStyle: { circleRadius: 7 }, style: { color: '#7a3ca3', circleRadius: 4, strokeColor: '#fff', strokeWidth: 1 } }] }
  ]), {
    id: 'bathymetry-mapbox', provider: 'mapbox', description: 'Ocean depth bands', attribution: ATTRIBUTION, bypassCache: true,
    tileJson: () => url('mapbox.mapbox-bathymetry-v2.json') + '&secure',
    layers: [{ ...featureDetails('Ocean depth', 'min_depth'), sourceLayer: 'depth', layerType: 'fill', style: { fillOpacity: 0.55 },
      colorExpression: ['interpolate', ['linear'], ['get', 'min_depth'], 0, '#8edce5', 1000, '#398dcd', 6000, '#102761'] }],
  }, {
    id: 'countries-mapbox', provider: 'mapbox', description: 'Country boundaries', attribution: ATTRIBUTION, bypassCache: true,
    tileJson: () => url('mapbox.country-boundaries-v1.json') + '&secure',
    layers: [{ sourceLayer: 'country_boundaries', layerType: 'line', style: { color: '#804494', width: 2 } }],
  }, rasterTilePreset({
    id: 'naip-mapbox', provider: 'mapbox', description: 'US aerial imagery',
    tileJson: () => url('mapbox.naip.json') + '&secure', attribution: ATTRIBUTION + ' · USDA NAIP', bypassCache: true, tileSize: 256,
  }), rasterTilePreset({
    id: 'imagery-mapbox', provider: 'mapbox', description: 'Satellite and aerial imagery',
    url: () => url('mapbox.satellite/{z}/{x}/{y}@2x.jpg90'),
    tileJson: () => url('mapbox.satellite.json') + '&secure',
    tileSize: 512, attribution: ATTRIBUTION, bypassCache: true,
  }), {
    id: 'traffic-mapbox', provider: 'mapbox', description: 'Current traffic congestion',
    attribution: ATTRIBUTION, bypassCache: true,
    tileJson: () => url('mapbox.mapbox-traffic-v1.json') + '&secure',
    layers: [{
      ...featureDetails('Traffic', 'congestion', 'class', 'structure'), hoverStyle: { width: 5, color: '#0085ff' }, sourceLayer: 'traffic', layerType: 'line', filter: ['in', 'congestion', 'low', 'moderate', 'heavy', 'severe'], style: { width: 3 },
      colorExpression: ['match', ['get', 'congestion'], 'low', '#24964a', 'moderate', '#edac28', 'heavy', '#dc481f', 'severe', '#8e1532', 'transparent'],
    }],
  }];
}
