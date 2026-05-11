"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Bot,
  CheckCircle2,
  ChevronDown,
  Clock,
  Lock,
  LogOut,
  MapPin,
  Moon,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShipWheel,
  Sun,
  Truck,
  UserRound
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import {
  askAssistant,
  clearStoredToken,
  getAnalytics,
  getCurrentUser,
  getRecommendations,
  getShipments,
  getStoredToken,
  login,
  updateShipmentStatus
} from "@/lib/api";
import { fallbackAnalytics, fallbackShipments } from "@/lib/mock-data";
import type { AnalyticsSummary, AuthUser, ChatMessage, Shipment } from "@/lib/types";
import { clsx } from "clsx";

const riskColors = {
  Low: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  Medium: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  High: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
  Critical: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
};

const chartPalette = ["#14b8a6", "#f59e0b", "#f97316", "#ef4444"];
const navItems = [
  { icon: "S", label: "Shipments", section: "shipments" },
  { icon: "R", label: "Risks", section: "risks" },
  { icon: "A", label: "Analytics", section: "analytics" },
  { icon: "AI", label: "AI Assistant", section: "assistant" },
  { icon: "T", label: "Tracking", section: "tracking" }
] as const;

function formatEta(eta: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    hour12: false
  }).format(new Date(eta));
}

