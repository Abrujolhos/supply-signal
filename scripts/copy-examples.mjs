// The app serves the example sets, so they are copied next to it before a build.
import { cpSync } from "node:fs";

cpSync("examples", "public/examples", { recursive: true });
