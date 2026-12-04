import crypto from "node:crypto";

function signingSecret() {
  return process.env.QR_SIGNING_SECRET || process.env.AUTH_SECRET || "washday-local-qr-secret-change-me";
}

function itemSnapshot(value) {
  try {
    return JSON.parse(value);
  } catch {
    return [];
  }
}

function qrBody(request) {
  return {
    v: 1,
    requestId: request.id,
    batchTag: request.batchTag,
    createdAt: new Date(request.createdAt).toISOString(),
    studentName: request.studentName,
    studentId: request.studentId,
    hostel: request.hostel,
    room: request.room,
    phone: request.phone,
    items: itemSnapshot(request.items),
    pickupAt: new Date(request.pickupAt).toISOString(),
    dropOffAt: new Date(request.dropOffAt).toISOString(),
    expectedAt: new Date(request.expectedAt).toISOString(),
    notes: request.notes || "",
  };
}

function signBody(body) {
  return crypto.createHmac("sha256", signingSecret()).update(JSON.stringify(body)).digest("hex");
}

export function createQrPayload(request) {
  const body = qrBody(request);
  return JSON.stringify({ ...body, token: signBody(body) });
}

export function verifyQrPayload(rawPayload) {
  let payload;
  try {
    payload = typeof rawPayload === "string" ? JSON.parse(rawPayload) : rawPayload;
  } catch {
    return null;
  }
  if (!payload || payload.v !== 1 || !payload.requestId || !payload.token)
    return null;

  const body = {
    v: payload.v,
    requestId: payload.requestId,
    batchTag: payload.batchTag,
    createdAt: payload.createdAt,
    studentName: payload.studentName,
    studentId: payload.studentId,
    hostel: payload.hostel,
    room: payload.room,
    phone: payload.phone,
    items: payload.items,
    pickupAt: payload.pickupAt,
    dropOffAt: payload.dropOffAt,
    expectedAt: payload.expectedAt,
    notes: payload.notes || "",
  };
  const expected = signBody(body);
  const supplied = String(payload.token);
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(expected)))
    return null;
  return body;
}
