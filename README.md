# Intelligent Queue

This is my take-home project for the diagnostic centre assessment. The centre has appointments, walk-ins, urgent cases, delayed doctors and machines that go down. Staff currently manage this with paper tokens and spreadsheets. I built a small working system so reception can check patients in, run the queues, and tell a patient where they stand.

The app is not a full hospital product. It covers the daily flow that I thought mattered most.

## What is inside

- Staff dashboard with waiting time, bottlenecks and long-wait alerts
- Live queues for 10 test types
- Patient registration and check-in
- Appointments, cancel and no-show
- Doctor and station availability
- Patient token screen
- Scenario buttons for urgent arrival, machine down, doctor delay and walk-in burst

Stack: React, TypeScript, Node.js, Express, PostgreSQL, Jest, Supertest.

## Run locally

You need Node.js 20+ and Docker.

1. Start the database, create tables and load sample data:

```bash
docker compose up -d
cd backend
cp .env.example .env
npm install
npm run db:setup
npm run db:seed
npm run dev
```

2. In another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

Backend runs on http://localhost:4000

## Tests

```bash
cd backend
npm test
```

The tests cover urgent ranking, the 60 minute fairness boost, late arrival not jumping the queue, ETA, and a walk-in visit where consultation stays blocked until the earlier test is done.

## Sample tokens to try

- Q-002 is an on-time appointment for consultation
- Q-003 has been waiting a long time for ultrasound
- Q-004 is urgent for CT
- Q-005 finished blood test, ultrasound is waiting, consultation is blocked
- Q-008 is a late appointment for blood test

MRI Room 1 starts as unavailable.

## How I used AI

I used Cursor while building this. I decided the stack, the screens, and the main queue rules, including urgent patients, long wait, late arrival, missed patients, multi-test order and machine downtime. I reviewed the code, ran the app, and tested the main flows myself.

## Docs

- docs/SOLUTION_DESIGN.md
- docs/ARCHITECTURE.md
- docs/REFLECTION.md

## Demo video

I will add the 3-5 minute recording link here after I record the walkthrough.
