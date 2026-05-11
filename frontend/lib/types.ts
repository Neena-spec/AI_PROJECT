export type RiskLevel = "Low" | "Medium" | "High" | "Critical";

export type Shipment = {
  shipment_id: string;
  origin: string;
  destination: string;
  carrier: string;
  mode: string;
  status: string;
  eta: string;
  delay_probability: number;
  risk_level: RiskLevel;
  risk_score: number;
  weather_impact: number;
  congestion_probability: number;
  route_efficiency: number;
  customs_risk: number;
  current_location: string;
  route: string[];
  alerts: string[];
  history: { timestamp: string; event: string; location: string }[];
};

export type AnalyticsSummary = {
  total_shipments: number;
  high_risk_count: number;
  average_delay_probability: number;
  on_time_rate: number;
  critical_alerts: string[];
  lane_performance: { lane: string; score: number; volume: number }[];
  risk_distribution: { name: string; value: number }[];
};

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  confidence?: number;
};

export type UserRole = "Admin" | "Business user";

export type AuthUser = {
  email: string;
  name: string;
  role: UserRole;
};

export type AuthSession = {
  access_token: string;
  token_type: "bearer";
  user: AuthUser;
};
