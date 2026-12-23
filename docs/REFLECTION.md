# Reflection

## What was the hardest problem?

The hard part was not the screens. It was deciding who should go next when the rules fight each other. An urgent patient, a person waiting 70 minutes, and an on-time appointment can all look like the right choice. I used a score so the decision stays consistent, and I showed the reason on the queue so staff can see why someone moved up.

## What did I intentionally leave out?

I left out login, billing, SMS, doctor notes and multi-centre support. I also did not build a full 500-patient simulation. The sample day is smaller so the demo is easy to follow. The missing pieces are listed here because the brief asked for a working core, not every hospital module.

## Where could this solution fail?

- If staff forget to mark a patient urgent, the queue will treat them as normal.
- If a test takes much longer than the planned duration, ETA will be off.
- Shared rooms for echo and mammogram can create a hidden bottleneck.
- Missed patients go to the back. That is fair in one sense, but a patient who stepped out for 2 minutes may feel punished.
- Without login, anyone on the staff screen can change priority or resource status.

## What would I improve with another week?

- Login for reception, doctor and manager
- Better ETA using actual recent test times, not only planned duration
- A public waiting-room display
- Shift timings for doctors
- Stronger handling when a busy machine fails in the middle of a test
- A larger seeded day closer to 500 patients

## How would this change for 5,000 patients a day across multiple locations?

I would keep the same visit and queue rules, but split data by centre. Each location would have its own resources, tokens and queues. The manager view would roll up wait time and bottlenecks across centres. The API would need pagination, background jobs for no-shows, and a proper audit log. A single Node process and one dashboard refresh would not be enough. I would add indexes, separate read queries for reports, and probably a queue worker for heavy recalculation. Patients should still see only their own token, not the full centre queue.
