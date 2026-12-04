import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isDatabaseSchemaError, isDatabaseUnavailable } from "@/lib/prisma-errors";
import { createQrPayload } from "@/lib/qr";

const stages = ["REQUESTED", "COLLECTED", "WASHING", "DRYING", "READY", "DELIVERED"];
const DELIVERY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const requestInclude = {
  disputes: { orderBy: { createdAt: "desc" } },
  photos: { orderBy: { createdAt: "asc" } },
  deliveryUpdates: {
    orderBy: { changedAt: "desc" },
    include: { staff: { select: { id: true, name: true, email: true } } },
  },
};

export const runtime = "nodejs";

export async function PATCH(request, { params }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in to update processing." }, { status: 401 });
    }
    if (user.role !== "STAFF") {
      return NextResponse.json({ error: "Laundry staff access is required." }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const hasStatus = Object.prototype.hasOwnProperty.call(body, "status");
    const hasNotes = Object.prototype.hasOwnProperty.call(body, "notes");
    const hasExpectedDelivery = Object.prototype.hasOwnProperty.call(body, "expectedDeliveryAt");
    const hasWeight = Object.prototype.hasOwnProperty.call(body, "recordedWeightKg");

    if (hasStatus && !stages.includes(body.status)) {
      return NextResponse.json({ error: "Unknown processing stage." }, { status: 400 });
    }

    const current = await prisma.laundryRequest.findUnique({
      where: { id },
      select: { status: true, collectedAt: true, expectedDeliveryAt: true, recordedWeightKg: true, updatedAt: true },
    });

    if (!current) {
      return NextResponse.json({ error: "This laundry batch could not be found." }, { status: 404 });
    }

    if (hasStatus) {
      const currentIndex = stages.indexOf(current.status);
      const nextIndex = stages.indexOf(body.status);
      if (nextIndex !== currentIndex + 1) {
        return NextResponse.json({ error: "Move the batch forward one processing stage at a time." }, { status: 409 });
      }
    }

    const now = new Date();
    let collectionTimestamp = current.collectedAt;
    if (!collectionTimestamp && body.status === "COLLECTED") {
      collectionTimestamp = now;
    } else if (!collectionTimestamp && current.status !== "REQUESTED") {
      // Requests created before collection timestamps were added can use their
      // last recorded update as a safe migration fallback.
      collectionTimestamp = current.updatedAt;
    }

    let expectedDeliveryAt = null;
    if (hasExpectedDelivery) {
      expectedDeliveryAt = new Date(body.expectedDeliveryAt);
      if (!body.expectedDeliveryAt || Number.isNaN(expectedDeliveryAt.getTime())) {
        return NextResponse.json({ error: "Enter a valid expected delivery date and time." }, { status: 400 });
      }
      if (!collectionTimestamp) {
        return NextResponse.json({ error: "Record the batch as collected before setting expected delivery." }, { status: 409 });
      }
      const latestAllowed = new Date(collectionTimestamp.getTime() + DELIVERY_WINDOW_MS);
      if (expectedDeliveryAt < collectionTimestamp || expectedDeliveryAt > latestAllowed) {
        return NextResponse.json({ error: "Expected delivery must be between collection and 7 days after collection." }, { status: 400 });
      }
    }

    let recordedWeightKg = null;
    if (hasWeight) {
      recordedWeightKg = Number(body.recordedWeightKg);
      if (!Number.isFinite(recordedWeightKg) || recordedWeightKg <= 0 || recordedWeightKg > 100) {
        return NextResponse.json({ error: "Recorded weight must be a positive value up to 100 kg." }, { status: 400 });
      }
    }

    const deliveryChanged = hasExpectedDelivery && current.expectedDeliveryAt?.getTime() !== expectedDeliveryAt.getTime();
    const data = {};
    if (hasStatus) data.status = body.status;
    if (hasNotes) data.notes = String(body.notes ?? "").slice(0, 500);
    if (!current.collectedAt && collectionTimestamp && (body.status === "COLLECTED" || hasExpectedDelivery)) {
      data.collectedAt = collectionTimestamp;
    }
    if (hasExpectedDelivery && deliveryChanged) data.expectedDeliveryAt = expectedDeliveryAt;
    if (hasWeight) data.recordedWeightKg = recordedWeightKg;

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.laundryRequest.update({
        where: { id },
        data,
        include: requestInclude,
      });

      if (deliveryChanged) {
        await tx.deliveryUpdate.create({
          data: { requestId: id, staffId: user.id, expectedDeliveryAt },
        });
      }

      return updated;
    });

    return NextResponse.json({ ...result, qrPayload: createQrPayload(result) });
  } catch (error) {
    if (isDatabaseUnavailable(error)) {
      return NextResponse.json({ error: "Database is temporarily unavailable. Please try again." }, { status: 503 });
    }
    if (isDatabaseSchemaError(error)) {
      return NextResponse.json({ error: "Database schema is not up to date. Run the database migration and try again." }, { status: 503 });
    }
    return NextResponse.json({ error: "Could not update this laundry request." }, { status: 404 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in to delete a laundry request." }, { status: 401 });
    }
    if (user.role !== "STUDENT") {
      return NextResponse.json({ error: "Only students can delete their own laundry requests." }, { status: 403 });
    }

    const { id } = await params;
    const deleted = await prisma.laundryRequest.deleteMany({
      where: { id, userId: user.id, status: "REQUESTED" },
    });

    if (deleted.count === 1) {
      return NextResponse.json({ ok: true, id });
    }

    const existing = await prisma.laundryRequest.findUnique({
      where: { id },
      select: { userId: true, status: true },
    });

    if (!existing || existing.userId !== user.id) {
      return NextResponse.json({ error: "This laundry request could not be found." }, { status: 404 });
    }

    return NextResponse.json(
      { error: "This request can no longer be deleted because processing has started." },
      { status: 409 }
    );
  } catch (error) {
    if (isDatabaseUnavailable(error)) {
      return NextResponse.json({ error: "Database is temporarily unavailable. Please try again." }, { status: 503 });
    }
    if (isDatabaseSchemaError(error)) {
      return NextResponse.json({ error: "Database schema is not up to date. Run the database migration and try again." }, { status: 503 });
    }
    return NextResponse.json({ error: "Could not delete this laundry request." }, { status: 500 });
  }
}
