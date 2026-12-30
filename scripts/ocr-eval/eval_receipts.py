from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


def load_fixtures(path: Path) -> list[dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, list):
        raise ValueError("Fixtures JSON must be a list of fixture objects.")
    return data


def check_onnx_cache(cache_dir: Path) -> list[str]:
    if not cache_dir.exists():
        return [f"Uncached OCR model directory: {cache_dir} (offline model files missing)"]
    required = ["det.onnx", "rec.onnx", "dict.txt"]
    missing = [name for name in required if not (cache_dir / name).exists()]
    if missing:
        return [f"Incomplete offline OCR cache in {cache_dir}; missing: {', '.join(missing)}"]
    return []


def main() -> int:
    parser = argparse.ArgumentParser(description="Offline OCR fixture validator and ONNX cache check.")
    parser.add_argument("--fixtures", type=Path, required=True)
    parser.add_argument("--onnx-cache", type=Path, default=None)
    args = parser.parse_args()

    if not args.fixtures.exists():
        print(f"Error: fixture file not found: {args.fixtures}", file=sys.stderr)
        return 1

    fixtures = load_fixtures(args.fixtures)
    if args.onnx_cache is not None:
        errors = check_onnx_cache(args.onnx_cache)
        if errors:
            for err in errors:
                print(f"Error: {err}", file=sys.stderr)
            return 2

    print(f"Loaded {len(fixtures)} deterministic receipt fixtures.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
