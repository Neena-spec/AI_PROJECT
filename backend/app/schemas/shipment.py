from pydantic import BaseModel, Field


class ShipmentEvent(BaseModel):
    timestamp: str
    event: str
    location: str


class Shipment(BaseModel):
    shipment_id: str
    origin: str
    destination: str
    carrier: str
    mode: str
    status: str
    eta: str
    delay_probability: int = Field(ge=0, le=100)
    risk_level: str
    risk_score: int = Field(ge=0, le=100)
    weather_impact: int = Field(ge=0, le=100)
    congestion_probability: int = Field(ge=0, le=100)
    route_efficiency: int = Field(ge=0, le=100)
    customs_risk: int = Field(ge=0, le=100)
    current_location: str
    route: list[str]
    alerts: list[str]
    history: list[ShipmentEvent]


class StatusUpdate(BaseModel):
    status: str
    current_location: str | None = None
    event: str | None = None


class ChatRequest(BaseModel):
    question: str
    shipment_id: str | None = None
    conversation_id: str | None = None


class RecommendationRequest(BaseModel):
    shipment_id: str


class DelayPredictionRequest(BaseModel):
    shipment_id: str
    weather_impact: int | None = None
    congestion_probability: int | None = None
    customs_risk: int | None = None
    route_efficiency: int | None = None
