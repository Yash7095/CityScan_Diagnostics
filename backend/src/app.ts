import express from "express";
import cors from "cors";
import { pool, query } from "./db";
import { estimateEtaMinutes, queueReason, sortQueue, waitMinutes } from "./queue";

export const app = express();
app.use(cors());
app.use(express.json());

async function logActivity(message: string) {
  await query("INSERT INTO activity_log (message) VALUES ($1)", [message]);
}

async function nextToken() {
  const result = await query<{ count: string }>("SELECT COUNT(*)::text AS count FROM visits");
  const n = Number(result.rows[0].count) + 1;
  return `Q-${String(n).padStart(3, "0")}`;
}

async function getServiceMap() {
  const result = await query<{ id: number; code: string; name: string; duration_min: number }>(
    "SELECT id, code, name, duration_min FROM services"
  );
  return result.rows;
}

async function unblockReadyServices(visitId: number) {
  const rows = await query<{
    id: number;
    status: string;
    code: string;
  }>(
    `SELECT vs.id, vs.status, s.code
     FROM visit_services vs
     JOIN services s ON s.id = vs.service_id
     WHERE vs.visit_id = $1
     ORDER BY vs.sequence_no`,
    [visitId]
  );

  const diagnosticsDone = rows.rows
    .filter((r) => r.code !== "CONSULT")
    .every((r) => r.status === "COMPLETED" || r.status === "MISSED");

  for (const row of rows.rows) {
    if (row.code === "CONSULT" && row.status === "BLOCKED" && diagnosticsDone) {
      await query(
        "UPDATE visit_services SET status = 'WAITING', queued_at = NOW() WHERE id = $1",
        [row.id]
      );
    }
  }

  const remaining = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM visit_services
     WHERE visit_id = $1 AND status NOT IN ('COMPLETED', 'MISSED')`,
    [visitId]
  );
  if (Number(remaining.rows[0].count) === 0) {
    await query("UPDATE visits SET status = 'COMPLETED' WHERE id = $1", [visitId]);
  }
}

async function loadQueueRows(serviceId?: number) {
  const params: any[] = [];
  let where = "vs.status = 'WAITING'";
  if (serviceId) {
    params.push(serviceId);
    where += " AND vs.service_id = $1";
  }
  const result = await query<any>(
    `SELECT vs.id, vs.visit_id, vs.service_id, vs.status, vs.queued_at, vs.resource_id,
            v.token, v.priority, v.visit_type, v.arrival_type, v.checked_in_at, v.patient_id,
            p.full_name, p.phone, s.name AS service_name, s.duration_min, s.code
     FROM visit_services vs
     JOIN visits v ON v.id = vs.visit_id
     JOIN patients p ON p.id = v.patient_id
     JOIN services s ON s.id = vs.service_id
     WHERE ${where}`,
    params
  );
  return result.rows.map((row) => ({
    ...row,
    visitType: row.visit_type,
    arrivalType: row.arrival_type,
    queuedAt: row.queued_at
  }));
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/services", async (_req, res) => {
  const result = await query("SELECT * FROM services ORDER BY id");
  res.json(result.rows);
});

app.get("/api/patients", async (req, res) => {
  const phone = String(req.query.phone || "").trim();
  const q = String(req.query.q || "").trim();
  if (phone) {
    const result = await query("SELECT * FROM patients WHERE phone = $1", [phone]);
    return res.json(result.rows);
  }
  if (q) {
    const result = await query(
      "SELECT * FROM patients WHERE full_name ILIKE $1 OR phone ILIKE $1 ORDER BY full_name LIMIT 20",
      [`%${q}%`]
    );
    return res.json(result.rows);
  }
  const result = await query("SELECT * FROM patients ORDER BY id DESC LIMIT 50");
  res.json(result.rows);
});

app.post("/api/patients", async (req, res) => {
  const { fullName, phone, gender, dateOfBirth } = req.body;
  if (!fullName || !phone) {
    return res.status(400).json({ error: "Name and phone are required" });
  }
  try {
    const result = await query(
      `INSERT INTO patients (full_name, phone, gender, date_of_birth)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [fullName, phone, gender || null, dateOfBirth || null]
    );
    await logActivity(`Registered patient ${fullName}`);
    res.status(201).json(result.rows[0]);
  } catch (err: any) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "Patient with this phone already exists" });
    }
    throw err;
  }
});