export function Dashboard() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [shipments, setShipments] = useState<Shipment[]>(fallbackShipments);
  const [analytics, setAnalytics] = useState<AnalyticsSummary>(fallbackAnalytics);
  const [selectedId, setSelectedId] = useState("S-104");
  const [activeSection, setActiveSection] = useState<(typeof navItems)[number]["section"]>("shipments");
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<"risk_score" | "delay_probability" | "eta">("risk_score");
  const [dark, setDark] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: "I can explain shipment risk, surface likely delays, and recommend mitigation actions.",
      confidence: 0.92
    }
  ]);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [recommendations, setRecommendations] = useState<string[]>([]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  useEffect(() => {
    async function restoreSession() {
      const token = getStoredToken();
      if (!token) {
        setAuthReady(true);
        return;
      }
      try {
        setUser(await getCurrentUser());
      } catch {
        clearStoredToken();
      } finally {
        setAuthReady(true);
      }
    }

    restoreSession();
  }, []);

  useEffect(() => {
    if (!user) return;
    async function hydrate() {
      try {
        const [shipmentsResponse, analyticsResponse] = await Promise.all([getShipments(), getAnalytics()]);
        setShipments(shipmentsResponse);
        setAnalytics(analyticsResponse);
        setSelectedId(shipmentsResponse[0]?.shipment_id ?? "S-104");
      } catch {
        setShipments(fallbackShipments);
        setAnalytics(fallbackAnalytics);
      }
    }

    hydrate();
  }, [user]);

  const selected = shipments.find((shipment) => shipment.shipment_id === selectedId) ?? shipments[0];

  const filtered = useMemo(() => {
    return shipments
      .filter((shipment) => {
        const search = query.toLowerCase();
        return [shipment.shipment_id, shipment.origin, shipment.destination, shipment.status, shipment.risk_level]
          .join(" ")
          .toLowerCase()
          .includes(search);
      })
      .sort((a, b) => {
        if (sortKey === "eta") {
          return new Date(a.eta).getTime() - new Date(b.eta).getTime();
        }
        return b[sortKey] - a[sortKey];
      });
  }, [query, shipments, sortKey]);

  const delayTrend = shipments.map((shipment) => ({
    id: shipment.shipment_id,
    delay: shipment.delay_probability,
    risk: shipment.risk_score
  }));

  async function sendMessage(text = prompt) {
    if (!text.trim()) return;
    const userMessage: ChatMessage = { role: "user", content: text.trim() };
    setMessages((current) => [...current, userMessage]);
    setPrompt("");
    setLoading(true);

    try {
      const response = await askAssistant(text, selected?.shipment_id);
      setMessages((current) => [
        ...current,
        { role: "assistant", content: response.answer, confidence: response.confidence }
      ]);
    } catch {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `Based on the local shipment snapshot, ${selected.shipment_id} is driven by ${selected.alerts.join(
            ", "
          )}. Prioritize exception monitoring, carrier confirmation, and customer ETA communication.`,
          confidence: 0.74
        }
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function loadRecommendations() {
    try {
      const response = await getRecommendations(selected.shipment_id);
      setRecommendations(response.recommendations);
    } catch {
      setRecommendations([
        "Confirm updated ETA with carrier dispatch and port operations.",
        "Pre-alert receiving team about a possible delivery window shift.",
        "Evaluate alternate routing if delay probability remains above 70%."
      ]);
    }
  }

  useEffect(() => {
    if (user && selected?.shipment_id) {
      loadRecommendations();
    }
  }, [selected?.shipment_id, user]);

  async function handleLogin(email: string, password: string) {
    const session = await login(email, password);
    setUser(session.user);
  }

  function handleLogout() {
    clearStoredToken();
    setUser(null);
    setMessages([
      {
        role: "assistant",
        content: "I can explain shipment risk, surface likely delays, and recommend mitigation actions.",
        confidence: 0.92
      }
    ]);
  }

  async function handleEscalateShipment() {
    if (user?.role !== "Admin") return;
    const updated = await updateShipmentStatus(selected.shipment_id, "Exception", selected.current_location);
    setShipments((current) =>
      current.map((shipment) => (shipment.shipment_id === updated.shipment_id ? updated : shipment))
    );
  }

  function goToSection(section: (typeof navItems)[number]["section"]) {
    setActiveSection(section);
    document.getElementById(section)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (!authReady) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 text-slate-950 dark:bg-slate-950 dark:text-slate-100">
        <div className="text-sm text-slate-500 dark:text-slate-400">Loading secure workspace...</div>
      </main>
    );
  }

  if (!user) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <div className="flex min-h-screen">
        <aside className="hidden w-72 border-r border-slate-200 bg-white px-5 py-6 dark:border-slate-800 dark:bg-slate-900 lg:block">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-harbor text-white">
              <Truck size={22} />
            </div>
            <div>
              <h1 className="text-base font-semibold">LogiRisk AI</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">Shipment intelligence</p>
            </div>
          </div>

          <nav className="mt-9 space-y-2">
            {navItems.map((item) => (
              <button
                key={item.section}
                onClick={() => goToSection(item.section)}
                className={clsx(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
                  activeSection === item.section
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                )}
              >
                <span className="grid h-6 min-w-6 place-items-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {item.icon}
                </span>
                {item.label}
              </button>
            ))}
          </nav>

          <div className="mt-8 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase text-slate-500">Signed in</p>
            <div className="mt-3 flex items-center gap-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-harbor dark:bg-slate-800">
                <UserRound size={17} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{user.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{user.role}</p>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase text-slate-500">Agent workflow</p>
            <div className="mt-4 space-y-3">
              {["Monitoring", "Risk Analysis", "Recommendation", "Analytics", "Assistant"].map((agent) => (
                <div key={agent} className="flex items-center justify-between text-sm">
                  <span>{agent}</span>
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 pulse-soft" />
                </div>
              ))}
            </div>
          </div>
        </aside>

        <section className="flex-1 px-4 py-5 sm:px-6 lg:px-8">
          <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 dark:border-slate-800 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-medium text-harbor">Real-time operations center</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-normal sm:text-3xl">
                AI Logistics Risk & Shipment Intelligence
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setDark((value) => !value)}
                className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                aria-label="Toggle theme"
              >
                {dark ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <span className="hidden h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 sm:inline-flex">
                <ShieldCheck size={17} />
                {user.role}
              </span>
              <button
                onClick={() => sendMessage("Which shipments are most likely to be delayed?")}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-harbor px-4 text-sm font-semibold text-white transition hover:bg-teal-700"
              >
                <Bot size={17} />
                Ask AI
              </button>
              <button
                onClick={handleLogout}
                className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                aria-label="Sign out"
              >
                <LogOut size={17} />
              </button>
            </div>
          </header>

          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Kpi title="Active shipments" value={analytics.total_shipments} icon={<Truck size={19} />} tone="teal" />
            <Kpi title="High risk" value={analytics.high_risk_count} icon={<ShieldAlert size={19} />} tone="orange" />
            <Kpi
              title="Avg delay probability"
              value={`${analytics.average_delay_probability}%`}
              icon={<Clock size={19} />}
              tone="blue"
            />
            <Kpi title="On-time rate" value={`${analytics.on_time_rate}%`} icon={<CheckCircle2 size={19} />} tone="green" />
          </div>

          <div id="shipments" className="mt-6 scroll-mt-6 grid gap-6 xl:grid-cols-[1.5fr_0.9fr]">
            <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-panel dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h3 className="text-lg font-semibold">Smart Shipment Dashboard</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Sort, filter, and inspect predictive shipment risk.
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <label className="relative">
                    <Search className="absolute left-3 top-2.5 text-slate-400" size={17} />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search shipments"
                      className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition focus:border-harbor dark:border-slate-700 dark:bg-slate-950"
                    />
                  </label>
                  <label className="relative">
                    <select
                      value={sortKey}
                      onChange={(event) => setSortKey(event.target.value as typeof sortKey)}
                      className="h-10 appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm outline-none transition focus:border-harbor dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="risk_score">Risk score</option>
                      <option value="delay_probability">Delay probability</option>
                      <option value="eta">ETA</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-2.5 text-slate-400" size={17} />
                  </label>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-3">Shipment</th>
                      <th>Lane</th>
                      <th>Status</th>
                      <th>ETA</th>
                      <th>Delay</th>
                      <th>Risk</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((shipment) => (
                      <tr
                        key={shipment.shipment_id}
                        onClick={() => setSelectedId(shipment.shipment_id)}
                        className={clsx(
                          "cursor-pointer border-b border-slate-100 transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/70",
                          selected?.shipment_id === shipment.shipment_id && "bg-teal-50 dark:bg-teal-950/40"
                        )}
                      >
                        <td className="py-3 font-semibold">{shipment.shipment_id}</td>
                        <td>
                          <div>{shipment.origin}</div>
                          <div className="text-xs text-slate-500">to {shipment.destination}</div>
                        </td>
                        <td>
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium dark:bg-slate-800">
                            <span className="h-2 w-2 rounded-full bg-harbor" />
                            {shipment.status}
                          </span>
                        </td>
                        <td>{formatEta(shipment.eta)} UTC</td>
                        <td>
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-24 rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className="h-2 rounded-full bg-signal"
                                style={{ width: `${shipment.delay_probability}%` }}
                              />
                            </div>
                            {shipment.delay_probability}%
                          </div>
                        </td>
                        <td>
                          <span className={clsx("rounded-lg px-2 py-1 text-xs font-semibold", riskColors[shipment.risk_level])}>
                            {shipment.risk_level}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section id="risks" className="scroll-mt-6">
              <ShipmentIntel
                shipment={selected}
                recommendations={recommendations}
                canManage={user.role === "Admin"}
                onEscalate={handleEscalateShipment}
              />
            </section>
          </div>

          <div id="analytics" className="mt-6 scroll-mt-6 grid gap-6 xl:grid-cols-[1fr_1fr_0.9fr]">
            <ChartPanel title="Delay & Risk Trend" icon={<BarChart3 size={18} />}>
              <ResponsiveContainer width="100%" height={230}>
                <AreaChart data={delayTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="id" />
                  <YAxis />
                  <Tooltip />
                  <Area type="monotone" dataKey="delay" stroke="#f97316" fill="#fed7aa" />
                  <Area type="monotone" dataKey="risk" stroke="#0f766e" fill="#99f6e4" />
                </AreaChart>
              </ResponsiveContainer>
            </ChartPanel>

            <ChartPanel title="Lane Efficiency" icon={<ShipWheel size={18} />}>
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={analytics.lane_performance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="lane" hide />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="score" radius={[6, 6, 0, 0]} fill="#2563eb" />
                </BarChart>
              </ResponsiveContainer>
            </ChartPanel>

            <ChartPanel title="Risk Mix" icon={<AlertTriangle size={18} />}>
              <ResponsiveContainer width="100%" height={230}>
                <PieChart>
                  <Pie dataKey="value" data={analytics.risk_distribution} innerRadius={58} outerRadius={86} paddingAngle={3}>
                    {analytics.risk_distribution.map((entry, index) => (
                      <Cell key={entry.name} fill={chartPalette[index % chartPalette.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </ChartPanel>
          </div>

          <section id="tracking" className="mt-6 scroll-mt-6 rounded-lg border border-slate-200 bg-white p-4 shadow-panel dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <MapPin size={18} />
              Tracking Timeline
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {selected.history.map((event) => (
                <div
                  key={`${event.timestamp}-${event.event}`}
                  className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800"
                >
                  <p className="font-semibold">{event.event}</p>
                  <p className="mt-1 text-slate-500 dark:text-slate-400">{event.location}</p>
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{event.timestamp}</p>
                </div>
              ))}
            </div>
          </section>

          <div id="assistant" className="scroll-mt-6">
            <AssistantPanel
              messages={messages}
              prompt={prompt}
              setPrompt={setPrompt}
              sendMessage={sendMessage}
              loading={loading}
            />
          </div>
        </section>
      </div>
    </main>
  );
}

function Kpi({
  title,
  value,
  icon,
  tone
}: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  tone: "teal" | "orange" | "blue" | "green";
}) {
  const toneClass = {
    teal: "bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
    orange: "bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
    blue: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
    green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
  }[tone];

  return (
    <article className="rounded-lg border border-slate-200 bg-white p-4 shadow-panel dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500 dark:text-slate-400">{title}</p>
        <span className={clsx("grid h-9 w-9 place-items-center rounded-lg", toneClass)}>{icon}</span>
      </div>
      <div className="mt-4 text-3xl font-semibold">{value}</div>
    </article>
  );
}

function ShipmentIntel({
  shipment,
  recommendations,
  canManage,
  onEscalate
}: {
  shipment: Shipment;
  recommendations: string[];
  canManage: boolean;
  onEscalate: () => void;
}) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-panel dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{shipment.shipment_id} Intelligence</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {shipment.carrier} · {shipment.mode} · {shipment.current_location}
          </p>
        </div>
        <span className={clsx("rounded-lg px-2 py-1 text-xs font-semibold", riskColors[shipment.risk_level])}>
          {shipment.risk_level}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <Metric label="Risk score" value={`${shipment.risk_score}/100`} />
        <Metric label="Route efficiency" value={`${shipment.route_efficiency}%`} />
        <Metric label="Weather impact" value={`${shipment.weather_impact}%`} />
        <Metric label="Customs risk" value={`${shipment.customs_risk}%`} />
      </div>

      <div className="mt-5 rounded-lg bg-slate-100 p-4 dark:bg-slate-950">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <MapPin size={17} />
          Route map
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {shipment.route.map((stop, index) => (
            <div key={stop} className="flex items-center gap-2">
              <span className="rounded-lg bg-white px-3 py-1 text-xs font-semibold shadow-sm dark:bg-slate-800">{stop}</span>
              {index < shipment.route.length - 1 && <span className="h-px w-6 bg-slate-300 dark:bg-slate-700" />}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5">
        <h4 className="text-sm font-semibold">Live alerts</h4>
        <div className="mt-2 space-y-2">
          {shipment.alerts.map((alert) => (
            <div key={alert} className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-800 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-200">
              {alert}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5">
        <h4 className="text-sm font-semibold">Recommended actions</h4>
        <ul className="mt-2 space-y-2 text-sm text-slate-600 dark:text-slate-300">
          {recommendations.map((recommendation) => (
            <li key={recommendation} className="flex gap-2">
              <CheckCircle2 className="mt-0.5 shrink-0 text-harbor" size={16} />
              {recommendation}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-5 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Role-controlled action</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {canManage ? "Admins can update operational status." : "Business users have read-only shipment access."}
            </p>
          </div>
          <button
            onClick={onEscalate}
            disabled={!canManage}
            className={clsx(
              "inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition",
              canManage
                ? "bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-950"
                : "cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
            )}
          >
            <ShieldAlert size={15} />
            Mark exception
          </button>
        </div>
      </div>
    </section>
  );
}

function LoginScreen({ onLogin }: { onLogin: (email: string, password: string) => Promise<void> }) {
  const [email, setEmail] = useState("admin@logirisk.ai");
  const [password, setPassword] = useState("Admin@123");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await onLogin(email, password);
    } catch {
      setError("Invalid email or password.");
    } finally {
      setLoading(false);
    }
  }

  function useDemoAccount(kind: "admin" | "business") {
    if (kind === "admin") {
      setEmail("admin@logirisk.ai");
      setPassword("Admin@123");
      return;
    }
    setEmail("planner@logirisk.ai");
    setPassword("Business@123");
  }

  return (
    <main className="grid min-h-screen bg-slate-50 text-slate-950 dark:bg-slate-950 dark:text-slate-100 lg:grid-cols-[1fr_460px]">
      <section className="hidden border-r border-slate-200 bg-slate-900 px-10 py-10 text-white dark:border-slate-800 lg:flex lg:flex-col lg:justify-between">
        <div>
          <div className="inline-flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-harbor">
              <Truck size={22} />
            </div>
            <div>
              <h1 className="text-lg font-semibold">LogiRisk AI</h1>
              <p className="text-sm text-slate-300">Secure logistics intelligence</p>
            </div>
          </div>
          <div className="mt-16 max-w-2xl">
            <p className="text-sm font-medium text-teal-300">Authentication & roles</p>
            <h2 className="mt-3 text-4xl font-semibold tracking-normal">Protect shipment decisions by user responsibility.</h2>
            <p className="mt-4 text-base leading-7 text-slate-300">
              Admin users can manage operational status changes. Business users can monitor shipments, review analytics,
              and ask the AI assistant without modifying shipment state.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg border border-white/10 p-4">
            <p className="font-semibold">Admin</p>
            <p className="mt-1 text-slate-300">Full operational control</p>
          </div>
          <div className="rounded-lg border border-white/10 p-4">
            <p className="font-semibold">Business user</p>
            <p className="mt-1 text-slate-300">Read-only intelligence</p>
          </div>
        </div>
      </section>

      <section className="flex items-center justify-center px-4 py-8">
        <form
          onSubmit={submit}
          className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-5 shadow-panel dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-teal-50 text-harbor dark:bg-teal-950">
              <Lock size={19} />
            </div>
            <div>
              <h2 className="text-xl font-semibold">Secure login</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">Choose a demo role to enter the dashboard.</p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => useDemoAccount("admin")}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Admin
            </button>
            <button
              type="button"
              onClick={() => useDemoAccount("business")}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Business user
            </button>
          </div>

          <label className="mt-5 block text-sm font-medium">
            Email
            <input
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-2 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-harbor dark:border-slate-700 dark:bg-slate-950"
            />
          </label>

          <label className="mt-4 block text-sm font-medium">
            Password
            <input
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              type="password"
              className="mt-2 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-harbor dark:border-slate-700 dark:bg-slate-950"
            />
          </label>

          {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="mt-5 h-10 w-full rounded-lg bg-harbor text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-wait disabled:opacity-70"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>

          <div className="mt-4 rounded-lg bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-300">
            Demo credentials: admin@logirisk.ai / Admin@123 or planner@logirisk.ai / Business@123
          </div>
        </form>
      </section>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
    </div>
  );
}

function ChartPanel({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-panel dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
        {icon}
        {title}
      </div>
      {children}
    </section>
  );
}

function AssistantPanel({
  messages,
  prompt,
  setPrompt,
  sendMessage,
  loading
}: {
  messages: ChatMessage[];
  prompt: string;
  setPrompt: (value: string) => void;
  sendMessage: (value?: string) => void;
  loading: boolean;
}) {
  return (
    <section className="mt-6 rounded-lg border border-slate-200 bg-white p-4 shadow-panel dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bot className="text-harbor" size={20} />
          <h3 className="text-lg font-semibold">AI Logistics Assistant</h3>
        </div>
        <div className="hidden gap-2 md:flex">
          {["High customs risk", "Explain S-104", "Mitigation strategy"].map((item) => (
            <button
              key={item}
              onClick={() => sendMessage(item)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="max-h-80 overflow-y-auto rounded-lg bg-slate-100 p-3 dark:bg-slate-950">
          <div className="space-y-3">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={clsx(
                  "max-w-[86%] rounded-lg px-3 py-2 text-sm",
                  message.role === "user"
                    ? "ml-auto bg-harbor text-white"
                    : "bg-white text-slate-700 shadow-sm dark:bg-slate-800 dark:text-slate-200"
                )}
              >
                <p>{message.content}</p>
                {message.confidence && (
                  <p className="mt-1 text-xs opacity-70">Confidence {Math.round(message.confidence * 100)}%</p>
                )}
              </div>
            ))}
            {loading && <div className="w-fit rounded-lg bg-white px-3 py-2 text-sm dark:bg-slate-800">Thinking...</div>}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
          <p className="text-sm font-semibold">Executive focus</p>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Ask about likely delays, risk drivers, similar incidents, mitigation options, or customer-facing summaries.
          </p>
          <div className="mt-4 flex gap-2">
            <input
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") sendMessage();
              }}
              placeholder="Ask a logistics question"
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-harbor dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              onClick={() => sendMessage()}
              className="grid h-10 w-10 place-items-center rounded-lg bg-harbor text-white transition hover:bg-teal-700"
              aria-label="Send message"
            >
              <Send size={17} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
