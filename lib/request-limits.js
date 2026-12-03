export const MAX_ITEMS_PER_REQUEST = 10;
export const MAX_REQUESTS_PER_WEEK = 3;

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function currentWeekBounds(now = new Date()) {
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);
  const day = istNow.getUTCDay();
  const daysSinceMonday = (day + 6) % 7;
  const mondayUtc = Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate() - daysSinceMonday,
  );
  const start = new Date(mondayUtc - IST_OFFSET_MS);
  return { start, end: new Date(start.getTime() + WEEK_MS) };
}

export function weeklyLimitError(count) {
  const error = new Error(`You can submit a maximum of ${MAX_REQUESTS_PER_WEEK} laundry requests per week.`);
  error.code = "WEEKLY_REQUEST_LIMIT";
  error.weeklyCount = count;
  return error;
}
