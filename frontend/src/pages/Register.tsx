import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";

type Patient = { id: number; full_name: string; phone: string };
type Service = { id: number; code: string; name: string; duration_min: number };
type Appointment = { id: number; patient_id: number; scheduled_at: string; status: string; full_name: string };

export default function Register() {
  const [phone, setPhone] = useState("");
  const [found, setFound] = useState<Patient | null>(null);
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState("Female");
  const [services, setServices] = useState<Service[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [appointmentId, setAppointmentId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<Service[]>("/api/services").then(setServices);
    api<Appointment[]>("/api/appointments?status=SCHEDULED").then(setAppointments);
  }, []);

  async function search(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    const rows = await api<Patient[]>(`/api/patients?phone=${phone}`);
    if (rows[0]) {
      setFound(rows[0]);
      setFullName(rows[0].full_name);
    } else {
      setFound(null);
      setError("No patient found with this phone. Register below.");
    }
  }

  async function register(e: FormEvent) {
    e.preventDefault();
    try {
      const patient = await api<Patient>("/api/patients", {
        method: "POST",
        body: JSON.stringify({ fullName, phone, gender })
      });
      setFound(patient);
      setMessage("Patient registered.");
      setError("");
    } catch (err: any) {
      setError(err.message);
    }
  }

  function toggle(code: string) {
    setSelected((prev) => prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]);
  }

  async function checkIn() {
    if (!found) return;
    try {
      const visit = await api<{ token: string }>("/api/visits", {
        method: "POST",
        body: JSON.stringify({
          patientId: found.id,
          appointmentId: appointmentId ? Number(appointmentId) : undefined,
          serviceCodes: selected
        })
      });
      setMessage(`Checked in. Token ${visit.token}`);
      setError("");
      setSelected([]);
    } catch (err: any) {
      setError(err.message);
    }
  }

  const patientAppointments = appointments.filter((a) => found && a.patient_id === found.id);

  return (
    <div>
      <h1 className="page-title">Registration and check-in</h1>
      <p className="muted">Find a patient by phone, register if needed, then attach today's tests.</p>
      {error && <p className="error">{error}</p>}
      {message && <p className="success">{message}</p>}
      <div className="grid-2">
        <section className="panel stack">
          <h3>Find patient</h3>
          <form className="row" onSubmit={search}>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" />
            <button type="submit">Search</button>
          </form>
          <h3>Register new patient</h3>
          <form className="stack" onSubmit={register}>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full name" required />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" required />
            <select value={gender} onChange={(e) => setGender(e.target.value)}>
              <option>Female</option>
              <option>Male</option>
              <option>Other</option>
            </select>
            <button type="submit">Register</button>
          </form>
        </section>
        <section className="panel stack">
          <h3>Create visit</h3>
          {!found && <p className="muted">Select or register a patient first.</p>}
          {found && <p>{found.full_name} · {found.phone}</p>}
          {patientAppointments.length > 0 && (
            <select value={appointmentId} onChange={(e) => setAppointmentId(e.target.value)}>
              <option value="">Walk-in visit</option>
              {patientAppointments.map((a) => (
                <option key={a.id} value={a.id}>
                  Appointment {new Date(a.scheduled_at).toLocaleString()}
                </option>
              ))}
            </select>
          )}
          <div className="stack">
            {services.map((service) => (
              <label key={service.code} className="row">
                <input
                  type="checkbox"
                  checked={selected.includes(service.code)}
                  onChange={() => toggle(service.code)}
                />
                {service.name} ({service.duration_min} min)
              </label>
            ))}
          </div>
          <p className="muted">If consultation is booked with tests, it waits until those tests are done.</p>
          <button disabled={!found || selected.length === 0} onClick={checkIn}>Check in</button>
        </section>
      </div>
    </div>
  );
}
