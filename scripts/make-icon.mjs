// Renders src/app/icon.svg into a Windows .ico (PNG entries) for the desktop shortcut and the favicon.
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";

const SIZES = [16, 24, 32, 48, 64, 128, 256];
const svg = readFileSync("src/app/icon.svg", "utf8");
const browser = await chromium.launch();
const page = await browser.newPage();
const images = [];
for (const size of SIZES) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  images.push(await page.screenshot({ omitBackground: true }));
}
await browser.close();

const header = Buffer.alloc(6 + 16 * SIZES.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(SIZES.length, 4);
let offset = header.length;
SIZES.forEach((size, i) => {
  const at = 6 + 16 * i;
  header.writeUInt8(size % 256, at);
  header.writeUInt8(size % 256, at + 1);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(images[i].length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += images[i].length;
});
const ico = Buffer.concat([header, ...images]);
writeFileSync("launcher/supply-signal.ico", ico);
writeFileSync("src/app/favicon.ico", ico);
writeFileSync("launcher/supply-signal.png", images.at(-1));
console.log(`icon written (${ico.length} bytes)`);
