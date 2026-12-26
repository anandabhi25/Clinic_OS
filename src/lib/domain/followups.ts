import type { FollowUpTask } from "../types.ts";
import { addDaysToIstDate, getIstDateKey } from "./ist-time.ts";

export function computeSnoozedDueDate(
  currentDueAtIso: string,
  deltaDays: number,
  now: Date = new Date(),
): string {
  const todayKey = getIstDateKey(now);
  const currentDueKey = getIstDateKey(new Date(currentDueAtIso));
  const baseKey = currentDueKey > todayKey ? currentDueKey : todayKey;
  return addDaysToIstDate(baseKey, deltaDays);
}

export type FollowUpBucket =
  | "overdue"
  | "due_today"
  | "upcoming"
  | "contacted"
  | "completed"
  | "closed";

export function classifyFollowUpBucket(
  task: FollowUpTask,
  now: Date = new Date(),
): FollowUpBucket {
  if (task.state === "COMPLETED" || task.state === "BOOKED") return "completed";
  if (
    task.state === "CANCELLED" ||
    task.state === "DECLINED" ||
    task.state === "UNREACHABLE"
  ) {
    return "closed";
  }
  if (task.state === "CONTACTED") return "contacted";

  const dueKey = getIstDateKey(new Date(task.dueAt));
  const todayKey = getIstDateKey(now);
  if (dueKey < todayKey) return "overdue";
  if (dueKey === todayKey) return "due_today";
  return "upcoming";
}

export type FollowUpStats = {
  total: number;
  dueToday: number;
  overdue: number;
  upcoming: number;
  contacted: number;
  completed: number;
  completionRatePct: number;
};

export function computeFollowUpStats(
  tasks: readonly FollowUpTask[],
  now: Date = new Date(),
): FollowUpStats {
  let dueToday = 0;
  let overdue = 0;
  let upcoming = 0;
  let contacted = 0;
  let completed = 0;

  for (const task of tasks) {
    const bucket = classifyFollowUpBucket(task, now);
    if (bucket === "due_today") dueToday += 1;
    else if (bucket === "overdue") overdue += 1;
    else if (bucket === "upcoming") upcoming += 1;
    else if (bucket === "contacted") contacted += 1;
    else if (bucket === "completed") completed += 1;
  }

  const actionable = dueToday + overdue + upcoming + contacted + completed;
  const completionRatePct =
    actionable === 0 ? 0 : Math.round((completed / actionable) * 100);

  return {
    total: tasks.length,
    dueToday,
    overdue,
    upcoming,
    contacted,
    completed,
    completionRatePct,
  };
}
