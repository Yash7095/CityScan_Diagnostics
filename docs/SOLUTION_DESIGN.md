# Solution design

## How I understood the problem

The centre is not short of screens. It is short of a clear rule for who goes next, and a clear answer for the patient who is waiting. Reception has to reshuffle people every time someone is late, urgent, missing, or when a doctor or machine is delayed. Managers also cannot see where the day is getting stuck.

So I treated this as an operations problem first. The product has to help three people:

- receptionist, who checks patients in and runs the desk
- doctor or technician, who needs the next patient to be obvious
- patient, who wants to know wait time and where to go after one test

## What I prioritised

I kept the first version small.

1. Check-in for walk-in and appointment patients
2. Queue order that staff can explain
3. Multi-test visits, with consultation waiting for earlier tests
4. Resource status, including doctor delay and machine down
5. A patient token view
6. A dashboard for the manager
7. A few scenario buttons so the changing day can be shown quickly

I left login, billing, reports history and SMS alerts out. Those can come later. The assessment asked for a working core, not a full hospital system.

## Assumptions

- Clinical urgency is marked only by staff. The system does not decide who is medically urgent.
- A patient can arrive early. They can check in, but they join the queue. They do not get seen just because they came two hours early.
- A late patient can still be seen. They join the queue and do not jump ahead.
- If a patient is called and does not come, staff mark them missed. If they return, they rejoin at the back of that queue.
- If a visit has consultation plus other tests, consultation stays blocked until the other tests are completed or missed.
- Echo uses the ultrasound room. Mammogram uses the X-ray room. The centre has 8 stations, so two rooms are shared.
- Sample data is fictional. The seeded day is smaller than 500 patients so the demo stays readable. The same rules can run on a bigger day.
- One centre only in this version.

## How the queue works

Each waiting patient in a service gets a score.

- waiting minutes are the base score
- staff-marked urgent adds a large boost
- waiting 60 minutes or more adds a fairness boost, so a walk-in is not stuck forever
- an on-time appointment gets a small boost
- a late arrival gets a small penalty

The highest score is called next when a matching doctor or station is free.

This is simple on purpose. Staff can see the reason on the queue screen: urgent, long wait, on-time appointment, late arrival, or normal wait.

ETA is based on position, test duration and how many matching resources are free or busy. If the patient is first and a resource is free, ETA is 0.

## Alternatives I considered

I thought about a strict appointment-first rule. That is easy, but walk-ins then wait too long, which is already a complaint in the brief.

I also thought about a fully automatic optimiser that reshuffles the whole day. That would be harder to explain in 8 hours, and staff would not trust a black box.

A simple score with visible reasons felt like the better trade-off.

## Trade-offs

- No login. Faster to demo, weaker for real use.
- Consultation depends on all other tests in the same visit. Real centres sometimes consult in between, but this matches the sample case in the brief.
- Missed patients rejoin at the back. It is strict, but easy to explain.
- The demo day is not 500 live patients. The dashboard still uses the same counts and rules.
- Shared rooms for echo and mammogram keep the station count at 8, but those two tests can block each other.
