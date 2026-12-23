import { useEffect, useState } from "react";
import { api } from "../api";

type Resource = {
  id: number;
  name: string;
  kind: string;
  status: string;
  service_names: string[];
  current_patient: string | null;
  current_service: string | null;
};

export default function Resources() {
  const [rows, setRows] = useState<Resource[]>([]);
  const [error, setError] = useState("");

  async function load() {
    try {
      setRows(await api<Resource[]>("/api/resources"));
      setError("");
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function setStatus(id: number, available: boolean) {
    try {
      await api(`/api/resources/${id}/${available ? "available" : "unavailable"}`, { method: "POST" });
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1 className="page-title">Doctors and stations</h1>
      <p className="muted">Mark a doctor delayed or a machine down. Busy resources must finish the current patient first.</p>
      {error && <p className="error">{error}</p>}
      <section className="panel">
        <table>
          <thead>
            <tr><th>Name</th><th>Type</th><th>Services</th><th>Status</th><th>Current patient</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td>{row.kind === "DOCTOR" ? "Doctor" : "Station"}</td>
                <td>{(row.service_names || []).join(", ")}</td>
                <td>
                  <span className={`tag ${row.status === "AVAILABLE" ? "ok" : row.status === "BUSY" ? "wait" : "urgent"}`}>
                    {row.status}
                  </span>
                </td>
                <td>{row.current_patient ? `${row.current_patient} · ${row.current_service}` : "-"}</td>
                <td>
                  {row.status === "UNAVAILABLE" ? (
                    <button onClick={() => setStatus(row.id, true)}>Restore</button>
                  ) : (
                    <button className="secondary" onClick={() => setStatus(row.id, false)}>Mark unavailable</button>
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
