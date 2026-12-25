import { loggedRequestUrl as requestUrl } from "places-shared/utils";
import { Meters, meters } from "places-shared/units";
import { Coordinate, DEG_TO_RAD } from "places-shared/geo";
import { IPlaceExtensionSettings } from "places-shared/settings";
import { ElevationServiceBase, formatProviderApiError } from "places-shared/services";

interface TerrainTileGroup {
  x: number;
  y: number;
  points: { lat: number; lng: number; originalIndex: number }[];
}

export class MapboxElevationService extends ElevationServiceBase {
  constructor(extensionSettings: IPlaceExtensionSettings) {
    super(extensionSettings);
  }

  protected async getElevationForPoints(coordinates: Coordinate[]): Promise<Meters[]> {
    if (coordinates.length === 0) {
      return [];
    }

    const zoom = 13;
    const elevations: Meters[] = new Array<Meters>(coordinates.length);

    await Promise.all(Array.from(this.groupCoordinatesByTile(coordinates, zoom), async ({ x, y, points }) => {
      const tileData = await this.downloadTerrainTile(zoom, x, y);

      for (const point of points) {
        const elevation = this.extractElevationFromTile(tileData, point.lat, point.lng, zoom, x, y);

        elevations[point.originalIndex] = meters(elevation);
      }
    }));

    return elevations;
  }

  private async downloadTerrainTile(z: number, x: number, y: number): Promise<ImageData> {
    const url = `https://api.mapbox.com/v4/mapbox.mapbox-terrain-dem-v1/${z}/${x}/${y}@2x.pngraw?access_token=${this.extensionSettings.apiKey}`;

    const response = await requestUrl({ url });

    if (response.status >= 400) {
      throw new Error(formatProviderApiError({ provider: "Mapbox", operation: "terrain tile", status: response.status, text: response.text }));
    }

    const blob = new Blob([response.arrayBuffer], { type: 'image/png' });

    return this.blobToImageData(blob);
  }

  private async blobToImageData(blob: Blob): Promise<ImageData> {
    return new Promise((resolve, reject) => {
      const img = new Image();

      img.onload = () => {
        const canvas = createEl('canvas');

        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          reject(new Error('Failed to get canvas context'));

          return;
        }

        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, img.width, img.height);

        resolve(imageData);
      };

      img.onerror = reject;
      img.src = URL.createObjectURL(blob);
    });
  }

  private extractElevationFromTile(tileData: ImageData, lat: number, lng: number, z: number, tileX: number, tileY: number): number {
    const n = Math.pow(2, z);

    const latRad = lat * DEG_TO_RAD;
    const xTilePos = ((lng + 180) / 360) * n - tileX;
    const yTilePos = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n - tileY;

    const pixelX = Math.floor(xTilePos * tileData.width);
    const pixelY = Math.floor(yTilePos * tileData.height);

    if (pixelX < 0 || pixelX >= tileData.width || pixelY < 0 || pixelY >= tileData.height) {
      return 0;
    }

    const index = (pixelY * tileData.width + pixelX) * 4;
    const r = tileData.data[index];
    const g = tileData.data[index + 1];
    const b = tileData.data[index + 2];

    const elevation = -10000 + ((r * 256 * 256 + g * 256 + b) * 0.1);

    return elevation;
  }

  private groupCoordinatesByTile(coordinates: Coordinate[], zoom: number): Iterable<TerrainTileGroup> {
    const tileGroups = new Map<string, TerrainTileGroup>();

    coordinates.forEach((coord, index) => {
      const lat = coord.latitude;
      const lng = coord.longitude;
      const { x, y } = this.latLngToTile(lat, lng, zoom);
      const tileKey = `${x},${y}`;
      let group = tileGroups.get(tileKey);

      if (!group) {
        group = { x, y, points: [] };
        tileGroups.set(tileKey, group);
      }

      group.points.push({ lat, lng, originalIndex: index });
    });

    return tileGroups.values();
  }

  private latLngToTile(lat: number, lng: number, zoom: number): {x: number, y: number} {
    const n = Math.pow(2, zoom);
    const latRad = lat * DEG_TO_RAD;
    const x = Math.floor(((lng + 180) / 360) * n);
    const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);

    return { x, y };
  }

  getProviderName(): string {
    return "mapbox";
  }

  protected override getProviderDisplayName(): string {
    return "Mapbox";
  }
}
