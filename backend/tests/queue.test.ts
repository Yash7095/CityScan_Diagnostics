import { estimateEtaMinutes, queueReason, queueScore, sortQueue, waitMinutes } from "../src/queue";

const now = new Date("2026-12-23T10:00:00Z");

function minsAgo(mins: number) {
  return new Date(now.getTime() - mins * 60000);
}

describe("queue rules", () => {
  test("urgent patient is ranked above a longer waiting normal patient", () => {
    const ranked = sortQueue(
      [
        {
          id: 1,
          priority: "NORMAL",
          visitType: "WALK_IN",
          arrivalType: "WALK_IN",
          queuedAt: minsAgo(50)
        },
        {
          id: 2,
          priority: "URGENT",
          visitType: "WALK_IN",
          arrivalType: "WALK_IN",
          queuedAt: minsAgo(5)
        }
      ],
      now
    );
    expect(ranked[0].id).toBe(2);
  });

  test("patient waiting more than 60 minutes gets a fairness boost", () => {
    const longWait = queueScore(
      {
        id: 1,
        priority: "NORMAL",
        visitType: "WALK_IN",
        arrivalType: "WALK_IN",
        queuedAt: minsAgo(70)
      },
      now
    );
    const recent = queueScore(
      {
        id: 2,
        priority: "NORMAL",
        visitType: "WALK_IN",
        arrivalType: "WALK_IN",
        queuedAt: minsAgo(20)
      },
      now
    );
    expect(longWait).toBeGreaterThan(recent);
    expect(queueReason({
      id: 1,
      priority: "NORMAL",
      visitType: "WALK_IN",
      arrivalType: "WALK_IN",
      queuedAt: minsAgo(70)
    }, now)).toBe("Waiting more than 60 minutes");
  });

  test("late arrival does not jump the queue", () => {
    const ranked = sortQueue(
      [
        {
          id: 1,
          priority: "NORMAL",
          visitType: "WALK_IN",
          arrivalType: "WALK_IN",
          queuedAt: minsAgo(30)
        },
        {
          id: 2,
          priority: "NORMAL",
          visitType: "APPOINTMENT",
          arrivalType: "LATE",
          queuedAt: minsAgo(2)
        }
      ],
      now
    );
    expect(ranked[0].id).toBe(1);
  });

  test("eta is zero when the first patient has a free resource", () => {
    expect(estimateEtaMinutes(1, 10, 1, 0)).toBe(0);
  });

  test("wait minutes are counted from queue time", () => {
    expect(waitMinutes(minsAgo(15), now)).toBe(15);
  });
});
