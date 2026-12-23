# Architecture and database design

## High level

The React app talks to an Express API. The API stores everything in PostgreSQL. Queue order is calculated in the backend, not in the browser.

```mermaid
flowchart LR
  Staff[Staff screens] --> API[Express API]
  Patient[Patient token screen] --> API
  API --> Queue[Queue rules]
  API --> DB[(PostgreSQL)]
  Queue --> DB
```

## Main parts

- frontend: React pages for dashboard, queues, registration, appointments, resources, token and scenarios
- backend: Express routes, visit flow, resource status, dashboard numbers
- queue.ts: score, sort, wait time and ETA
- PostgreSQL: patients, appointments, visits, tests, resources

## Database

patients
- id, full_name, phone, gender, date_of_birth

services
- 10 test types with duration and whether they need a doctor or a station

resources
- doctors and stations
- service_ids so one room can support more than one test
- status: AVAILABLE, BUSY, UNAVAILABLE

appointments
- patient, time, status: SCHEDULED, CHECKED_IN, CANCELLED, NO_SHOW

visits
- one check-in
- token, walk-in or appointment, priority, arrival type

visit_services
- each test inside a visit
- status: BLOCKED, WAITING, IN_PROGRESS, COMPLETED, MISSED

activity_log
- short messages for the dashboard

## Flow

1. Reception finds or registers a patient
2. Check-in creates a visit and a token
3. Tests are added. Consultation is blocked if other tests are still open
4. Waiting tests appear in the service queue
5. Call next picks the highest score and a free resource
6. Complete frees the resource and may unblock consultation
7. Token screen and dashboard read the same visit data