app.get("/api/appointments", async (req, res) => {
  const status = String(req.query.status || "");
  const params: any[] = [];
  let where = "1=1";
  if (status) {
    params.push(status);
    where += " AND a.status = $1";
  }
  const result = await query(
    `SELECT a.*, p.full_name, p.phone
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id
     WHERE ${where}
     ORDER BY a.scheduled_at`,
    params
  );
  res.json(result.rows);
});

app.post("/api/appointments", async (req, res) => {
  const { patientId, scheduledAt } = req.body;
  if (!patientId || !scheduledAt) {
    return res.status(400).json({ error: "Patient and time are required" });
  }
  const result = await query(
    `INSERT INTO appointments (patient_id, scheduled_at, status)
     VALUES ($1, $2, 'SCHEDULED') RETURNING *`,
    [patientId, scheduledAt]
  );
  await logActivity("Appointment created");
  res.status(201).json(result.rows[0]);
});

app.post("/api/appointments/:id/cancel", async (req, res) => {
  const result = await query(
    "UPDATE appointments SET status = 'CANCELLED' WHERE id = $1 AND status = 'SCHEDULED' RETURNING *",
    [req.params.id]
  );
  if (!result.rows[0]) return res.status(400).json({ error: "Appointment cannot be cancelled" });
  await logActivity("Appointment cancelled");
  res.json(result.rows[0]);
});

app.post("/api/appointments/:id/no-show", async (req, res) => {
  const result = await query(
    "UPDATE appointments SET status = 'NO_SHOW' WHERE id = $1 AND status = 'SCHEDULED' RETURNING *",
    [req.params.id]
  );
  if (!result.rows[0]) return res.status(400).json({ error: "Appointment cannot be marked no-show" });
  await logActivity("Appointment marked as no-show");
  res.json(result.rows[0]);
});

