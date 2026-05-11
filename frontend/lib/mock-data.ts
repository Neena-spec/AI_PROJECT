import type { AnalyticsSummary, Shipment } from "./types";

export const fallbackShipments: Shipment[] = [
  {
    shipment_id: "S-104",
    origin: "Mumbai, IN",
    destination: "Rotterdam, NL",
    carrier: "OceanBridge",
    mode: "Ocean",
    status: "Delayed",
    eta: "2026-05-16T18:00:00Z",
    delay_probability: 82,
    risk_level: "Critical",
    risk_score: 91,
    weather_impact: 78,
    congestion_probability: 64,
    route_efficiency: 58,
    customs_risk: 35,
    current_location: "Arabian Sea",
    route: ["Mumbai", "Jebel Ali", "Suez", "Rotterdam"],
    alerts: ["Monsoon cell near departure lane", "Port berth congestion"],
    history: [
      { timestamp: "2026-05-09 08:20", event: "Departed origin port", location: "Mumbai" },
      { timestamp: "2026-05-10 14:05", event: "Speed reduced due to weather", location: "Arabian Sea" }
    ]
  },
  {
    shipment_id: "S-118",
    origin: "Chicago, US",
    destination: "Toronto, CA",
    carrier: "NorthLine",
    mode: "Truck",
    status: "In Transit",
    eta: "2026-05-12T21:30:00Z",
    delay_probability: 36,
    risk_level: "Medium",
    risk_score: 47,
    weather_impact: 22,
    congestion_probability: 51,
    route_efficiency: 76,
    customs_risk: 52,
    current_location: "Detroit, US",
    route: ["Chicago", "Detroit", "Windsor", "Toronto"],
    alerts: ["Border inspection queue elevated"],
    history: [
      { timestamp: "2026-05-11 04:50", event: "Departed cross-dock", location: "Chicago" },
      { timestamp: "2026-05-11 13:15", event: "Reached checkpoint", location: "Detroit" }
    ]
  }
];

export const fallbackAnalytics: AnalyticsSummary = {
  total_shipments: 2,
  high_risk_count: 1,
  average_delay_probability: 59,
  on_time_rate: 71,
  critical_alerts: ["S-104 has compounding weather and berth congestion risk"],
  lane_performance: [
    { lane: "Mumbai -> Rotterdam", score: 58, volume: 14 },
    { lane: "Chicago -> Toronto", score: 76, volume: 22 }
  ],
  risk_distribution: [
    { name: "Low", value: 0 },
    { name: "Medium", value: 1 },
    { name: "High", value: 0 },
    { name: "Critical", value: 1 }
  ]
};
