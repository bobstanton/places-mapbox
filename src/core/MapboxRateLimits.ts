import { ProviderRateLimitTracker } from "places-shared/services";

export const mapboxRateLimits = new ProviderRateLimitTracker(0, "mapbox");
