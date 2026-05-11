# AI Logistics Risk & Shipment Intelligence Platform

A local-first, production-style logistics intelligence demo with a Next.js enterprise dashboard and FastAPI AI backend.

## What It Includes

- Smart shipment dashboard with KPIs, filtering, sorting, shipment detail intelligence, charts, and dark/light mode
- AI Logistics Assistant with retrieval-aware answers, confidence scoring, and conversation history support
- Predictive analytics engine using scikit-learn when available, with deterministic fallback scoring
- Anomaly detection using Isolation Forest when available
- LangGraph-style multi-agent workflow for monitoring, risk analysis, recommendations, analytics, and assistant responses
- ChromaDB semantic search integration with a local TF-IDF fallback
- JSON synthetic datasets for shipments, events, routes, weather, customs, and logs
- Docker configuration for local deployment

## Quick Start

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000.

### Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

Backend health check: http://localhost:8000/health

For full ChromaDB and local transformer extras, install `backend/requirements-ai.txt`. On Windows, ChromaDB may require Microsoft C++ Build Tools because of `chroma-hnswlib`; the app falls back to TF-IDF semantic search if Chroma is not installed.

## Optional AI Configuration

Create `backend/.env`:

```bash
OPENAI_API_KEY=your_key_here
OPENAI_MODEL=gpt-4.1-mini
```

The backend runs without an API key using local reasoning templates and retrieval context.

## Demo Authentication

The app includes a local demo login system with two roles:

| Role | Email | Password | Access |
| --- | --- | --- | --- |
| Admin | `admin@logirisk.ai` | `Admin@123` | Full dashboard access plus shipment status actions |
| Business user | `planner@logirisk.ai` | `Business@123` | Read-only dashboard, analytics, recommendations, and AI assistant |

The backend issues in-memory bearer tokens from `POST /api/auth/login`. Restarting the backend clears active sessions.

## Docker

```bash
docker compose up --build
```

Frontend: http://localhost:3000  
Backend: http://localhost:8000

## API Highlights

- `GET /api/shipments`
- `GET /api/shipments/{shipment_id}`
- `PATCH /api/shipments/{shipment_id}/status`
- `POST /api/predict/delay`
- `POST /api/risk/analyze`
- `POST /api/ai/chat`
- `POST /api/ai/retrieval-qa`
- `POST /api/recommendations`
- `GET /api/analytics/summary`
- `GET /api/alerts/stream`

## Project Layout

```text
frontend/        Next.js dashboard
backend/         FastAPI services, ML, agents, RAG
data/            Synthetic logistics JSON datasets
docker/          Dockerfiles
```
