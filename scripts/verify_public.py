"""Inspect source and release archives without printing potentially secret values."""
from pathlib import Path
import base64
import fnmatch
import hashlib
import importlib.util
import json
import re
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("release_build", ROOT / "build.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)

SENSITIVE_NAMES = (
    ".env", ".env.*", "*.pem", "*.key", "*.p12", "*.pfx", "*.sqlite*", "*.db",
    "*.log", "cookies*.json", "session*.json", "logins.json", "prefs.js",
    "*.pdf", "*.docx", "*.png", "*.jpg", "*.jpeg", "*.crx",
)
PATTERNS = {
    "private key": re.compile(rb"-----BEGIN " + rb"(?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"),
    "OpenAI-style credential": re.compile(rb"\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}"),
    "GitHub credential": re.compile(rb"\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{30,})"),
    "AWS access key": re.compile(rb"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"),
    "JWT-like credential": re.compile(rb"\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}"),
    "private absolute path": re.compile(rb"/(?:Users|home)/[^\s\"']+|/var/" + rb"folders/[^\s\"']+"),
    "credential in URL": re.compile(rb"https?://[^\s/:]+:[^\s/@]+@"),
}


def inspect(name, data):
    if any(fnmatch.fnmatch(Path(name).name.lower(), pattern) for pattern in SENSITIVE_NAMES):
        raise ValueError(f"Sensitive file type: {name}")
    for label, pattern in PATTERNS.items():
        if pattern.search(data):
            raise ValueError(f"Potential {label} in {name}; value redacted")


count = 0
for path in ROOT.rglob("*"):
    relative = path.relative_to(ROOT)
    if any(part in {".git", "dist", "__pycache__"} for part in relative.parts):
        continue
    if path.is_symlink():
        raise ValueError(f"Unexpected symlink: {relative}")
    if path.is_file():
        inspect(str(relative), path.read_bytes())
        count += 1

manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
chrome = json.loads((ROOT / "chrome-bridge/manifest.json").read_text(encoding="utf-8"))
public_der = base64.b64decode(chrome["key"], validate=True)
result = subprocess.run(["openssl", "pkey", "-pubin", "-inform", "DER", "-noout"],
                        input=public_der, capture_output=True)
if result.returncode:
    raise ValueError("Chrome manifest key is not a valid public key")
extension_id = "".join(chr(ord("a") + int(n, 16)) for n in hashlib.sha256(public_der).hexdigest()[:32])
configured_id = re.search(r'"extensionID"\s*:\s*"([a-p]{32})"',
                          (ROOT / "content/bridge-config.js").read_text(encoding="utf-8"))
assert configured_id and configured_id[1] == extension_id, "Chrome extension ID mismatch"
assert chrome["permissions"] == ["cookies"]
assert set(chrome["host_permissions"]) == {"https://*.chatgpt.com/*", "https://*.claude.ai/*", "https://*.perplexity.ai/*", "http://127.0.0.1/*"}
assert chrome["externally_connectable"]["matches"] == ["http://127.0.0.1/*"]

expected = {
    f"zotero-ai-sidebar-{manifest['version']}.xpi": set(build.RUNTIME_FILES),
    f"chrome-bridge-{chrome['version']}.zip": {"chrome-bridge/" + n for n in build.BRIDGE_FILES + ["LICENSE"]},
}
for filename, entries in expected.items():
    with zipfile.ZipFile(ROOT / "dist" / filename) as package:
        assert set(package.namelist()) == entries, f"Unexpected archive contents: {filename}"
        assert len(package.namelist()) == len(entries), "Duplicate ZIP member"
        for name in package.namelist():
            inspect(f"{filename}:{name}", package.read(name))
            assert package.getinfo(name).date_time == (1980, 1, 1, 0, 0, 0)

for line in (ROOT / "dist/SHA256SUMS").read_text(encoding="utf-8").splitlines():
    digest, filename = line.split("  ", 1)
    assert filename in expected and hashlib.sha256((ROOT / "dist" / filename).read_bytes()).hexdigest() == digest

updates_path = ROOT / "updates.json"
if updates_path.exists():
    assert updates_path.read_bytes() == (ROOT / "dist/updates.json").read_bytes(), "Rebuild root updates.json before publishing"
print(f"PASS: {count} source files and both release archives inspected; public key/ID, permissions and hashes verified.")
