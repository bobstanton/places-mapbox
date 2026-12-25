import { closeTileBridge } from './TileBridge';
import { App, Plugin } from "obsidian";
import { IPlaceExtensionSettings, IPlacesExtensionHostSettings } from "places-shared/settings";
import { IPlacePluginExtension, IPlacePluginExtensionExports, registerPlaceExtensionLifecycle, settingsOnlyExports, PLACES_EXTENSION_API_VERSION, type ExtensionSettingsGroup } from "places-shared/obsidian/services";
import { configureRequestLogging } from "places-shared/utils";
import { apiKeySettingItem, countrySettingItem, settingsPageStatus, styleDropdownItem } from "places-shared/obsidian/ui";
import "./styles.css";
import MapboxApiService from "./MapboxApiService";
import { MapboxMapBlockProcessor, loadMapbox } from "./MapboxMapBlockProcessor";
import { MapboxElevationService } from "./MapboxElevationService";
import { MapboxRouteOverlayService } from "./MapboxRouteOverlayService";
import { MapboxSnapService } from "./MapboxSnapService";
import { MapboxTerrainDemProvider } from "./MapboxTerrainDemProvider";
import { buildImageAlignment } from "places-shared/obsidian/maplibre";
import { MAPBOX_STYLES, DEFAULT_MAPBOX_STYLE, getMapboxStyleUrl } from "./MapboxStyles";
import { PROVIDER_ICON } from "./provider-icon";
import "mapbox-gl/dist/mapbox-gl.css";
import "places-shared/error-styles.css";
import "places-shared/maplibre-styles.css";
import { createMapboxOverlayPresets } from "places-mapbox/core";

const DEFAULT_SETTINGS: IPlaceExtensionSettings = {
  country: "us",
  defaultStyle: DEFAULT_MAPBOX_STYLE
};

export default class MapboxPlacePluginExtension extends Plugin implements IPlacePluginExtension {
  readonly settingsDefaults = DEFAULT_SETTINGS;
  private mapBlockProcessor: MapboxMapBlockProcessor | null = null;
  // Obsidian 1.13 declares a public Plugin.settings; subclasses narrow its type.
  override settings: IPlaceExtensionSettings = { ...DEFAULT_SETTINGS };

  override onload() {
    registerPlaceExtensionLifecycle(this, PROVIDER_ICON);
  }

  getPlaceExports(app: App, extensionSettings: IPlaceExtensionSettings, mainSettings: IPlacesExtensionHostSettings): IPlacePluginExtensionExports {
    configureRequestLogging(mainSettings.developerMode);
    this.settings = extensionSettings;

    if (!extensionSettings.apiKey) {
      return settingsOnlyExports(this.settingsGroup(extensionSettings));
    }

    this.mapBlockProcessor = new MapboxMapBlockProcessor(app, extensionSettings, mainSettings.units, mainSettings.developerMode);
    const mapBlockProcessor = this.mapBlockProcessor;
    const placesService = new MapboxApiService(extensionSettings);
    const elevationService = new MapboxElevationService(extensionSettings);
    const snap = new MapboxSnapService(extensionSettings);
    const routeOverlayService = new MapboxRouteOverlayService(extensionSettings);
    const imageAlignment = buildImageAlignment(app, "Mapbox", (style) => getMapboxStyleUrl(style || extensionSettings.defaultStyle) ?? getMapboxStyleUrl(DEFAULT_MAPBOX_STYLE)!);

    return {
      apiVersion: PLACES_EXTENSION_API_VERSION,
      providers: [
        {
          name: "mapbox",
          mapDefaults: { style: extensionSettings.defaultStyle },
          styles: MAPBOX_STYLES.map((style) => style.key),
          features: {
            poiDiscovery: true,
            vector: true,
            tileCache: false
          },
          map: mapBlockProcessor,
          imageAlignment: async (source, el, ctx, services) => {
            await loadMapbox(extensionSettings.apiKey);
            await imageAlignment(source, el, ctx, services);
          },
          geocoding: {
            service: placesService,
            icon: PROVIDER_ICON
          },
          elevation: elevationService,
          routeOverlay: routeOverlayService,
          snap,
          trackMatch: snap,
          terrain: new MapboxTerrainDemProvider(extensionSettings)
        }
      ],
      overlayPresets: createMapboxOverlayPresets(() => extensionSettings.apiKey),
      settingsGroup: this.settingsGroup(extensionSettings)
    };
  }

  private settingsGroup(settings: IPlaceExtensionSettings): ExtensionSettingsGroup {
    return {
      heading: "Mapbox",
      ...settingsPageStatus(() => Boolean(settings.apiKey?.trim())),
      reloadOn: ["apiKey", "defaultStyle", "country"],
      items: [
        apiKeySettingItem("Mapbox"),
        countrySettingItem(),
        styleDropdownItem({
          styles: MAPBOX_STYLES.map(style => ({ value: style.key, name: style.name })),
          fallbackStyle: DEFAULT_MAPBOX_STYLE
        }),
      ],
    };
  }

  override onunload() {
    closeTileBridge();
    if (this.mapBlockProcessor) {
      this.mapBlockProcessor.cleanup();
    }
  }
}
