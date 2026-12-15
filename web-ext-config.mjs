// web-ext configuration (lint / run / build) — source = extension/
import { existsSync } from "node:fs";

/**
 * Le Firefox de `npm start`. Sous Windows, web-ext le cherche dans
 * « Program Files (x86) » ; un Firefox 64 bits est dans « Program Files ».
 * WEB_EXT_FIREFOX ou `npm start -- --firefox <chemin>` passent devant.
 */
const FIREFOX_WINDOWS = "C:\\Program Files\\Mozilla Firefox\\firefox.exe";
const firefox =
  process.env.WEB_EXT_FIREFOX ??
  (process.platform === "win32" && existsSync(FIREFOX_WINDOWS) ? FIREFOX_WINDOWS : undefined);

export default {
  sourceDir: "extension",
  ...(firefox && { run: { firefox } }),
  build: {
    overwriteDest: true,
    filename: "mister-gamemasters-notifs-{version}.zip",
  },
};
