import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";

const file = (path) => new URL(`../${path}`, import.meta.url);
const source = (path) => readFileSync(file(path), "utf8");

test("owner 09/12: the admin login and sidebar show the SFSTORE logo, not an «SF» placeholder", () => {
  for (const path of ["app/admin/login/page.tsx", "components/admin/admin-nav.tsx"]) {
    const code = source(path);
    assert.doesNotMatch(code, />SF</, path);
    assert.match(code, /<AdminBrandMark/, path);
  }
  assert.match(source("components/admin/admin-brand-mark.tsx"), /src="\/logo-sfstore-header\.webp"/);
});

test("owner 09/12: the browser tab shows the SFSTORE emblem as a PNG with no background; the phone home screen keeps the full logo", () => {
  // The tab icon is app/icon.png alone: no favicon.ico with a grey square behind the emblem.
  assert.equal(existsSync(file("app/favicon.ico")), false, "app/favicon.ico");
  for (const [path, size] of [["app/apple-icon.png", 180], ["app/icon.png", 192]]) {
    assert.ok(existsSync(file(path)), path);
    const png = readFileSync(file(path));
    assert.equal(png.readUInt32BE(16), size, `${path} width`);
    assert.equal(png.readUInt32BE(20), size, `${path} height`);
  }
  // Colour type 6 = RGBA: the emblem sits on transparency.
  assert.equal(readFileSync(file("app/icon.png"))[25], 6, "app/icon.png has an alpha channel");
});
