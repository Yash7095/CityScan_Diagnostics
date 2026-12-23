import { useEffect, useState } from "react";
import { api } from "../api";

type DashboardData = {
  patientsToday: number;
  waiting: number;
  inProgress: number;
  completed: number;
  avgWait: number;
  resourcesFree: number;
  resourcesTotal: number;
  resourcesBusy: number;
  resourcesDown: number;
  longWaits: { full_name: string; token: string; service_name: string; waitMinutes: number }[];
  bottlenecks: { service: string; waiting: number; available: number; unavailable: number }[];
  serviceLoad: { name: string; waiting: string; in_progress: string }[];
  activity: { id: number; message: string; created_at: string }[];
  missed: { id: number; full_name: string; token: string; service_name: string }[];
};

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");

  async function load() {
    try {
      setData(await api<DashboardData>("/api/dashboard"));
      setError("");
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, []);

  async function rejoin(id: number) {
    await api(`/api/queue-items/${id}/rejoin`, { method: "POST" });
    await load();
  }

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p>Loading dashboard...</p>;

  return (
    <div>
      <h1 className="page-title">Today at the centre</h1>
      <p className="muted">Live view of waiting time, queues and resource pressure.</p>
      <div className="cards">
        <div className="card">Patients today<strong>{data.patientsToday}</strong></div>
        <div className="card">Waiting<strong>{data.waiting}</strong></div>
        <div className="card">In progress<strong>{data.inProgress}</strong></div>
        <div className="card">Completed tests<strong>{data.completed}</strong></div>
        <div className="card">Average wait<strong>{data.avgWait} min</strong></div>
        <div className="card">Resources free<strong>{data.resourcesFree}/{data.resourcesTotal}</strong></div>
      </div>
      <div className="grid-2">
        <section className="panel">
          <h3>Service load</h3>
          <table>
            <thead>
              <tr><th>Service</th><th>Waiting</th><th>In progress</th></tr>
            </thead>
            <tbody>
              {data.serviceLoad.map((row) => (
                <tr key={row.name}>
                  <td>{row.name}</td>
                  <td>{row.waiting}</td>
                  <td>{row.in_progress}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="panel">
          <h3>Bottlenecks</h3>
          {data.bottlenecks.length === 0 && <p className="muted">No major bottleneck right now.</p>}
          {data.bottlenecks.map((item) => (
            <p key={item.service}>
              {item.service}: {item.waiting} waiting, {item.available} free
              {item.unavailable ? `, ${item.unavailable} down` : ""}
            </p>
          ))}
          <h3>Long waits</h3>
          {data.longWaits.length === 0 && <p className="muted">Nobody has crossed 60 minutes.</p>}
          {data.longWaits.map((item) => (
            <p key={item.token + item.service_name}>
              {item.full_name} ({item.token}) waiting {item.waitMinutes} min for {item.service_name}
            </p>
          ))}
        </section>
      </div>
      <div className="grid-2" style={{ marginTop: 16 }}>
        <section className="panel">
          <h3>Missed patients</h3>
          {data.missed.length === 0 && <p className="muted">No missed patients.</p>}
          {data.missed.map((item) => (
            <div className="row" key={item.id} style={{ marginBottom: 8 }}>
              <span>{item.full_name} · {item.token} · {item.service_name}</span>
              <button onClick={() => rejoin(item.id)}>Rejoin queue</button>
            </div>
          ))}
        </section>
        <section className="panel">
          <h3>Recent activity</h3>
          {data.activity.map((item) => (
            <p key={item.id}>{item.message}</p>
          ))}
        </section>
      </div>
    </div>
  );
}