app.post("/api/visits", async (req, res) => {
  const { patientId, appointmentId, serviceCodes, arrivalType } = req.body;
  if (!patientId || !Array.isArray(serviceCodes) || serviceCodes.length === 0) {
    return res.status(400).json({ error: "Patient and at least one service are required" });
  }

  const services = await getServiceMap();
  const selected = serviceCodes
    .map((code: string) => services.find((s) => s.code === code))
    .filter((s): s is { id: number; code: string; name: string; duration_min: number } => Boolean(s));
  if (selected.length !== serviceCodes.length) {
    return res.status(400).json({ error: "Unknown service selected" });
  }

  const visitType = appointmentId ? "APPOINTMENT" : "WALK_IN";
  let resolvedArrival = arrivalType || (appointmentId ? "ON_TIME" : "WALK_IN");

  if (appointmentId) {
    const appt = await query<any>("SELECT * FROM appointments WHERE id = $1", [appointmentId]);
    if (!appt.rows[0] || appt.rows[0].status !== "SCHEDULED") {
      return res.status(400).json({ error: "Appointment is not available for check-in" });
    }
    const scheduled = new Date(appt.rows[0].scheduled_at).getTime();
    const now = Date.now();
    if (!arrivalType) {
      if (now < scheduled - 20 * 60000) resolvedArrival = "EARLY";
      else if (now > scheduled + 15 * 60000) resolvedArrival = "LATE";
      else resolvedArrival = "ON_TIME";
    }
    await query("UPDATE appointments SET status = 'CHECKED_IN' WHERE id = $1", [appointmentId]);
  }

  const token = await nextToken();
  const visit = await query<any>(
    `INSERT INTO visits (patient_id, appointment_id, token, visit_type, priority, status, arrival_type)
     VALUES ($1, $2, $3, $4, 'NORMAL', 'ACTIVE', $5) RETURNING *`,
    [patientId, appointmentId || null, token, visitType, resolvedArrival]
  );

  const hasConsult = selected.some((s) => s.code === "CONSULT");
  const hasDiagnostics = selected.some((s) => s.code !== "CONSULT");
  let seq = 1;
  for (const service of selected) {
    const blocked = service.code === "CONSULT" && hasConsult && hasDiagnostics;
    await query(
      `INSERT INTO visit_services (visit_id, service_id, sequence_no, status, queued_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [visit.rows[0].id, service.id, seq, blocked ? "BLOCKED" : "WAITING", blocked ? null : new Date()]
    );
    seq += 1;
  }

  const patient = await query<any>("SELECT full_name FROM patients WHERE id = $1", [patientId]);
  await logActivity(`${patient.rows[0].full_name} checked in with token ${token}`);
  res.status(201).json({ ...visit.rows[0], token });
});

app.post("/api/visits/:id/urgent", async (req, res) => {
  const urgent = req.body.urgent !== false;
  const result = await query<any>(
    "UPDATE visits SET priority = $1 WHERE id = $2 AND status = 'ACTIVE' RETURNING *",
    [urgent ? "URGENT" : "NORMAL", req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: "Visit not found" });
  await logActivity(`Visit ${result.rows[0].token} marked ${urgent ? "urgent" : "normal"} by staff`);
  res.json(result.rows[0]);
});

app.get("/api/visits/token/:token", async (req, res) => {
  const visit = await query<any>(
    `SELECT v.*, p.full_name, p.phone
     FROM visits v JOIN patients p ON p.id = v.patient_id
     WHERE v.token = $1`,
    [req.params.token.toUpperCase()]
  );
  if (!visit.rows[0]) return res.status(404).json({ error: "Token not found" });

  const steps = await query<any>(
    `SELECT vs.*, s.name AS service_name, s.code, s.duration_min, r.name AS resource_name
     FROM visit_services vs
     JOIN services s ON s.id = vs.service_id
     LEFT JOIN resources r ON r.id = vs.resource_id
     WHERE vs.visit_id = $1
     ORDER BY vs.sequence_no`,
    [visit.rows[0].id]
  );

  const current = steps.rows.find((s) => s.status === "IN_PROGRESS")
    || steps.rows.find((s) => s.status === "WAITING")
    || steps.rows.find((s) => s.status === "BLOCKED");

  let eta = null;
  let position = null;
  let reason = null;
  if (current && current.status === "WAITING") {
    const queue = sortQueue(await loadQueueRows(current.service_id));
    position = queue.findIndex((q) => q.id === current.id) + 1;
    const resources = await query<any>(
      "SELECT status FROM resources WHERE $1 = ANY(service_ids)",
      [current.service_id]
    );
    const available = resources.rows.filter((r) => r.status === "AVAILABLE").length;
    const busy = resources.rows.filter((r) => r.status === "BUSY").length;
    eta = estimateEtaMinutes(position, current.duration_min, available, busy);
    reason = queueReason({
      id: current.id,
      priority: visit.rows[0].priority,
      visitType: visit.rows[0].visit_type,
      arrivalType: visit.rows[0].arrival_type,
      queuedAt: current.queued_at
    });
  }

  res.json({
    visit: visit.rows[0],
    steps: steps.rows,
    current,
    position,
    etaMinutes: eta,
    reason
  });
});

app.get("/api/queues", async (_req, res) => {
  const services = await getServiceMap();
  const payload = [];
  for (const service of services) {
    const waiting = sortQueue(await loadQueueRows(service.id));
    const inProgress = await query<any>(
      `SELECT vs.id, vs.started_at, v.token, v.priority, p.full_name, r.name AS resource_name
       FROM visit_services vs
       JOIN visits v ON v.id = vs.visit_id
       JOIN patients p ON p.id = v.patient_id
       LEFT JOIN resources r ON r.id = vs.resource_id
       WHERE vs.service_id = $1 AND vs.status = 'IN_PROGRESS'`,
      [service.id]
    );
    const resources = await query<any>(
      "SELECT * FROM resources WHERE $1 = ANY(service_ids) ORDER BY name",
      [service.id]
    );
    const available = resources.rows.filter((r) => r.status === "AVAILABLE").length;
    const busy = resources.rows.filter((r) => r.status === "BUSY").length;
    payload.push({
      service,
      resources: resources.rows,
      inProgress: inProgress.rows,
      waiting: waiting.map((item, index) => ({
        ...item,
        position: index + 1,
        waitMinutes: waitMinutes(item.queued_at),
        etaMinutes: estimateEtaMinutes(index + 1, service.duration_min, available, busy),
        reason: queueReason(item)
      }))
    });
  }
  res.json(payload);
});

app.post("/api/queues/:serviceId/call-next", async (req, res) => {
  const serviceId = Number(req.params.serviceId);
  const waiting = sortQueue(await loadQueueRows(serviceId));
  if (waiting.length === 0) return res.status(400).json({ error: "No patients waiting" });

  const resource = await query<any>(
    `SELECT * FROM resources
     WHERE $1 = ANY(service_ids) AND status = 'AVAILABLE'
     ORDER BY id LIMIT 1`,
    [serviceId]
  );
  if (!resource.rows[0]) return res.status(400).json({ error: "No free resource for this service" });

  const next = waiting[0];
  await query(
    `UPDATE visit_services
     SET status = 'IN_PROGRESS', started_at = NOW(), resource_id = $1
     WHERE id = $2`,
    [resource.rows[0].id, next.id]
  );
  await query(
    "UPDATE resources SET status = 'BUSY', current_visit_service_id = $1 WHERE id = $2",
    [next.id, resource.rows[0].id]
  );
  await logActivity(`${next.full_name} called for ${next.service_name} at ${resource.rows[0].name}`);
  res.json({ visitServiceId: next.id, resource: resource.rows[0], patient: next.full_name });
});

app.post("/api/queue-items/:id/complete", async (req, res) => {
  const item = await query<any>("SELECT * FROM visit_services WHERE id = $1", [req.params.id]);
  if (!item.rows[0] || item.rows[0].status !== "IN_PROGRESS") {
    return res.status(400).json({ error: "Only in-progress work can be completed" });
  }
  await query(
    "UPDATE visit_services SET status = 'COMPLETED', completed_at = NOW() WHERE id = $1",
    [req.params.id]
  );
  if (item.rows[0].resource_id) {
    await query(
      "UPDATE resources SET status = 'AVAILABLE', current_visit_service_id = NULL WHERE id = $1 AND status = 'BUSY'",
      [item.rows[0].resource_id]
    );
  }
  await unblockReadyServices(item.rows[0].visit_id);
  await logActivity("Service completed");
  res.json({ ok: true });
});

app.post("/api/queue-items/:id/missed", async (req, res) => {
  const item = await query<any>("SELECT * FROM visit_services WHERE id = $1", [req.params.id]);
  if (!item.rows[0] || !["WAITING", "IN_PROGRESS"].includes(item.rows[0].status)) {
    return res.status(400).json({ error: "This patient cannot be marked missed" });
  }
  if (item.rows[0].resource_id) {
    await query(
      "UPDATE resources SET status = 'AVAILABLE', current_visit_service_id = NULL WHERE id = $1 AND status = 'BUSY'",
      [item.rows[0].resource_id]
    );
  }
  await query(
    "UPDATE visit_services SET status = 'MISSED', resource_id = NULL WHERE id = $1",
    [req.params.id]
  );
  await logActivity("Patient marked missed");
  res.json({ ok: true });
});

app.post("/api/queue-items/:id/rejoin", async (req, res) => {
  const item = await query<any>("SELECT * FROM visit_services WHERE id = $1", [req.params.id]);
  if (!item.rows[0] || item.rows[0].status !== "MISSED") {
    return res.status(400).json({ error: "Only missed patients can rejoin" });
  }
  await query(
    "UPDATE visit_services SET status = 'WAITING', queued_at = NOW() WHERE id = $1",
    [req.params.id]
  );
  await query("UPDATE visits SET status = 'ACTIVE' WHERE id = $1", [item.rows[0].visit_id]);
  await logActivity("Missed patient rejoined the queue");
  res.json({ ok: true });
});

app.get("/api/resources", async (_req, res) => {
  const result = await query(
    `SELECT r.*,
            COALESCE(
              (SELECT array_agg(s.name) FROM services s WHERE s.id = ANY(r.service_ids)),
              '{}'
            ) AS service_names,
            p.full_name AS current_patient,
            s.name AS current_service
     FROM resources r
     LEFT JOIN visit_services vs ON vs.id = r.current_visit_service_id
     LEFT JOIN visits v ON v.id = vs.visit_id
     LEFT JOIN patients p ON p.id = v.patient_id
     LEFT JOIN services s ON s.id = vs.service_id
     ORDER BY r.kind, r.name`
  );
  res.json(result.rows);
});

app.post("/api/resources/:id/unavailable", async (req, res) => {
  const resource = await query<any>("SELECT * FROM resources WHERE id = $1", [req.params.id]);
  if (!resource.rows[0]) return res.status(404).json({ error: "Resource not found" });
  if (resource.rows[0].status === "BUSY") {
    return res.status(400).json({ error: "Finish or miss the current patient before taking this resource offline" });
  }
  await query("UPDATE resources SET status = 'UNAVAILABLE' WHERE id = $1", [req.params.id]);
  await logActivity(`${resource.rows[0].name} marked unavailable`);
  res.json({ ok: true });
});

app.post("/api/resources/:id/available", async (req, res) => {
  const resource = await query<any>("SELECT * FROM resources WHERE id = $1", [req.params.id]);
  if (!resource.rows[0]) return res.status(404).json({ error: "Resource not found" });
  await query(
    "UPDATE resources SET status = 'AVAILABLE', current_visit_service_id = NULL WHERE id = $1",
    [req.params.id]
  );
  await logActivity(`${resource.rows[0].name} is available again`);
  res.json({ ok: true });
});

app.get("/api/dashboard", async (_req, res) => {
  const todayVisits = await query<any>(
    `SELECT v.*, p.full_name
     FROM visits v JOIN patients p ON p.id = v.patient_id
     WHERE v.checked_in_at::date = CURRENT_DATE`
  );
  const waiting = await query<any>(
    `SELECT vs.queued_at, v.priority, p.full_name, v.token, s.name AS service_name
     FROM visit_services vs
     JOIN visits v ON v.id = vs.visit_id
     JOIN patients p ON p.id = v.patient_id
     JOIN services s ON s.id = vs.service_id
     WHERE vs.status = 'WAITING'`
  );
  const inProgress = await query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM visit_services WHERE status = 'IN_PROGRESS'"
  );
  const completed = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM visit_services
     WHERE status = 'COMPLETED' AND completed_at::date = CURRENT_DATE`
  );
  const resources = await query<any>("SELECT status FROM resources");
  const waits = waiting.rows.map((w) => waitMinutes(w.queued_at));
  const avgWait = waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : 0;
  const longWaits = waiting.rows
    .map((w) => ({ ...w, waitMinutes: waitMinutes(w.queued_at) }))
    .filter((w) => w.waitMinutes >= 60)
    .sort((a, b) => b.waitMinutes - a.waitMinutes);

  const serviceLoad = await query<any>(
    `SELECT s.id, s.name,
            COUNT(*) FILTER (WHERE vs.status = 'WAITING') AS waiting,
            COUNT(*) FILTER (WHERE vs.status = 'IN_PROGRESS') AS in_progress
     FROM services s
     LEFT JOIN visit_services vs ON vs.service_id = s.id
     GROUP BY s.id, s.name
     ORDER BY s.id`
  );

  const bottlenecks = [];
  for (const row of serviceLoad.rows) {
    const resourceRows = await query<any>(
      "SELECT status FROM resources WHERE $1 = ANY(service_ids)",
      [row.id]
    );
    const available = resourceRows.rows.filter((r) => r.status === "AVAILABLE").length;
    const unavailable = resourceRows.rows.filter((r) => r.status === "UNAVAILABLE").length;
    if (Number(row.waiting) >= 2 || unavailable > 0) {
      bottlenecks.push({
        service: row.name,
        waiting: Number(row.waiting),
        available,
        unavailable
      });
    }
  }

  const activity = await query("SELECT * FROM activity_log ORDER BY created_at DESC LIMIT 8");
  const missed = await query<any>(
    `SELECT vs.id, p.full_name, v.token, s.name AS service_name
     FROM visit_services vs
     JOIN visits v ON v.id = vs.visit_id
     JOIN patients p ON p.id = v.patient_id
     JOIN services s ON s.id = vs.service_id
     WHERE vs.status = 'MISSED'
     ORDER BY vs.id DESC`
  );

  res.json({
    patientsToday: todayVisits.rows.length,
    waiting: waiting.rows.length,
    inProgress: Number(inProgress.rows[0].count),
    completed: Number(completed.rows[0].count),
    avgWait,
    resourcesFree: resources.rows.filter((r) => r.status === "AVAILABLE").length,
    resourcesTotal: resources.rows.length,
    resourcesBusy: resources.rows.filter((r) => r.status === "BUSY").length,
    resourcesDown: resources.rows.filter((r) => r.status === "UNAVAILABLE").length,
    longWaits,
    bottlenecks,
    serviceLoad: serviceLoad.rows,
    activity: activity.rows,
    missed: missed.rows
  });
});

app.post("/api/scenarios/:name", async (req, res) => {
  const name = req.params.name;
  if (name === "urgent") {
    const patient = await query<any>(
      `INSERT INTO patients (full_name, phone, gender)
       VALUES ('Urgent Demo Patient', $1, 'Female')
       ON CONFLICT (phone) DO UPDATE SET full_name = EXCLUDED.full_name
       RETURNING *`,
      [`98${Date.now().toString().slice(-8)}`]
    );
    const service = await query<any>("SELECT id FROM services WHERE code = 'CONSULT'");
    const token = await nextToken();
    const visit = await query<any>(
      `INSERT INTO visits (patient_id, token, visit_type, priority, status, arrival_type)
       VALUES ($1, $2, 'WALK_IN', 'URGENT', 'ACTIVE', 'WALK_IN') RETURNING *`,
      [patient.rows[0].id, token]
    );
    await query(
      `INSERT INTO visit_services (visit_id, service_id, sequence_no, status, queued_at)
       VALUES ($1, $2, 1, 'WAITING', NOW())`,
      [visit.rows[0].id, service.rows[0].id]
    );
    await logActivity(`Scenario: urgent patient checked in as ${token}`);
    return res.json({ token, message: "Urgent patient added to consultation queue" });
  }

  if (name === "machine-down") {
    await query("UPDATE resources SET status = 'UNAVAILABLE' WHERE name = 'CT Scanner 1' AND status <> 'BUSY'");
    await logActivity("Scenario: CT Scanner 1 marked unavailable");
    return res.json({ message: "CT Scanner 1 is unavailable if it was free" });
  }

  if (name === "doctor-delay") {
    await query("UPDATE resources SET status = 'UNAVAILABLE' WHERE name = 'Dr. Arjun Rao' AND status <> 'BUSY'");
    await logActivity("Scenario: Dr. Arjun Rao delayed");
    return res.json({ message: "Dr. Arjun Rao marked unavailable if not currently busy" });
  }

  if (name === "burst") {
    const codes = ["BLOOD", "XRAY", "ECG"];
    const tokens = [];
    for (let i = 0; i < 3; i += 1) {
      const patient = await query<any>(
        `INSERT INTO patients (full_name, phone, gender)
         VALUES ($1, $2, 'Male') RETURNING *`,
        [`Walk-in Burst ${i + 1}`, `97${Date.now().toString().slice(-7)}${i}`]
      );
      const service = await query<any>("SELECT id FROM services WHERE code = $1", [codes[i]]);
      const token = await nextToken();
      const visit = await query<any>(
        `INSERT INTO visits (patient_id, token, visit_type, priority, status, arrival_type)
         VALUES ($1, $2, 'WALK_IN', 'NORMAL', 'ACTIVE', 'WALK_IN') RETURNING *`,
        [patient.rows[0].id, token]
      );
      await query(
        `INSERT INTO visit_services (visit_id, service_id, sequence_no, status, queued_at)
         VALUES ($1, $2, 1, 'WAITING', NOW())`,
        [visit.rows[0].id, service.rows[0].id]
      );
      tokens.push(token);
    }
    await logActivity("Scenario: three walk-in patients arrived together");
    return res.json({ tokens, message: "Three walk-in patients added" });
  }

  if (name === "reset") {
    return res.status(400).json({ error: "Use npm run db:setup && npm run db:seed to reset demo data" });
  }

  res.status(404).json({ error: "Unknown scenario" });
});

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
});

export async function closeDb() {
  await pool.end();
}
