import { pool } from "./db";

function minutesAgo(mins: number) {
  return new Date(Date.now() - mins * 60000);
}

function minutesFromNow(mins: number) {
  return new Date(Date.now() + mins * 60000);
}

async function seed() {
  await pool.query("DELETE FROM activity_log");
  await pool.query("DELETE FROM visit_services");
  await pool.query("DELETE FROM visits");
  await pool.query("DELETE FROM appointments");
  await pool.query("DELETE FROM resources");
  await pool.query("DELETE FROM services");
  await pool.query("DELETE FROM patients");
  await pool.query("ALTER SEQUENCE patients_id_seq RESTART WITH 1");
  await pool.query("ALTER SEQUENCE services_id_seq RESTART WITH 1");
  await pool.query("ALTER SEQUENCE resources_id_seq RESTART WITH 1");
  await pool.query("ALTER SEQUENCE appointments_id_seq RESTART WITH 1");
  await pool.query("ALTER SEQUENCE visits_id_seq RESTART WITH 1");
  await pool.query("ALTER SEQUENCE visit_services_id_seq RESTART WITH 1");
  await pool.query("ALTER SEQUENCE activity_log_id_seq RESTART WITH 1");

  const services = [
    ["BLOOD", "Blood Test", 10, "STATION"],
    ["URINE", "Urine Test", 8, "STATION"],
    ["XRAY", "X-Ray", 12, "STATION"],
    ["USG", "Ultrasound", 20, "STATION"],
    ["CT", "CT Scan", 25, "STATION"],
    ["ECG", "ECG", 10, "STATION"],
    ["MRI", "MRI", 30, "STATION"],
    ["ECHO", "Echo", 20, "STATION"],
    ["MAMMO", "Mammogram", 15, "STATION"],
    ["CONSULT", "Consultation", 15, "DOCTOR"]
  ];

  for (const row of services) {
    await pool.query(
      "INSERT INTO services (code, name, duration_min, resource_kind) VALUES ($1, $2, $3, $4)",
      row
    );
  }

  const serviceRows = await pool.query("SELECT id, code FROM services");
  const sid = Object.fromEntries(serviceRows.rows.map((r) => [r.code, r.id]));

  const stations = [
    ["Blood Station 1", [sid.BLOOD]],
    ["Blood Station 2", [sid.BLOOD]],
    ["Sample Room 1", [sid.URINE]],
    ["X-Ray Room 1", [sid.XRAY, sid.MAMMO]],
    ["Ultrasound Room 1", [sid.USG, sid.ECHO]],
    ["CT Scanner 1", [sid.CT]],
    ["MRI Room 1", [sid.MRI]],
    ["ECG Room 1", [sid.ECG]]
  ];

  for (const [name, serviceIds] of stations) {
    await pool.query(
      "INSERT INTO resources (name, kind, service_ids, status) VALUES ($1, 'STATION', $2, 'AVAILABLE')",
      [name, serviceIds]
    );
  }

  const doctors = [
    "Dr. Meera Shah",
    "Dr. Arjun Rao",
    "Dr. Kavita Menon",
    "Dr. Rohan Iyer",
    "Dr. Sana Qureshi",
    "Dr. Vikram Sethi",
    "Dr. Nisha Kapoor",
    "Dr. Aditya Bose",
    "Dr. Pooja Nair",
    "Dr. Imran Khan",
    "Dr. Leela Das",
    "Dr. Harsh Vardhan"
  ];

  for (const name of doctors) {
    await pool.query(
      "INSERT INTO resources (name, kind, service_ids, status) VALUES ($1, 'DOCTOR', $2, 'AVAILABLE')",
      [name, [sid.CONSULT]]
    );
  }

  const patients = [
    ["Ravi Kumar", "9000000001", "Male"],
    ["Anita Sharma", "9000000002", "Female"],
    ["Suresh Patel", "9000000003", "Male"],
    ["Priya Singh", "9000000004", "Female"],
    ["Mohan Das", "9000000005", "Male"],
    ["Leela Iyer", "9000000006", "Female"],
    ["Kiran Joshi", "9000000007", "Male"],
    ["Neha Verma", "9000000008", "Female"],
    ["Arvind Menon", "9000000009", "Male"],
    ["Pooja Gupta", "9000000010", "Female"],
    ["Farhan Ali", "9000000011", "Male"],
    ["Divya Nair", "9000000012", "Female"],
    ["Amitabh Sen", "9000000013", "Male"],
    ["Ritu Malhotra", "9000000014", "Female"],
    ["Nikhil Bansal", "9000000015", "Male"],
    ["Sneha Reddy", "9000000016", "Female"],
    ["Kabir Anand", "9000000017", "Male"],
    ["Meenal Joshi", "9000000018", "Female"]
  ];

  for (const [name, phone, gender] of patients) {
    await pool.query(
      "INSERT INTO patients (full_name, phone, gender) VALUES ($1, $2, $3)",
      [name, phone, gender]
    );
  }

  await pool.query(
    `INSERT INTO appointments (patient_id, scheduled_at, status) VALUES
     (2, $1, 'SCHEDULED'),
     (4, $2, 'CHECKED_IN'),
     (7, $3, 'SCHEDULED'),
     (10, $4, 'SCHEDULED'),
     (13, $5, 'NO_SHOW'),
     (16, $6, 'CANCELLED')`,
    [minutesFromNow(40), minutesAgo(20), minutesAgo(50), minutesFromNow(90), minutesAgo(80), minutesFromNow(120)]
  );

  async function addVisit(opts: {
    patientId: number;
    token: string;
    visitType: "WALK_IN" | "APPOINTMENT";
    arrivalType: "EARLY" | "ON_TIME" | "LATE" | "WALK_IN";
    priority?: "NORMAL" | "URGENT";
    checkedMinsAgo: number;
    appointmentId?: number;
    services: { code: string; status: string; queuedMinsAgo?: number; startedMinsAgo?: number; resourceName?: string }[];
  }) {
    const visit = await pool.query(
      `INSERT INTO visits (patient_id, appointment_id, token, visit_type, priority, status, checked_in_at, arrival_type)
       VALUES ($1, $2, $3, $4, $5, 'ACTIVE', $6, $7) RETURNING id`,
      [
        opts.patientId,
        opts.appointmentId || null,
        opts.token,
        opts.visitType,
        opts.priority || "NORMAL",
        minutesAgo(opts.checkedMinsAgo),
        opts.arrivalType
      ]
    );
    const visitId = visit.rows[0].id;
    let seq = 1;
    const created: { id: number; code: string; status: string }[] = [];
    for (const item of opts.services) {
      const queuedAt = item.status === "BLOCKED" ? null : minutesAgo(item.queuedMinsAgo ?? opts.checkedMinsAgo);
      const startedAt = item.startedMinsAgo != null ? minutesAgo(item.startedMinsAgo) : null;
      const resource = item.resourceName
        ? await pool.query("SELECT id FROM resources WHERE name = $1", [item.resourceName])
        : { rows: [] as { id: number }[] };
      const resourceId = resource.rows[0]?.id || null;
      const inserted = await pool.query(
        `INSERT INTO visit_services (visit_id, service_id, sequence_no, status, queued_at, started_at, resource_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [visitId, sid[item.code], seq, item.status, queuedAt, startedAt, resourceId]
      );
      if (resourceId && item.status === "IN_PROGRESS") {
        await pool.query(
          "UPDATE resources SET status = 'BUSY', current_visit_service_id = $1 WHERE id = $2",
          [inserted.rows[0].id, resourceId]
        );
      }
      created.push({ id: inserted.rows[0].id, code: item.code, status: item.status });
      seq += 1;
    }
    return created;
  }

  await addVisit({
    patientId: 1,
    token: "Q-001",
    visitType: "WALK_IN",
    arrivalType: "WALK_IN",
    checkedMinsAgo: 35,
    services: [{ code: "BLOOD", status: "IN_PROGRESS", queuedMinsAgo: 35, startedMinsAgo: 6, resourceName: "Blood Station 1" }]
  });

  await addVisit({
    patientId: 4,
    token: "Q-002",
    visitType: "APPOINTMENT",
    arrivalType: "ON_TIME",
    appointmentId: 2,
    checkedMinsAgo: 20,
    services: [{ code: "CONSULT", status: "WAITING", queuedMinsAgo: 20 }]
  });

  await addVisit({
    patientId: 5,
    token: "Q-003",
    visitType: "WALK_IN",
    arrivalType: "WALK_IN",
    checkedMinsAgo: 72,
    services: [{ code: "USG", status: "WAITING", queuedMinsAgo: 72 }]
  });

  await addVisit({
    patientId: 6,
    token: "Q-004",
    visitType: "WALK_IN",
    arrivalType: "WALK_IN",
    priority: "URGENT",
    checkedMinsAgo: 12,
    services: [{ code: "CT", status: "WAITING", queuedMinsAgo: 12 }]
  });

  await addVisit({
    patientId: 8,
    token: "Q-005",
    visitType: "WALK_IN",
    arrivalType: "WALK_IN",
    checkedMinsAgo: 28,
    services: [
      { code: "BLOOD", status: "COMPLETED", queuedMinsAgo: 28, startedMinsAgo: 22 },
      { code: "USG", status: "WAITING", queuedMinsAgo: 14 },
      { code: "CONSULT", status: "BLOCKED" }
    ]
  });

  await pool.query(
    "UPDATE visit_services SET completed_at = $1 WHERE visit_id = (SELECT id FROM visits WHERE token = 'Q-005') AND status = 'COMPLETED'",
    [minutesAgo(14)]
  );

  await addVisit({
    patientId: 9,
    token: "Q-006",
    visitType: "WALK_IN",
    arrivalType: "WALK_IN",
    checkedMinsAgo: 18,
    services: [{ code: "XRAY", status: "WAITING", queuedMinsAgo: 18 }]
  });

  await addVisit({
    patientId: 11,
    token: "Q-007",
    visitType: "WALK_IN",
    arrivalType: "WALK_IN",
    checkedMinsAgo: 9,
    services: [{ code: "ECG", status: "IN_PROGRESS", queuedMinsAgo: 9, startedMinsAgo: 3, resourceName: "ECG Room 1" }]
  });

  await addVisit({
    patientId: 12,
    token: "Q-008",
    visitType: "APPOINTMENT",
    arrivalType: "LATE",
    checkedMinsAgo: 8,
    services: [{ code: "BLOOD", status: "WAITING", queuedMinsAgo: 8 }]
  });

  await addVisit({
    patientId: 14,
    token: "Q-009",
    visitType: "WALK_IN",
    arrivalType: "WALK_IN",
    checkedMinsAgo: 44,
    services: [{ code: "MRI", status: "WAITING", queuedMinsAgo: 44 }]
  });

  await addVisit({
    patientId: 15,
    token: "Q-010",
    visitType: "WALK_IN",
    arrivalType: "WALK_IN",
    checkedMinsAgo: 16,
    services: [{ code: "CONSULT", status: "IN_PROGRESS", queuedMinsAgo: 16, startedMinsAgo: 5, resourceName: "Dr. Meera Shah" }]
  });

  await addVisit({
    patientId: 17,
    token: "Q-011",
    visitType: "WALK_IN",
    arrivalType: "WALK_IN",
    checkedMinsAgo: 6,
    services: [{ code: "URINE", status: "WAITING", queuedMinsAgo: 6 }]
  });

  await addVisit({
    patientId: 3,
    token: "Q-012",
    visitType: "WALK_IN",
    arrivalType: "WALK_IN",
    checkedMinsAgo: 25,
    services: [
      { code: "BLOOD", status: "WAITING", queuedMinsAgo: 25 },
      { code: "CONSULT", status: "BLOCKED" }
    ]
  });

  await pool.query("UPDATE resources SET status = 'UNAVAILABLE' WHERE name = 'MRI Room 1'");

  await pool.query(
    `INSERT INTO activity_log (message) VALUES
     ('Centre opened with scheduled and walk-in patients'),
     ('MRI Room 1 marked unavailable'),
     ('Leela Iyer marked urgent by staff'),
     ('Neha Verma finished blood test and moved to ultrasound')`
  );

  await pool.end();
}

seed().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
