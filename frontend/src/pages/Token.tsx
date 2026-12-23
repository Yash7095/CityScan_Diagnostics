import { useState, type FormEvent } from "react";
import { api } from "../api";

type Track = {
  visit: { token: string; full_name: string; priority: string; status: string };
  steps: { id: number; service_name: string; status: string; resource_name: string | null }[];
  current: { service_name: string; status: string } | null;
  position: number | null;
  etaMinutes: number | null;
  reason: string | null;
};

export default function Token() {
  const [token, setToken] = useState("Q-005");
  const [data, setData] = useState<Track | null>(null);
  const [error, setError] = useState("");

  async function search(e: FormEvent) {
    e.preventDefault();
    try {
      setData(await api<Track>(`/api/visits/token/${token.trim()}`));
      setError("");
    } catch (err: any) {
      setData(null);
      setError(err.message);
    }
  }

  return (
    <div>
      <h1 className="page-title">Patient token</h1>
      <p className="muted">Patients can check where they are, what is next, and how long it may take.</p>
      <form className="row" onSubmit={search}>
        <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Token e.g. Q-005" />
        <button type="submit">Check status</button>
      </form>
      {error && <p className="error">{error}</p>}
      {data && (
        <section className="panel" style={{ marginTop: 16 }}>
          <h3>{data.visit.full_name} · {data.visit.token}</h3>
          <p>Visit status: {data.visit.status} {data.visit.priority === "URGENT" && <span className="tag urgent">Urgent</span>}</p>
          {data.current && <p>Current step: {data.current.service_name} ({data.current.status})</p>}
          {data.position && <p>Queue position: {data.position}</p>}
          {data.etaMinutes != null && <p>Expected wait: {data.etaMinutes} min</p>}
          {data.reason && <p>Queue note: {data.reason}</p>}
          <table>
            <thead>
              <tr><th>Step</th><th>Status</th><th>Where</th></tr>
            </thead>
            <tbody>
              {data.steps.map((step) => (
                <tr key={step.id}>
                  <td>{step.service_name}</td>
                  <td>{step.status}</td>
                  <td>{step.resource_name || (step.status === "BLOCKED" ? "Wait for earlier tests" : "-")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
