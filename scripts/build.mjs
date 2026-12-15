import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const baseManifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
const [target = "all", version = baseManifest.version, ...extraArgs] = process.argv.slice(2);

if (!["all", "chrome", "zen"].includes(target) || !/^\d+\.\d+\.\d+$/.test(version) || extraArgs.length) {
    console.error("Usage: node scripts/build.mjs [all|chrome|zen] [major.minor.patch]");
    process.exit(1);
}

const dist = join(root, "dist");
for (const browser of target === "all" ? ["chrome", "zen"] : [target]) {
    const manifest = { ...baseManifest, version };
    if (browser === "zen") {
        manifest.browser_specific_settings = {
            gecko: {
                id: "jira-smart-copy@bubalekh.github.io",
                strict_min_version: "127.0",
                data_collection_permissions: { required: ["none"] }
            }
        };
    }

    const output = join(dist, browser);
    rmSync(output, { recursive: true, force: true });
    mkdirSync(output, { recursive: true });
    for (const dir of ["src", "assets"]) {
        cpSync(join(root, dir), join(output, dir), {
            recursive: true,
            filter: path => !path.endsWith("/.DS_Store")
        });
    }
    writeFileSync(join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

    const suffix = browser === "zen" ? "-zen" : "";
    const archive = `jira-smart-copy${suffix}-v${version}.zip`;
    const archivePath = join(dist, archive);
    rmSync(archivePath, { force: true });
    execFileSync("zip", ["-qr", archivePath, "manifest.json", "src", "assets"], { cwd: output });
    console.log(`Built dist/${browser}/ and dist/${archive}`);
}
