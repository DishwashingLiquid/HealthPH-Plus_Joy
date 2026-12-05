"""Package or fetch the three inference bundles without putting weights in Git."""

import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import tempfile
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parents[1]
ARTIFACTS = {
    "language": {
        "service": "language-detection-service", "directory": "models", "max_mib": 192,
        "required": ("lid.176.bin",),
    },
    "disease": {
        "service": "disease-detection-service", "directory": "model", "max_mib": 128,
        "required": (
            "best_model/config.json", "best_model/model.safetensors",
            "best_model/tokenizer.json", "best_model/tokenizer_config.json",
            "label_order.json", "thresholds.json",
        ),
    },
    "sentiment": {
        "service": "sentiment-analysis-service", "directory": "model", "max_mib": 1024,
        "required": (
            "best_model/config.json", "best_model/model.safetensors",
            "best_model/tokenizer.json", "best_model/tokenizer_config.json",
            "run_config.json", "label_mapping.json", "threshold.json",
        ),
    },
}


def file_sha256(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def package(output):
    output = Path(output).expanduser().resolve()
    plans = []
    for name, spec in ARTIFACTS.items():
        directory = ROOT / "services" / spec["service"] / spec["directory"]
        files = {directory / path for path in spec["required"]}
        # Keep optional tokenizer files and ELECTRA's complete fingerprint stable.
        if (directory / "best_model").is_dir():
            files.update(p for p in (directory / "best_model").rglob("*")
                         if p.is_file() and not any(part.startswith(".") for part in p.relative_to(directory).parts))
        for path in files:
            if not path.is_file():
                raise ValueError(f"Missing {name} artifact: {path.name}")
        archive = output / f"healthph-{name}-artifacts.zip"
        if archive.exists():
            raise ValueError(f"Archive already exists: {archive}")
        plans.append((name, directory, sorted(files), archive))
    output.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for name, directory, files, archive in plans:
        with ZipFile(archive, "x", ZIP_DEFLATED) as bundle:
            for path in files:
                bundle.write(path, (Path(directory.name) / path.relative_to(directory)).as_posix())
        manifest[name] = {
            "filename": archive.name, "sha256": file_sha256(archive),
            "archive_bytes": archive.stat().st_size,
        }
        print(f"{name}: {archive.name} ({archive.stat().st_size / 2**20:.1f} MiB)", flush=True)
        print(f"HEALTHPH_{name.upper()}_ARTIFACT_SHA256={manifest[name]['sha256']}", flush=True)
    (output / "artifacts.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


class ArtifactRedirectHandler(HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, message, headers, newurl):
        if urlsplit(newurl).scheme != "https":
            raise ValueError("Artifact redirects must use HTTPS")
        redirected = super().redirect_request(request, fp, code, message, headers, newurl)
        if redirected is not None and urlsplit(request.full_url).netloc != urlsplit(newurl).netloc:
            redirected.remove_header("Authorization")
        return redirected


def download(url, expected_sha256, destination, max_bytes, token=None):
    parsed = urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password or parsed.fragment:
        raise ValueError("Artifact URLs must be HTTPS download URLs without embedded credentials")
    headers = {"Accept": "application/octet-stream", "User-Agent": "HealthPH-artifact-download"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    opener = build_opener(ArtifactRedirectHandler())
    digest, size = hashlib.sha256(), 0
    with opener.open(Request(url, headers=headers), timeout=60) as response, Path(destination).open("xb") as output:
        for block in iter(lambda: response.read(1024 * 1024), b""):
            size += len(block)
            if size > max_bytes:
                raise ValueError("Artifact archive exceeds its size limit")
            digest.update(block)
            output.write(block)
    if digest.hexdigest() != expected_sha256:
        raise ValueError("Artifact SHA256 mismatch; deployment stopped")


def extract(archive, destination, spec):
    """Extract into staging first; never partially replace an installed bundle."""
    destination = Path(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".healthph-artifact-", dir=destination.parent) as temporary:
        staging = Path(temporary)
        with ZipFile(archive) as bundle:
            entries = [entry for entry in bundle.infolist() if not entry.is_dir()]
            names = set()
            total = 0
            for entry in entries:
                path = PurePosixPath(entry.filename)
                key = entry.filename.casefold()
                if (path.is_absolute() or ".." in path.parts or "\\" in entry.filename
                        or not path.parts or path.parts[0] != spec["directory"]
                        or key in names or stat.S_ISLNK(entry.external_attr >> 16)):
                    raise ValueError("Invalid artifact archive path or duplicate entry")
                names.add(key)
                total += entry.file_size
            if len(entries) > 128 or total > spec["max_mib"] * 2**20:
                raise ValueError("Artifact bundle exceeds its extraction limit")
            required = {f"{spec['directory']}/{name}" for name in spec["required"]}
            if not required.issubset({entry.filename for entry in entries}):
                raise ValueError("Artifact bundle is missing required inference files")
            for entry in entries:
                target = staging / entry.filename
                target.parent.mkdir(parents=True, exist_ok=True)
                with bundle.open(entry) as source, target.open("xb") as output:
                    shutil.copyfileobj(source, output, length=1024 * 1024)
        replacement = staging / spec["directory"]
        backup = staging / "previous"
        existed = destination.exists()
        if existed:
            destination.rename(backup)
        try:
            replacement.rename(destination)
        except BaseException:
            if existed:
                backup.rename(destination)
            raise


def fetch():
    # Validate every setting before downloading any large files.
    settings = []
    for name, spec in ARTIFACTS.items():
        prefix = f"HEALTHPH_{name.upper()}_ARTIFACT"
        url = os.getenv(f"{prefix}_URL", "").strip()
        checksum = os.getenv(f"{prefix}_SHA256", "").strip().lower()
        if not url or not re.fullmatch(r"[0-9a-f]{64}", checksum):
            raise ValueError(f"Set {prefix}_URL and {prefix}_SHA256 before deploying")
        settings.append((name, spec, url, checksum))
    for name, spec, url, checksum in settings:
        print(f"Downloading and verifying {name} artifacts...", flush=True)
        with tempfile.TemporaryDirectory(prefix="healthph-download-") as temporary:
            archive = Path(temporary) / "model.zip"
            download(url, checksum, archive, (spec["max_mib"] + 8) * 2**20,
                     token=os.getenv("HEALTHPH_ARTIFACT_BEARER_TOKEN"))
            destination = ROOT / "services" / spec["service"] / spec["directory"]
            extract(archive, destination, spec)
        print(f"{name}: artifact checksum and required files verified", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    pack = commands.add_parser("package")
    pack.add_argument("--output", required=True)
    commands.add_parser("fetch")
    args = parser.parse_args()
    try:
        if args.command == "package":
            package(args.output)
        else:
            fetch()
    except Exception as error:
        # Download errors can include signed URLs. Only print safe application errors.
        message = str(error) if isinstance(error, ValueError) else "Artifact operation failed; check file access and download credentials"
        parser.exit(1, f"{message}\n")


if __name__ == "__main__":
    main()
