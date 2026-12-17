"""Perbarui snapshot analitik React dari CSV sintetis tim Data Science."""
import csv
import json
import sys
from pathlib import Path

statuses = {
    "terkonfirmasi": "confirmed",
    "dibatalkan": "cancelled",
    "menunggu_persetujuan": "pending",
    "perlu_penyesuaian": "needs_revision",
}


def build_snapshot(source):
    doctors, appointments = {}, []
    with source.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            if row["periode"] != "final" or row["is_bentrok_sengaja"].lower() == "true":
                continue
            doctor_id = row["id_dokter"]
            doctors[doctor_id] = {"id": doctor_id, "name": row["nama_dokter"]}
            appointments.append({
                "doctorId": doctor_id,
                "date": row["tanggal"],
                "startTime": row["jam_mulai"],
                "status": statuses[row["status"]],
            })
    if not appointments:
        raise ValueError("CSV tidak berisi janji berstatus final untuk snapshot.")
    return {
        "startDate": min(row["date"] for row in appointments),
        "endDate": max(row["date"] for row in appointments),
        "doctors": [doctors[key] for key in sorted(doctors)],
        "appointments": appointments,
    }


if __name__ == "__main__":
    source = Path(sys.argv[1] if len(sys.argv) > 1 else "../data-science/dashboard/janji_bersih.csv")
    target = Path(__file__).resolve().parents[1] / "src/data/analyticsSnapshot.json"
    snapshot = build_snapshot(source)
    target.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Snapshot berisi {len(snapshot['appointments'])} janji.")
