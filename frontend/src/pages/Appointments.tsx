import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";

type Patient = { id: number; full_name: string; phone: string };
type Appointment = {
  id: number;
  full_name: string;
  phone: string;
  scheduled_at: string;
  status: string;
};

export default function Appointments() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [rows, setRows] = useState<Appointment[]>([]);
  const [patientId, setPatientId] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const query = status ? `?status=${status}` : "";
    setRows(await api<Appointment[]>(`/api/appointments${query}`));
    setPatients(await api<Patient[]>("/api/patients"));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [status]);

  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/api/appointments", {
        method: "POST",
        body: JSON.stringify({ patientId: Number(patientId), scheduledAt })
      });
      setPatientId("");
      setScheduledAt("");
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function act(id: number, action: "cancel" | "no-show") {
    await api(`/api/appointments/${id}/${action}`, { method: "POST" });
    await load();
  }

  return (
    <div>
      <h1 className="page-title">Appointments</h1>
      <p className="muted">Book a slot, cancel it, or mark a no-show. Check-in happens on the registration page.</p>
      {error && <p className="error">{error}</p>}
      <section className="panel" style={{ marginBottom: 16 }}>
        <form className="row" onSubmit={create}>
          <select value={patientId} onChange={(e) => setPatientId(e.target.value)} required>
            <option value="">Select patient</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>{p.full_name} ({p.phone})</option>
            ))}
          </select>
          <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} required />
          <button type="submit">Create appointment</button>
        </form>
      </section>
      <section className="panel">
        <div className="row" style={{ marginBottom: 12 }}>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="CHECKED_IN">Checked in</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="NO_SHOW">No show</option>
          </select>
        </div>
        <table>
          <thead>
            <tr><th>Patient</th><th>Time</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.full_name}<br /><span className="muted">{row.phone}</span></td>
                <td>{new Date(row.scheduled_at).toLocaleString()}</td>
                <td>{row.status}</td>
                <td className="row">
                  {row.status === "SCHEDULED" && (
                    <>
                      <button className="secondary" onClick={() => act(row.id, "cancel")}>Cancel</button>
                      <button className="warn" onClick={() => act(row.id, "no-show")}>No show</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
