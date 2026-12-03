const DATABASE_UNAVAILABLE_CODES = new Set(["P1000", "P1001", "P1002", "P1017"]);
const SCHEMA_ERROR_CODES = new Set(["P2021", "P2022"]);

function errorText(error) {
  return String(error?.message ?? error ?? "").toLowerCase();
}

export function isDatabaseUnavailable(error) {
  if (DATABASE_UNAVAILABLE_CODES.has(error?.code)) return true;
  const message = errorText(error);
  return (
    error?.name === "PrismaClientInitializationError" ||
    message.includes("can't reach database server") ||
    message.includes("connection refused")
  );
}

export function isDatabaseSchemaError(error) {
  if (SCHEMA_ERROR_CODES.has(error?.code)) return true;
  const message = errorText(error);
  return message.includes("does not exist") && message.includes("column");
}
