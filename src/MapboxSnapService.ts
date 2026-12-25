import { aggregateTraceEdges, sampleTrace, type ITrackMatchService, type TrackMatchOptions, type TraceEdge } from 'places-shared/services';
import { shape, arrayOf, optional, isText, isFiniteNumber } from "places-shared/utils";
import { loggedRequestUrl as requestUrl } from "places-shared/utils";
import { Coordinate } from "places-shared/geo";
import type { SnapPoint } from "places-shared/services";
import { IPlaceExtensionSettings } from "places-shared/settings";
import { responseJson, isPosition, ISnapService, SnapRequest, SnapResult, SnappedPoint, executeRateLimited, formatProviderApiError, formatProviderResponseShapeError, mapTravelMode, toSnappedPoint, type SnapOptionSupport, shouldSendTimestamps, toMatchedGeometry } from "places-shared/services";

const MAPBOX_MATCHING_PROFILES = { walk: "walking", bike: "cycling", drive: "driving" } as const;

import { mapboxRateLimits } from "./MapboxRateLimits";

const tracepoint = shape({ location: optional(isPosition) });
const step = shape({ name: optional(isText), distance: isFiniteNumber, geometry: shape({ coordinates: arrayOf(isPosition) }) });
const matchedResponse = shape({
  tracepoints: optional(arrayOf((v): v is null | { location?: number[] } => v === null || tracepoint(v))),
  matchings: optional(arrayOf(shape({ legs: optional(arrayOf(shape({ steps: optional(arrayOf(step)) }))), geometry: optional(shape({ coordinates: optional(arrayOf(isPosition)) })) }))),
});

export class MapboxSnapService implements ISnapService, ITrackMatchService {
  readonly providerId = 'mapbox';
  readonly displayName = 'Mapbox';

  isAvailable(): boolean { return Boolean(this.extensionSettings.apiKey); }

  constructor(private extensionSettings: IPlaceExtensionSettings) {}

  getProviderName(): string {
    return "mapbox";
  }

  getOptionSupport(): SnapOptionSupport {
    return { timestamps: true, tidy: true, exclude: true };
  }

  async snapPoints(request: SnapRequest): Promise<SnapResult> {
    const snapped: SnappedPoint[] = [];
    const geometry: Coordinate[] = [];
    const batchSize = 100; // Map Matching API coordinate limit per request

    for (let i = 0; i < request.points.length; i += batchSize) {
      const batch = request.points.slice(i, i + batchSize);
      const result = await this.snapBatch(batch, request);

      snapped.push(...result.points);
      // Batches are consecutive stretches of one track, and their matched
      // geometries concatenate into a single path.
      if (result.geometry) geometry.push(...result.geometry);
    }

    return { points: snapped, geometry: geometry.length > 0 ? geometry : undefined };
  }

  private async match(batch: SnapPoint[], request: SnapRequest, withSteps = false) {
    const coordinates = batch.map((point) => `${point.longitude},${point.latitude}`).join(";");
    const params = new URLSearchParams({
      access_token: this.extensionSettings.apiKey,
      geometries: "geojson",
      overview: "false",
      steps: String(withSteps),
    });

    if (request.radiusMeters !== undefined) {
      params.set("radiuses", batch.map(() => String(request.radiusMeters)).join(";"));
    }

    // Unix seconds, one per coordinate. Elapsed time between fixes is what
    // stops the matcher jumping to a parallel way it could not have reached.
    const times = batch.map((point) => point.time);

    if (shouldSendTimestamps(request) && times.every((time): time is Date => time instanceof Date)) {
      params.set("timestamps", times.map((time) => String(Math.round(time.getTime() / 1000))).join(";"));
    }

    if (request.tidy) params.set("tidy", "true");
    if (request.exclude?.length) params.set("exclude", request.exclude.join(","));

    const response = await executeRateLimited(mapboxRateLimits, "snap", () => requestUrl({
      url: `https://api.mapbox.com/matching/v5/mapbox/${mapTravelMode(request.mode, MAPBOX_MATCHING_PROFILES)}/${coordinates}?${String(params)}`,
      throw: false,
    }));

    if (response.status >= 400) {
      throw new Error(formatProviderApiError({
        provider: "Mapbox",
        operation: "map matching",
        status: response.status,
        json: response.json,
        text: response.text,
        requestSummary: `${request.mode}, ${batch.length} points${request.radiusMeters !== undefined ? `, radius ${request.radiusMeters}m` : ""}`,
      }));
    }

    // Map Matching answers a refused match with HTTP 200 and a non-Ok `code`
    // plus a `message`.
    const { tracepoints, matchings } = responseJson(response, matchedResponse);

    return { tracepoints, matchings, response };
  }

  async matchTrack(points: Coordinate[], options: TrackMatchOptions) {
    if (points.length < 2) return aggregateTraceEdges([], this.providerId);
    const mode = options.costing === 'auto' ? 'drive' : options.costing === 'bicycle' ? 'bike' : 'walk';
    const batch = sampleTrace(points, 100);
    const { matchings } = await this.match(batch, { points: batch, mode, units: "metric" }, true);
    const edges: TraceEdge[] = [];
    const shape: Coordinate[] = [];

    for (const matching of matchings ?? []) {
      for (const leg of matching.legs ?? []) {
        for (const item of leg.steps ?? []) {
          if (!item.distance) continue;
          const line = toMatchedGeometry(item.geometry.coordinates) ?? [];
          const beginShapeIndex = shape.length;

          shape.push(...line);
          edges.push({ names: item.name ? [item.name] : [], lengthKm: item.distance / 1000, beginShapeIndex, endShapeIndex: shape.length - 1 });
        }
      }
    }
    return aggregateTraceEdges(edges, this.providerId, shape.length, shape);
  }

  private async snapBatch(batch: SnapPoint[], request: SnapRequest): Promise<SnapResult> {
    const { tracepoints, matchings, response } = await this.match(batch, request);

    if (!Array.isArray(tracepoints) || tracepoints.length !== batch.length) {
      throw new Error(formatProviderResponseShapeError({
        provider: "Mapbox",
        operation: "map matching",
        expected: "tracepoints",
        expectedCount: batch.length,
        receivedCount: Array.isArray(tracepoints) ? tracepoints.length : 0,
        json: response.json,
        text: response.text,
        requestSummary: `${request.mode}, ${batch.length} points`,
      }));
    }


    return {
      points: tracepoints.map((tracepoint, index) => toSnappedPoint(tracepoint?.location, batch[index])),
      geometry: toMatchedGeometry(matchings?.[0]?.geometry?.coordinates),
    };
  }
}
