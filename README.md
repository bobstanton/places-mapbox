# Places - Mapbox

Map provider for [Places](https://community.obsidian.md/plugins/places) using [Mapbox](https://www.mapbox.com/), with vector maps, POI search, elevation replacement, 3D terrain, directions, isochrones, and track snapping.

This is not a stand-alone plugin, to use, install along side [Places](https://community.obsidian.md/plugins/places).

See the [sandbox](https://sandbox.places.md/) for interactive examples, configuration options, and usage details.

## Network requests

Mapbox requires a Mapbox account and a public access token. [Usage charges](https://www.mapbox.com/pricing) may apply. The Mapbox SDK sends authentication and usage requests for map loads and billing. Places disables optional GL performance metrics and style diagnostics. See the [Mapbox privacy policy](https://www.mapbox.com/legal/privacy). Search queries, coordinates and route requests go to Mapbox when you use those features.

| Area                 | Request                                                      |
| -------------------- | ------------------------------------------------------------ |
| Map tiles and styles | Loads the selected map style, its glyphs, sprites, and tiles |
| Remote PMTiles       | Reads metadata and tile ranges from the specified URL        |
| POI search           | Resolves a search term to place suggestions and coordinates  |
| Directions           | Builds a route between the waypoints in a block              |
| Isochrones           | Builds reachability polygons around a center point           |
| Track snapping       | Aligns a recorded track to the road or path network          |
| Elevation            | Reads elevation for a coordinate                             |
| 3D terrain           | Loads terrain DEM tiles for 3D relief                        |

[Search Box results](https://docs.mapbox.com/api/search/search-box/#search-box-api-restrictions-and-limits) are for temporary use by default. Only save results to notes if your agreement with Mapbox permits storage.

## Background tasks

None.

## Dependencies

| Library                                                       | Purpose                                        |
| ------------------------------------------------------------- | ---------------------------------------------- |
| [mapbox-gl](https://github.com/mapbox/mapbox-gl-js)           | Renders the map surface                        |
| [@mapbox/search-js-core](https://github.com/mapbox/search-js) | POI and address search                         |
| [places-shared](https://github.com/bobstanton/places-shared)  | Shared map, overlay, routing, and utility code |
