import { useEffect, useState } from "react";
import { api } from "../api";

type QueueResponse = {
  service: { id: number; name: string; duration_min: number };
  resources: { id: number; name: string; status: string }[];
  inProgress: { id: number; full_name: string; token: string; resource_name: string; priority: string }[];
  waiting: {
    id: number;
    visit_id: number;
    full_name: string;
    token: string;
    phone: string;
    priority: string;
    visit_type: string;
    waitMinutes: number;
    etaMinutes: number;
    reason: string;
    position: number;
  }[];
}[];

export default function Queues() {
  const [queues, setQueues] = useState<QueueResponse>([]);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");

  async function load() {
    try {
      setQueues(await api<QueueResponse>("/api/queues"));
      setError("");
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, []);

  async function callNext(serviceId: number) {
    try {
      await api(`/api/queues/${serviceId}/call-next`, { method: "POST" });
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function complete(id: number) {
    await api(`/api/queue-items/${id}/complete`, { method: "POST" });
    await load();
  }

  async function missed(id: number) {
    await api(`/api/queue-items/${id}/missed`, { method: "POST" });
    await load();
  }

  async function toggleUrgent(visitId: number, urgent: boolean) {
    await api(`/api/visits/${visitId}/urgent`, {
      method: "POST",
      body: JSON.stringify({ urgent })
    });
    await load();
  }

  const visible = queues.filter((q) => filter === "all" || String(q.service.id) === filter);

  return (
    <div>
      <h1 className="page-title">Live queues</h1>
      <p className="muted">Call the next patient, complete a test, or mark someone missed.</p>
      {error && <p className="error">{error}</p>}
      <div className="row" style={{ marginBottom: 16 }}>
        <button className={filter === "all" ? "" : "secondary"} onClick={() => setFilter("all")}>All</button>
        {queues.map((q) => (
          <button
            key={q.service.id}
            className={filter === String(q.service.id) ? "" : "secondary"}
            onClick={() => setFilter(String(q.service.id))}
          >
            {q.service.name}
          </button>
        ))}
      </div>
      {visible.map((queue) => (
        <section className="panel service-block" key={queue.service.id}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div>
              <h3 style={{ margin: 0 }}>{queue.service.name}</h3>
              <p className="muted">
                {queue.waiting.length} waiting · {queue.inProgress.length} in progress · {queue.service.duration_min} min
              </p>
            </div>
            <button onClick={() => callNext(queue.service.id)}>Call next</button>
          </div>
          {queue.inProgress.length > 0 && (
            <table>
              <thead>
                <tr><th>Now serving</th><th>Token</th><th>Resource</th><th></th></tr>
              </thead>
              <tbody>
                {queue.inProgress.map((item) => (
                  <tr key={item.id}>
                    <td>{item.full_name} {item.priority === "URGENT" && <span className="tag urgent">Urgent</span>}</td>
                    <td>{item.token}</td>
                    <td>{item.resource_name}</td>
                    <td className="row">
                      <button onClick={() => complete(item.id)}>Complete</button>
                      <button className="warn" onClick={() => missed(item.id)}>Missed</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <table>
            <thead>
              <tr>
                <th>Pos</th><th>Patient</th><th>Wait</th><th>ETA</th><th>Why this order</th><th></th>
              </tr>
            </thead>
            <tbody>
              {queue.waiting.map((item) => (
                <tr key={item.id}>
                  <td>{item.position}</td>
                  <td>
                    {item.full_name}<br />
                    <span className="muted">{item.token} · {item.visit_type === "WALK_IN" ? "Walk-in" : "Appointment"}</span>
                    {item.priority === "URGENT" && <> <span className="tag urgent">Urgent</span></>}
                  </td>
                  <td>{item.waitMinutes} min</td>
                  <td>{item.etaMinutes} min</td>
                  <td>{item.reason}</td>
                  <td className="row">
                    {item.priority === "URGENT" ? (
                      <button className="secondary" onClick={() => toggleUrgent(item.visit_id, false)}>Mark normal</button>
                    ) : (
                      <button className="warn" onClick={() => toggleUrgent(item.visit_id, true)}>Mark urgent</button>
                    )}
                    <button className="secondary" onClick={() => missed(item.id)}>Missed</button>
                  </td>
                </tr>
              ))}
              {queue.waiting.length === 0 && (
                <tr><td colSpan={6} className="muted">No one waiting.</td></tr>
              )}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
