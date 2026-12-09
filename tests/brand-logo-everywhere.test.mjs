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

test("owner 09/12: the browser tab and phone home screen use the SFSTORE logo, not the Vercel triangle", () => {
  const favicon = readFileSync(file("app/favicon.ico"));
  assert.equal(favicon.readUInt16LE(2), 1, "ICO");
  // Every size inside the .ico is a PNG made from the logo (the create-next-app one holds BMP frames).
  const count = favicon.readUInt16LE(4);
  assert.ok(count >= 3);
  for (let index = 0; index < count; index++) {
    const offset = favicon.readUInt32LE(6 + index * 16 + 12);
    assert.equal(favicon.readUInt32BE(offset), 0x89504e47, `frame ${index} is PNG`);
  }
  for (const [path, size] of [["app/apple-icon.png", 180], ["app/icon.png", 192]]) {
    assert.ok(existsSync(file(path)), path);
    const png = readFileSync(file(path));
    assert.equal(png.readUInt32BE(16), size, `${path} width`);
    assert.equal(png.readUInt32BE(20), size, `${path} height`);
  }
});
