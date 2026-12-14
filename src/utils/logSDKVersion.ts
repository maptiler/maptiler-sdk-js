import { getVersion } from "..";
import { getLogLevel } from "./Logger";

export function logSDKVersion() {
  if (getLogLevel() === "silent") return;

  const purpleCSS = "color: #3A1888; background: white; padding: 5px 0; font-weight: bold;";
  const yellowCSS = "color: #FBC935; background: white; padding: 5px; font-weight: bold;";
  const redCSS = "color: #F1175D; background: white; padding: 5px 0; font-weight: bold;";
  const blackCSS = "color: #333; background: white; padding: 5px 0; font-weight: bold;";

  // not logged with the `Logger`: its prefix would break the `%c` styling
  // eslint-disable-next-line no-console
  console.info(
    `%c❖%c❖%c❖ %cMapTiler SDK JS v${getVersion()} %c❖%c❖%c❖`,
    yellowCSS + "padding-right: 0;",
    purpleCSS,
    redCSS,
    blackCSS,
    redCSS,
    purpleCSS,
    yellowCSS + "padding-left: 0;",
  );
}
