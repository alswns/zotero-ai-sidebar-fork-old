"""Build release assets from an explicit, reproducible source allowlist."""
from pathlib import Path
import hashlib
import json
import re
import zipfile

ROOT = Path(__file__).resolve().parent
RUNTIME_FILES = [
    "manifest.json", "bootstrap.js", "LICENSE",
    "content/i18n.js", "content/sites.js", "content/shortcut.js", "content/preferences.js", "content/prefs.xhtml",
    "content/core.js", "content/bridge-config.js", "content/bridge-policy.js",
    "content/chrome-bridge.js", "content/sidebar.js",
    "content/ComposeChild.sys.mjs", "content/ComposeParent.sys.mjs", "content/icon.svg",
]
BRIDGE_FILES = ["manifest.json", "background.js", "README.md"]
REPOSITORY = "https://github.com/alswns/zotero-ai-sidebar"


def archive(target, entries):
    with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_STORED) as package:
        for name, path in sorted(entries):
            if path.is_symlink() or not path.resolve().is_relative_to(ROOT):
                raise ValueError("Build input must be a regular file inside the project")
            info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            package.writestr(info, path.read_bytes())


def main():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("Expected a three-component release version")
    bridge = json.loads((ROOT / "chrome-bridge/manifest.json").read_text(encoding="utf-8"))
    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    xpi = output / f"zotero-ai-sidebar-{version}.xpi"
    chrome_zip = output / f"chrome-bridge-{bridge['version']}.zip"
    archive(xpi, [(name, ROOT / name) for name in RUNTIME_FILES])
    archive(chrome_zip, [("chrome-bridge/" + name, ROOT / "chrome-bridge" / name)
                         for name in BRIDGE_FILES] + [("chrome-bridge/LICENSE", ROOT / "LICENSE")])
    digests = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in (xpi, chrome_zip)}
    (output / "SHA256SUMS").write_text(
        "".join(f"{digest}  {name}\n" for name, digest in digests.items()), encoding="utf-8")
    app = manifest["applications"]["zotero"]
    updates = {"addons": {app["id"]: {"updates": [{
        "version": version,
        "update_link": f"{REPOSITORY}/releases/download/v{version}/{xpi.name}",
        "update_hash": "sha256:" + digests[xpi.name],
        "applications": {"zotero": {k: app[k] for k in ("strict_min_version", "strict_max_version")}},
    }]}}}
    (output / "updates.json").write_text(json.dumps(updates, indent=2) + "\n", encoding="utf-8")
    for name, digest in digests.items():
        print(f"{name}  SHA256 {digest}")


if __name__ == "__main__":
    main()
