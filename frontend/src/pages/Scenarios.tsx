import { useState } from "react";
import { api } from "../api";

export default function Scenarios() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function run(name: string) {
    try {
      const result = await api<{
        message: string;
        token?: string;
        tokens?: string[];
      }>(`/api/scenarios/${name}`, {
        method: "POST",
      });
      const extra = result.token
        ? ` Token: ${result.token}`
        : result.tokens
          ? ` Tokens: ${result.tokens.join(", ")}`
          : "";
      setMessage(result.message + extra);
      setError("");
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1 className="page-title">Scenario demo</h1>
      <p className="muted">
        Use these buttons to show how the centre reacts when the day does not go
        as planned.
      </p>
      {error && <p className="error">{error}</p>}
      {message && <p className="success">{message}</p>}
      <div className="grid-2">
        <section className="panel stack">
          <h3>Urgent arrival</h3>
          <p>
            Staff marks a new patient urgent. They move ahead of normal waiting
            patients.
          </p>
          <button onClick={() => run("urgent")}>Add urgent patient</button>
        </section>
        <section className="panel stack">
          <h3>Machine down</h3>
          <p>
            CT scanner goes offline. New CT patients cannot be called until it
            is restored.
          </p>
          <button onClick={() => run("machine-down")}>
            Take CT scanner down
          </button>
        </section>
        <section className="panel stack">
          <h3>Doctor delay</h3>
          <p>
            Dr. Arjun Rao is marked unavailable, same as a late arrival for a
            shift.
          </p>
          <button onClick={() => run("doctor-delay")}>
            Mark doctor delayed
          </button>
        </section>
        <section className="panel stack">
          <h3>Walk-in burst</h3>
          <p>
            Three walk-in patients arrive together and join different queues.
          </p>
          <button onClick={() => run("burst")}>Add three walk-ins</button>
        </section>
      </div>
      <section className="panel" style={{ marginTop: 16 }}>
        <h3>Other cases already in the sample day</h3>
        <p>Q-003 has waited more than 60 minutes, so fairness boost applies.</p>
        <p>
          Q-005 has blood test done, ultrasound waiting, consultation blocked.
        </p>
        <p>Q-008 is a late appointment and does not jump the queue.</p>
        <p>MRI Room 1 starts as unavailable.</p>
        {/* <p className="muted">To reset the sample day, run npm run db:setup and npm run db:seed in the backend folder.</p> */}
      </section>
    </div>
  );
}
