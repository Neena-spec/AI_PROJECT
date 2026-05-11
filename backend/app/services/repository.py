import json
from datetime import datetime
from pathlib import Path
from typing import Any

from app.core.config import get_settings


class LogisticsRepository:
    def __init__(self, data_dir: Path | None = None):
        self.data_dir = data_dir or get_settings().data_dir
        self.shipments_path = self.data_dir / "shipments.json"
        self.logs_path = self.data_dir / "operational_logs.json"

    def _read_json(self, path: Path) -> Any:
        with path.open("r", encoding="utf-8") as file:
            return json.load(file)

    def _write_json(self, path: Path, payload: Any) -> bool:
        try:
            with path.open("w", encoding="utf-8") as file:
                json.dump(payload, file, indent=2)
            return True
        except OSError:
            return False

    def list_shipments(self) -> list[dict[str, Any]]:
        return self._read_json(self.shipments_path)

    def get_shipment(self, shipment_id: str) -> dict[str, Any] | None:
        return next((item for item in self.list_shipments() if item["shipment_id"] == shipment_id), None)

    def update_status(self, shipment_id: str, status: str, current_location: str | None, event: str | None) -> dict[str, Any] | None:
        shipments = self.list_shipments()
        updated = None
        for shipment in shipments:
            if shipment["shipment_id"] == shipment_id:
                shipment["status"] = status
                if current_location:
                    shipment["current_location"] = current_location
                shipment["history"].append(
                    {
                        "timestamp": datetime.utcnow().strftime("%Y-%m-%d %H:%M"),
                        "event": event or f"Status updated to {status}",
                        "location": current_location or shipment["current_location"],
                    }
                )
                updated = shipment
                break

        if updated:
            self._write_json(self.shipments_path, shipments)
        return updated

    def operational_documents(self) -> list[dict[str, str]]:
        shipments = self.list_shipments()
        logs = self._read_json(self.logs_path)
        docs: list[dict[str, str]] = []
        for shipment in shipments:
            docs.append(
                {
                    "id": shipment["shipment_id"],
                    "text": (
                        f"{shipment['shipment_id']} {shipment['origin']} to {shipment['destination']} "
                        f"status {shipment['status']} risk {shipment['risk_level']} score {shipment['risk_score']} "
                        f"alerts {'; '.join(shipment['alerts'])}"
                    ),
                }
            )
        docs.extend(logs)
        return docs
