export const MAX_BATCHES_PER_WEEK = 3;

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function currentWeekBounds(now = new Date()) {
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);
  const dayFromMonday = (istNow.getUTCDay() + 6) % 7;
  const mondayUtc = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate()) - dayFromMonday * 24 * 60 * 60 * 1000;
  const start = new Date(mondayUtc - IST_OFFSET_MS);
  return { start, end: new Date(start.getTime() + WEEK_MS) };
}

export function weeklyLimitError(weeklyCount) {
  const error = new Error(`Weekly batch limit reached. Students can submit a maximum of ${MAX_BATCHES_PER_WEEK} batches per week.`);
  error.code = "WEEKLY_REQUEST_LIMIT";
  error.weeklyCount = weeklyCount;
  return error;
}
