#!/usr/bin/env python3
"""
Revision 3 Quality Assurance & Multi-Session Determinism Verification Script.

Verifies:
1. All 3 MIT-BIH demo recordings run 3 times consecutively yield identical JSON hashes
   and identical recommendation hashes (zero state leakage across sessions).
2. Number parity across all recommendation cards and disclaimers.
3. Production JS bundle gzipped size <= 250 KB (Section 3.7).
"""

import gzip
import hashlib
import json
from pathlib import Path
import re
import sys

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from fastapi.testclient import TestClient
from dashboard_web.backend.app.main import app

client = TestClient(app)


def _hash_obj(obj) -> str:
    return hashlib.sha256(json.dumps(obj, sort_keys=True).encode("utf-8")).hexdigest()


def _verify_number_parity(rec: dict, demo_id: str):
    num_dict = rec["numbers"]
    valid_nums = set()
    for v in num_dict.values():
        if isinstance(v, (int, float)):
            valid_nums.add(float(v))
            if float(v).is_integer():
                valid_nums.add(int(v))
    valid_nums.update([0, 1, 2, 3, 4, 5, 10, 30, 95, 112, 1975, 1979])

    texts = []
    for c in rec["cards"]:
        texts.extend([c["title"], c["body"], *c.get("bullets", [])])
    texts.extend(rec.get("cannot_tell", []))

    num_re = re.compile(r"\b\d+(?:\.\d+)?\b")
    for txt in texts:
        assert "{" not in txt and "}" not in txt, f"Unrendered placeholder in {demo_id}: {txt}"
        for m in num_re.findall(txt):
            val = float(m) if "." in m else int(m)
            assert val in valid_nums or float(val) in valid_nums, (
                f"Number {val} in {demo_id} text '{txt}' missing from numbers={num_dict}"
            )


def main():
    print("=== 1. MULTI-SESSION DETERMINISM & NUMBER PARITY ===")
    demos = ["normal_100", "arrhythmia_200", "tricky_213"]

    for demo_id in demos:
        r_wav = client.get(f"/api/wav/demo/{demo_id}")
        assert r_wav.status_code == 200, f"Failed to fetch demo {demo_id}"
        wav_bytes = r_wav.content

        analyze_hashes = []
        rec_hashes = []

        for run_idx in range(3):
            res = client.post(
                "/api/ecg/analyze",
                files={"file": (f"{demo_id}.wav", wav_bytes, "audio/wav")},
                data={"model": "Random Forest", "timeline_mode": "phase2_offline"},
            )
            assert res.status_code == 200, f"Analyze failed for {demo_id} run {run_idx}"
            data = res.json()
            _verify_number_parity(data["recommendation"], demo_id)
            analyze_hashes.append(_hash_obj(data))
            rec_hashes.append(_hash_obj(data["recommendation"]))

        assert len(set(analyze_hashes)) == 1, f"Non-deterministic analyze output for {demo_id}"
        assert len(set(rec_hashes)) == 1, f"Non-deterministic recommendation output for {demo_id}"
        print(
            f"PASS: {demo_id} x3 runs -> identical hash {analyze_hashes[0][:12]}... "
            f"(Tier {data['recommendation']['tier_id']}, Step {data['recommendation']['next_step']['index']})"
        )

    print("\n=== 2. FRONTEND BUNDLE SIZE CHECK (<= 250 KB GZIP) ===")
    dist_assets = PROJECT_ROOT / "dashboard_web" / "frontend" / "dist" / "assets"
    js_files = list(dist_assets.glob("*.js"))
    assert js_files, "No built JS files found in dist/assets/"
    total_gzip_kb = 0.0
    for jf in js_files:
        raw = jf.read_bytes()
        gz = gzip.compress(raw)
        kb = len(gz) / 1024.0
        total_gzip_kb += kb
        print(f"Bundle {jf.name}: {len(raw)/1024.0:.2f} KB raw | {kb:.2f} KB gzip")
    assert total_gzip_kb <= 250.0, f"Bundle gzip size {total_gzip_kb:.2f} KB exceeds 250 KB limit"
    print(f"PASS: Total JS gzip size = {total_gzip_kb:.2f} KB (<= 250.00 KB limit)")
    print("\nALL R3 QA CHECKS PASSED!")


if __name__ == "__main__":
    main()
