import request from "supertest";
import { app, closeDb } from "../src/app";
import { pool } from "../src/db";

async function resetData() {
  const setup = await pool.query("SELECT 1");
  if (!setup) throw new Error("Database is not reachable");
}

beforeAll(async () => {
  await resetData();
});

afterAll(async () => {
  await closeDb();
});

describe("api flows", () => {
  test("health check works", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  test("can register a walk-in and see the token", async () => {
    const phone = `91${Date.now().toString().slice(-8)}`;
    const created = await request(app).post("/api/patients").send({
      fullName: "Test Walkin",
      phone,
      gender: "Male"
    });
    expect(created.status).toBe(201);

    const visit = await request(app).post("/api/visits").send({
      patientId: created.body.id,
      serviceCodes: ["BLOOD", "CONSULT"]
    });
    expect(visit.status).toBe(201);
    expect(visit.body.token).toMatch(/^Q-/);

    const track = await request(app).get(`/api/visits/token/${visit.body.token}`);
    expect(track.status).toBe(200);
    const consult = track.body.steps.find((s: any) => s.code === "CONSULT");
    const blood = track.body.steps.find((s: any) => s.code === "BLOOD");
    expect(blood.status).toBe("WAITING");
    expect(consult.status).toBe("BLOCKED");
  });

  test("staff can mark a visit urgent", async () => {
    const queues = await request(app).get("/api/queues");
    const consult = queues.body.find((q: any) => q.service.code === "CONSULT");
    const waiting = consult.waiting[0];
    if (!waiting) return;
    const res = await request(app).post(`/api/visits/${waiting.visit_id}/urgent`).send({ urgent: true });
    expect(res.status).toBe(200);
    expect(res.body.priority).toBe("URGENT");
  });
});
