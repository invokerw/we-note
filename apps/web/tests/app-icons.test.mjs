import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

const asset = path => readFileSync(new URL(`../../client/src-tauri/${path}`, import.meta.url));
const alternates = ["red", "orange", "yellow", "green", "cyan", "blue", "purple"];
const icons = [...alternates, "rainbow"];

test("desktop installers and native previews use the new rainbow artwork", () => {
  const source = asset("icons/icon.svg").toString();
  assert.match(source, /linearGradient id="rainbow"/);
  assert.match(source, /fill="url\(#rainbow\)"/);
  assert.match(source, /fill="white"/);
  assert.equal(asset("icons/icon.icns").toString("ascii", 0, 4), "icns");
  assert.equal(asset("icons/icon.ico").readUInt16LE(2), 1);
  const previews = icons.map(id => {
    const png = asset(`icons/variants/mipmap-xxxhdpi/ic_note_${id}.png`);
    assert.equal(png.readUInt32BE(16), 256);
    assert.equal(png.readUInt32BE(20), 256);
    return png.toString("base64");
  });
  assert.equal(new Set(previews).size, icons.length);
});

test("Android starts with a single rainbow launcher and keeps all eight launch targets", () => {
  const manifest = asset("gen/android/app/src/main/AndroidManifest.xml").toString();
  assert.match(manifest, /<application\s[^>]*android:icon="@mipmap\/ic_note_rainbow"/);
  // Disabling an alias must not destroy the active editor task.
  assert.match(manifest, /<activity\s+android:name="\.LauncherActivity"[^>]+android:taskAffinity=""/);
  const aliases = manifest.match(/<activity-alias\b[\s\S]*?<\/activity-alias>/g) ?? [];
  assert.equal(aliases.length, icons.length);
  assert.equal(manifest.match(/android.intent.category.LAUNCHER/g)?.length, icons.length);
  for (const id of icons) {
    const entry = aliases.find(alias => alias.includes(`.launcher.${id}"`));
    assert.ok(entry, id);
    assert.ok(entry.includes(`android:enabled="${id === "rainbow"}"`));
    assert.ok(entry.includes(`android:icon="@mipmap/ic_note_${id}"`));
    assert.match(entry, /android:targetActivity="\.LauncherActivity"/);
    assert.match(entry, /android.intent.category.LAUNCHER/);
    assert.match(entry, /android.intent.category.LEANBACK_LAUNCHER/);
  }
});

test("iOS packages seven alternate icons and eight distinct opaque app assets", () => {
  const project = asset("gen/apple/wenote-desktop.xcodeproj/project.pbxproj").toString();
  const settings = project.match(/ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = [^;]+;/g) ?? [];
  assert.equal(settings.length, 2);
  for (const config of [...settings, asset("gen/apple/project.yml").toString()]) {
    assert.ok(config.includes(alternates.join(" ")));
  }
  const images = icons.map(id => {
    const folder = `gen/apple/Assets.xcassets/${id === "rainbow" ? "AppIcon" : id}.appiconset`;
    const {images} = JSON.parse(asset(`${folder}/Contents.json`));
    const png = asset(`${folder}/${images[0].filename}`);
    assert.equal(png.readUInt32BE(16), 1024);
    assert.equal(png.readUInt32BE(20), 1024);
    assert.equal(png[25], 2, "RGB without alpha");
    return png.toString("base64");
  });
  assert.equal(new Set(images).size, icons.length);
});
