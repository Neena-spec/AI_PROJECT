import type { AnalyticsSummary, AuthSession, AuthUser, Shipment } from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000";
const TOKEN_KEY = "logirisk_auth_token";

export function getStoredToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function storeToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearStoredToken() {
  window.localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {})
    },
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(`API request failed: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export async function login(email: string, password: string): Promise<AuthSession> {
  const session = await request<AuthSession>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });
  storeToken(session.access_token);
  return session;
}

export async function getCurrentUser(): Promise<AuthUser> {
  return request<AuthUser>("/api/auth/me");
}

export async function getShipments(): Promise<Shipment[]> {
  return request<Shipment[]>("/api/shipments");
}

export async function getAnalytics(): Promise<AnalyticsSummary> {
  return request<AnalyticsSummary>("/api/analytics/summary");
}

export async function askAssistant(question: string, shipmentId?: string) {
  return request<{ answer: string; confidence: number; sources: string[] }>("/api/ai/chat", {
    method: "POST",
    body: JSON.stringify({ question, shipment_id: shipmentId })
  });
}

export async function getRecommendations(shipmentId: string) {
  return request<{ recommendations: string[]; confidence: number; rationale: string }>("/api/recommendations", {
    method: "POST",
    body: JSON.stringify({ shipment_id: shipmentId })
  });
}

export async function updateShipmentStatus(shipmentId: string, status: string, currentLocation: string) {
  return request<Shipment>(`/api/shipments/${shipmentId}/status`, {
    method: "PATCH",
    body: JSON.stringify({
      status,
      current_location: currentLocation,
      event: `Status updated to ${status} from dashboard`
    })
  });
}
