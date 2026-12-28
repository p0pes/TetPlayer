import { useEffect, useState } from "react";
import { SettingsService, UiDensity } from "../services/settings";

export function useUiDensity(): UiDensity {
  const [density, setDensity] = useState<UiDensity>(() => {
    const val = SettingsService.getSetting("uiDensity");
    return val === "compact" || val === "comfortable" ? val : "default";
  });

  useEffect(() => {
    return SettingsService.subscribe((settings, key) => {
      if (!key || key === "uiDensity") {
        const next =
          settings.uiDensity === "compact" || settings.uiDensity === "comfortable"
            ? settings.uiDensity
            : "default";
        setDensity(next);
      }
    });
  }, []);

  return density;
}
