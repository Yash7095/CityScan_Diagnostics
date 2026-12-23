export type QueueCandidate = {
  id: number;
  priority: "NORMAL" | "URGENT";
  visitType: "WALK_IN" | "APPOINTMENT";
  arrivalType: "EARLY" | "ON_TIME" | "LATE" | "WALK_IN";
  queuedAt: Date | string;
};

export function waitMinutes(queuedAt: Date | string, now = new Date()) {
  const start = new Date(queuedAt).getTime();
  return Math.max(0, Math.round((now.getTime() - start) / 60000));
}

export function queueScore(item: QueueCandidate, now = new Date()) {
  const waited = waitMinutes(item.queuedAt, now);
  let score = waited;
  if (item.priority === "URGENT") score += 1000;
  if (waited >= 60) score += 40;
  if (item.visitType === "APPOINTMENT" && item.arrivalType === "ON_TIME") score += 8;
  if (item.arrivalType === "LATE") score -= 4;
  return score;
}

export function sortQueue<T extends QueueCandidate>(items: T[], now = new Date()) {
  return [...items].sort((a, b) => {
    const scoreDiff = queueScore(b, now) - queueScore(a, now);
    if (scoreDiff !== 0) return scoreDiff;
    return new Date(a.queuedAt).getTime() - new Date(b.queuedAt).getTime();
  });
}

export function queueReason(item: QueueCandidate, now = new Date()) {
  if (item.priority === "URGENT") return "Urgent, marked by staff";
  const waited = waitMinutes(item.queuedAt, now);
  if (waited >= 60) return "Waiting more than 60 minutes";
  if (item.visitType === "APPOINTMENT" && item.arrivalType === "ON_TIME") return "On-time appointment";
  if (item.arrivalType === "LATE") return "Late arrival, joined the queue";
  if (item.arrivalType === "EARLY") return "Early arrival, waiting in queue";
  return "Waiting by check-in time";
}

export function estimateEtaMinutes(position: number, durationMin: number, availableResources: number, busyResources: number) {
  if (position <= 1 && availableResources > 0) return 0;
  const capacity = Math.max(availableResources + busyResources, 1);
  const peopleAhead = Math.max(position - 1, 0);
  const waitSlots = Math.ceil((peopleAhead + (availableResources > 0 ? 0 : 1)) / capacity);
  return waitSlots * durationMin;
}
