import asyncio
import json
from collections import Counter
from statistics import mean

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

from app.agents.workflow import LogisticsAgentWorkflow
from app.schemas.auth import AuthResponse, AuthUser, LoginRequest
from app.schemas.shipment import ChatRequest, DelayPredictionRequest, RecommendationRequest, Shipment, StatusUpdate
from app.services.auth import authenticate, current_user, require_admin, to_public_user
from app.services.predictive import PredictiveEngine
from app.services.repository import LogisticsRepository
from app.services.retrieval import SemanticSearch

router = APIRouter(prefix="/api")
repo = LogisticsRepository()


def services() -> tuple[list[dict], PredictiveEngine, SemanticSearch, LogisticsAgentWorkflow]:
    shipments = repo.list_shipments()
    predictive = PredictiveEngine(shipments)
    search = SemanticSearch(repo.operational_documents())
    workflow = LogisticsAgentWorkflow(shipments, search)
    return shipments, predictive, search, workflow


@router.post("/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest):
    session = authenticate(payload.email, payload.password)
    if not session:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token, user = session
    return {"access_token": token, "user": to_public_user(user)}


@router.get("/auth/me", response_model=AuthUser)
def me(user=Depends(current_user)):
    return to_public_user(user)


@router.get("/shipments", response_model=list[Shipment])
def get_shipments():
    return repo.list_shipments()


@router.get("/shipments/{shipment_id}", response_model=Shipment)
def get_shipment(shipment_id: str):
    shipment = repo.get_shipment(shipment_id)
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")
    return shipment


@router.patch("/shipments/{shipment_id}/status", response_model=Shipment)
def update_shipment_status(shipment_id: str, payload: StatusUpdate, _admin=Depends(require_admin)):
    shipment = repo.update_status(shipment_id, payload.status, payload.current_location, payload.event)
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")
    return shipment


@router.post("/risk/analyze")
def analyze_risk(payload: RecommendationRequest):
    _, predictive, _, _ = services()
    shipment = repo.get_shipment(payload.shipment_id)
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")
    return predictive.analyze_risk(shipment)


@router.post("/predict/delay")
def predict_delay(payload: DelayPredictionRequest):
    _, predictive, _, _ = services()
    shipment = repo.get_shipment(payload.shipment_id)
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")
    return predictive.predict_delay(
        shipment,
        payload.model_dump(exclude={"shipment_id"}),
    )


@router.get("/anomalies")
def anomalies():
    _, predictive, _, _ = services()
    return predictive.anomalies()


@router.post("/ai/chat")
def ai_chat(payload: ChatRequest):
    _, _, _, workflow = services()
    shipment = repo.get_shipment(payload.shipment_id) if payload.shipment_id else None
    state = workflow.run(payload.question, shipment)
    return {
        "answer": state["answer"],
        "confidence": state["confidence"],
        "sources": [item["id"] for item in state.get("retrieved", [])],
        "conversation_id": payload.conversation_id or "local-demo",
    }


@router.post("/ai/retrieval-qa")
def retrieval_qa(payload: ChatRequest):
    _, _, search, _ = services()
    results = search.search(payload.question)
    return {
        "answer": "Retrieved the most relevant operational context for the question.",
        "results": results,
        "confidence": max([item["score"] for item in results], default=0.5),
    }


@router.post("/recommendations")
def recommendations(payload: RecommendationRequest):
    _, _, _, workflow = services()
    shipment = repo.get_shipment(payload.shipment_id)
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")
    return workflow.recommendations_for(shipment)


@router.get("/analytics/summary")
def analytics_summary():
    shipments = repo.list_shipments()
    risk_counts = Counter(shipment["risk_level"] for shipment in shipments)
    lanes = [
        {
            "lane": f"{shipment['origin']} -> {shipment['destination']}",
            "score": shipment["route_efficiency"],
            "volume": 8 + index * 4,
        }
        for index, shipment in enumerate(shipments)
    ]
    critical_alerts = [
        f"{shipment['shipment_id']}: {alert}"
        for shipment in shipments
        for alert in shipment["alerts"]
        if shipment["risk_level"] in {"High", "Critical"}
    ][:5]
    return {
        "total_shipments": len(shipments),
        "high_risk_count": sum(1 for shipment in shipments if shipment["risk_level"] in {"High", "Critical"}),
        "average_delay_probability": round(mean(shipment["delay_probability"] for shipment in shipments)),
        "on_time_rate": round(100 - mean(shipment["delay_probability"] for shipment in shipments) * 0.62),
        "critical_alerts": critical_alerts,
        "lane_performance": lanes,
        "risk_distribution": [
            {"name": level, "value": risk_counts.get(level, 0)}
            for level in ["Low", "Medium", "High", "Critical"]
        ],
    }


@router.get("/alerts/stream")
async def alert_stream():
    async def events():
        while True:
            shipments = repo.list_shipments()
            risky = max(shipments, key=lambda shipment: shipment["risk_score"])
            yield f"data: {json.dumps({'shipment_id': risky['shipment_id'], 'alert': risky['alerts'][0], 'risk_score': risky['risk_score']})}\n\n"
            await asyncio.sleep(8)

    return StreamingResponse(events(), media_type="text/event-stream")
