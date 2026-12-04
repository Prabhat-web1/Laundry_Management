import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { createQrPayload, verifyQrPayload } from "@/lib/qr";
import { isDatabaseSchemaError, isDatabaseUnavailable } from "@/lib/prisma-errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const requestInclude = {
  disputes: { orderBy: { createdAt: "desc" } },
  photos: { orderBy: { createdAt: "asc" } },
  deliveryUpdates: {
    orderBy: { changedAt: "desc" },
    include: { staff: { select: { id: true, name: true, email: true } } },
  },
};

export async function POST(request) {
  try {
    const user = await getCurrentUser();
    if (!user)
      return NextResponse.json({ error: "Sign in before scanning a laundry batch." }, { status: 401 });
    if (user.role !== "STAFF")
      return NextResponse.json({ error: "Only authenticated staff can scan laundry batches." }, { status: 403 });

    const body = await request.json();
    const qrBody = verifyQrPayload(body.qrPayload ?? body.payload ?? body.text);
    if (!qrBody)
      return NextResponse.json({ error: "This QR code is invalid or has been altered." }, { status: 400 });

    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.laundryRequest.findUnique({ where: { id: qrBody.requestId }, select: { id: true, status: true } });
      if (!current)
        return { kind: "missing" };
      if (current.status !== "REQUESTED")
        return { kind: "already-scanned", status: current.status };

      const updated = await tx.laundryRequest.updateMany({
        where: { id: qrBody.requestId, status: "REQUESTED" },
        data: { status: "COLLECTED", collectedAt: now },
      });
      if (updated.count !== 1)
        return { kind: "already-scanned" };
      return { kind: "collected" };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 });

    if (result.kind === "missing")
      return NextResponse.json({ error: "This laundry batch could not be found." }, { status: 404 });

    const details = await prisma.laundryRequest.findUnique({ where: { id: qrBody.requestId }, include: requestInclude });
    if (result.kind === "already-scanned") {
      return NextResponse.json({ error: `This batch has already been processed (${details?.status || result.status}).`, request: details ? { ...details, qrPayload: createQrPayload(details) } : null }, { status: 409 });
    }
    return NextResponse.json({ request: { ...details, qrPayload: createQrPayload(details) }, verified: true, statusChanged: true }, { status: 200 });
  } catch (error) {
    console.error("Scan laundry QR error:", error);
    if (isDatabaseUnavailable(error))
      return NextResponse.json({ error: "Database is temporarily unavailable. Please try again." }, { status: 503 });
    if (isDatabaseSchemaError(error))
      return NextResponse.json({ error: "Database schema is not up to date. Run the database migration and try again." }, { status: 503 });
    if (error?.code === "P2034")
      return NextResponse.json({ error: "Another staff member scanned this batch first. Refresh the scanner and try again." }, { status: 409 });
    return NextResponse.json({ error: "Could not verify this laundry batch." }, { status: 500 });
  }
}
