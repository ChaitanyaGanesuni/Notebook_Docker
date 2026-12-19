import { Config } from "@remotion/cli/config";
import fs from "node:fs";

Config.setEntryPoint("src/index.ts");
Config.setVideoImageFormat("png"); // png keeps output in true yuv420p (jpeg frames yield full-range yuvj420p)
Config.setOverwriteOutput(true);
Config.setConcurrency(4);
// Use the pre-installed headless shell when present (no download needed); otherwise Remotion fetches its own.
const shell = "/opt/pw-browsers/chromium_headless_shell";
if (fs.existsSync(shell)) Config.setBrowserExecutable(shell);
