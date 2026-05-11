from statistics import mean
from typing import Any

import numpy as np

try:
    from sklearn.ensemble import IsolationForest, RandomForestRegressor
except Exception:  # pragma: no cover - optional dependency fallback
    IsolationForest = None
    RandomForestRegressor = None


FEATURES = ["weather_impact", "congestion_probability", "customs_risk", "route_efficiency"]


class PredictiveEngine:
    def __init__(self, shipments: list[dict[str, Any]]):
        self.shipments = shipments
        self.model = None
        self.anomaly_model = None
        self._train()

    def _matrix(self) -> np.ndarray:
        return np.array([[shipment[feature] for feature in FEATURES] for shipment in self.shipments], dtype=float)

    def _train(self) -> None:
        x = self._matrix()
        y = np.array([shipment["delay_probability"] for shipment in self.shipments], dtype=float)
        if RandomForestRegressor and len(self.shipments) >= 4:
            self.model = RandomForestRegressor(n_estimators=80, random_state=42)
            self.model.fit(x, y)
        if IsolationForest and len(self.shipments) >= 4:
            self.anomaly_model = IsolationForest(contamination=0.2, random_state=42)
            self.anomaly_model.fit(x)

    def predict_delay(self, shipment: dict[str, Any], overrides: dict[str, int | None] | None = None) -> dict[str, Any]:
        features = {feature: shipment[feature] for feature in FEATURES}
        for key, value in (overrides or {}).items():
            if key in features and value is not None:
                features[key] = value

        row = np.array([[features[feature] for feature in FEATURES]], dtype=float)
        if self.model:
            delay = float(self.model.predict(row)[0])
        else:
            delay = (
                features["weather_impact"] * 0.28
                + features["congestion_probability"] * 0.3
                + features["customs_risk"] * 0.24
                + (100 - features["route_efficiency"]) * 0.18
            )

        delay = max(0, min(100, round(delay)))
        impact_hours = round(4 + delay * 0.22, 1)
        return {
            "shipment_id": shipment["shipment_id"],
            "delay_probability": delay,
            "estimated_delivery_impact_hours": impact_hours,
            "congestion_probability": features["congestion_probability"],
            "weather_impact_score": features["weather_impact"],
            "route_efficiency_score": features["route_efficiency"],
            "confidence": 0.86 if self.model else 0.72,
        }

    def analyze_risk(self, shipment: dict[str, Any]) -> dict[str, Any]:
        risk_score = round(
            shipment["delay_probability"] * 0.34
            + shipment["weather_impact"] * 0.18
            + shipment["congestion_probability"] * 0.16
            + shipment["customs_risk"] * 0.16
            + (100 - shipment["route_efficiency"]) * 0.16
        )
        if risk_score >= 85:
            level = "Critical"
        elif risk_score >= 68:
            level = "High"
        elif risk_score >= 40:
            level = "Medium"
        else:
            level = "Low"
        return {
            "shipment_id": shipment["shipment_id"],
            "risk_score": risk_score,
            "risk_level": level,
            "drivers": self.risk_drivers(shipment),
            "confidence": 0.84,
        }

    def risk_drivers(self, shipment: dict[str, Any]) -> list[str]:
        drivers = []
        if shipment["weather_impact"] > 60:
            drivers.append("Severe weather exposure")
        if shipment["congestion_probability"] > 55:
            drivers.append("Congested route or node")
        if shipment["customs_risk"] > 50:
            drivers.append("Elevated customs inspection risk")
        if shipment["route_efficiency"] < 65:
            drivers.append("Low route efficiency")
        return drivers or ["No dominant risk driver detected"]

    def anomalies(self) -> list[dict[str, Any]]:
        x = self._matrix()
        if self.anomaly_model:
            labels = self.anomaly_model.predict(x)
            scores = self.anomaly_model.decision_function(x)
            return [
                {
                    "shipment_id": shipment["shipment_id"],
                    "is_anomaly": bool(label == -1),
                    "anomaly_score": round(float(score), 3),
                    "reason": ", ".join(self.risk_drivers(shipment)),
                }
                for shipment, label, score in zip(self.shipments, labels, scores)
            ]

        avg_delay = mean(shipment["delay_probability"] for shipment in self.shipments)
        return [
            {
                "shipment_id": shipment["shipment_id"],
                "is_anomaly": shipment["delay_probability"] > avg_delay + 20 or shipment["route_efficiency"] < 55,
                "anomaly_score": round((shipment["delay_probability"] - avg_delay) / 100, 3),
                "reason": ", ".join(self.risk_drivers(shipment)),
            }
            for shipment in self.shipments
        ]
