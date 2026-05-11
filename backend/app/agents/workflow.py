from typing import Any, TypedDict

try:
    from langgraph.graph import END, StateGraph
except Exception:  # pragma: no cover
    END = None
    StateGraph = None

try:
    from openai import OpenAI
except Exception:  # pragma: no cover
    OpenAI = None

from app.core.config import get_settings
from app.services.predictive import PredictiveEngine
from app.services.retrieval import SemanticSearch


class AgentState(TypedDict, total=False):
    question: str
    shipment: dict[str, Any] | None
    retrieved: list[dict[str, Any]]
    risk: dict[str, Any]
    recommendations: list[str]
    answer: str
    confidence: float


class LogisticsAgentWorkflow:
    def __init__(self, shipments: list[dict[str, Any]], search: SemanticSearch):
        self.shipments = shipments
        self.search = search
        self.predictive = PredictiveEngine(shipments)
        self.graph = self._build_graph()

    def _build_graph(self):
        if not StateGraph:
            return None
        workflow = StateGraph(AgentState)
        workflow.add_node("monitoring_agent", self.monitoring_agent)
        workflow.add_node("risk_analysis_agent", self.risk_analysis_agent)
        workflow.add_node("recommendation_agent", self.recommendation_agent)
        workflow.add_node("analytics_agent", self.analytics_agent)
        workflow.set_entry_point("monitoring_agent")
        workflow.add_edge("monitoring_agent", "risk_analysis_agent")
        workflow.add_edge("risk_analysis_agent", "recommendation_agent")
        workflow.add_edge("recommendation_agent", "analytics_agent")
        workflow.add_edge("analytics_agent", END)
        return workflow.compile()

    def monitoring_agent(self, state: AgentState) -> AgentState:
        query = state.get("question", "")
        state["retrieved"] = self.search.search(query)
        return state

    def risk_analysis_agent(self, state: AgentState) -> AgentState:
        shipment = state.get("shipment") or self._highest_risk_shipment()
        state["shipment"] = shipment
        state["risk"] = self.predictive.analyze_risk(shipment)
        return state

    def recommendation_agent(self, state: AgentState) -> AgentState:
        shipment = state["shipment"]
        risk = state["risk"]
        recommendations = []
        if shipment["weather_impact"] > 60:
            recommendations.append("Re-check weather window and evaluate a protected routing option before the next checkpoint.")
        if shipment["congestion_probability"] > 55:
            recommendations.append("Ask carrier dispatch for node-level dwell time and reserve backup capacity.")
        if shipment["customs_risk"] > 50:
            recommendations.append("Pre-clear customs documents and confirm broker availability.")
        if risk["risk_score"] > 75:
            recommendations.append("Send customer-facing ETA advisory and assign exception owner.")
        state["recommendations"] = recommendations or ["Continue monitoring with standard checkpoint cadence."]
        return state

    def analytics_agent(self, state: AgentState) -> AgentState:
        shipment = state["shipment"]
        risk = state["risk"]
        context = "\n".join(item["text"] for item in state.get("retrieved", []))
        local_answer = (
            f"{shipment['shipment_id']} is currently {shipment['status']} on the "
            f"{shipment['origin']} to {shipment['destination']} lane. Risk is {risk['risk_level']} "
            f"({risk['risk_score']}/100), driven by {', '.join(risk['drivers'])}. "
            f"Recommended actions: {' '.join(state['recommendations'])}"
        )
        state["answer"] = self._openai_answer(state.get("question", ""), context, local_answer)
        state["confidence"] = 0.9 if get_settings().openai_api_key else 0.78
        return state

    def run(self, question: str, shipment: dict[str, Any] | None = None) -> AgentState:
        initial: AgentState = {"question": question, "shipment": shipment}
        if self.graph:
            return self.graph.invoke(initial)
        state = self.monitoring_agent(initial)
        state = self.risk_analysis_agent(state)
        state = self.recommendation_agent(state)
        return self.analytics_agent(state)

    def recommendations_for(self, shipment: dict[str, Any]) -> dict[str, Any]:
        state = self.run(f"Recommend mitigations for {shipment['shipment_id']}", shipment)
        return {
            "recommendations": state["recommendations"],
            "confidence": state["confidence"],
            "rationale": state["answer"],
        }

    def _highest_risk_shipment(self) -> dict[str, Any]:
        return max(self.shipments, key=lambda item: item["risk_score"])

    def _openai_answer(self, question: str, context: str, fallback: str) -> str:
        settings = get_settings()
        if not settings.openai_api_key or not OpenAI:
            return fallback
        try:
            client = OpenAI(api_key=settings.openai_api_key)
            response = client.responses.create(
                model=settings.openai_model,
                input=[
                    {
                        "role": "system",
                        "content": "You are a concise logistics risk intelligence assistant. Use the supplied context and give practical actions.",
                    },
                    {
                        "role": "user",
                        "content": f"Question: {question}\n\nContext:\n{context}\n\nLocal analysis:\n{fallback}",
                    },
                ],
            )
            return response.output_text
        except Exception:
            return fallback
