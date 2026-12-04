import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { requestSchema, validateRequestSchedule } from "@/lib/validation";
import { currentWeekBounds, MAX_BATCHES_PER_WEEK, weeklyLimitError } from "@/lib/request-limits";
import { createQrPayload } from "@/lib/qr";
import { isDatabaseSchemaError, isDatabaseUnavailable } from "@/lib/prisma-errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request) {
        try {
            const user = await getCurrentUser();
            if (!user)
                return NextResponse.json({ error: "Sign in to see laundry requests." }, { status: 401 });
            const requests = await prisma.laundryRequest.findMany({
                where: user.role === "STAFF" ? undefined : { userId: user.id },
                include: {
                    disputes: { orderBy: { createdAt: "desc" } },
                    photos: { orderBy: { createdAt: "asc" } },
                    ...(user.role === "STAFF" ? {
                        deliveryUpdates: {
                            orderBy: { changedAt: "desc" },
                            include: { staff: { select: { id: true, name: true, email: true } } },
                        },
                    } : {}),
                },
                orderBy: { createdAt: "desc" },
            });
            
            return NextResponse.json(requests.map((request) => ({ ...request, qrPayload: createQrPayload(request) })));
        }
        catch (error) {
            console.error("Load laundry requests error:", error);
            if (isDatabaseUnavailable(error)) {
                return NextResponse.json({ error: "Database is temporarily unavailable. Please try again." }, { status: 503 });
            }
            if (isDatabaseSchemaError(error)) {
                return NextResponse.json({ error: "Database schema is not up to date. Run the database migration and try again." }, { status: 503 });
            }
            return NextResponse.json({ error: "Could not load laundry requests." }, { status: 500 });
        }
    }
async function createRequestWithWeeklyLimit({ user, data, now }) {
    const hostelCode = String(user.hostel ?? "WL").replace(/[^a-z]/gi, "").slice(0, 2).toUpperCase() || "WL";
    const { start, end } = currentWeekBounds(now);
    let attempt = 0;
    while (attempt < 3) {
        try {
            return await prisma.$transaction(async (tx) => {
                await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${user.id}))`;
                const weeklyCount = await tx.laundryRequest.count({ where: { userId: user.id, createdAt: { gte: start, lt: end } } });
                if (weeklyCount >= MAX_BATCHES_PER_WEEK)
                    throw weeklyLimitError(weeklyCount);

                const totalRequestCount = await tx.laundryRequest.count();
                let suffix = totalRequestCount + 1;
                let batchTag = null;
                while (!batchTag) {
                    const candidate = `${hostelCode}-${String(now.getFullYear()).slice(-2)}${String(suffix).padStart(2, "0")}`;
                    const existing = await tx.laundryRequest.findUnique({ where: { batchTag: candidate }, select: { id: true } });
                    if (!existing)
                        batchTag = candidate;
                    suffix += 1;
                }

                return tx.laundryRequest.create({
                    data: {
                        studentName: user.name,
                        studentId: user.studentId,
                        userId: user.id,
                        room: user.room,
                        hostel: user.hostel,
                        phone: user.phone,
                        items: JSON.stringify(data.items),
                        pickupAt: new Date(data.pickupAt),
                        dropOffAt: new Date(data.dropOffAt),
                        expectedAt: new Date(data.expectedAt),
                        notes: data.notes ?? "",
                        batchTag,
                    },
                    include: { disputes: true },
                });
            }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 });
        } catch (error) {
            if (!["P2002", "P2034"].includes(error?.code) || attempt === 2)
                throw error;
            attempt += 1;
        }
    }
}

export async function POST(request) {
        try {
            const user = await getCurrentUser();
            if (!user)
                return NextResponse.json({ error: "Sign in to create a laundry request." }, { status: 401 });
            if (user.role !== "STUDENT")
                return NextResponse.json({ error: "Only student accounts can create laundry requests." }, { status: 403 });
            if (!user.studentId || !user.room || !user.hostel || !user.phone)
                return NextResponse.json({ error: "Your laundry profile is incom    plete. Ask the laundry desk to update it." }, { status: 400 });
            const body = await request.json();
            const parsed = requestSchema.safeParse(body);
            if (!parsed.success)
                return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Review the request details." }, { status: 400 });
            const now = new Date();
            const scheduleError = validateRequestSchedule(parsed.data, now);
            if (scheduleError)
                return NextResponse.json({ error: scheduleError }, { status: 400 });
            const result = await createRequestWithWeeklyLimit({ user, data: parsed.data, now });
            return NextResponse.json({ ...result, qrPayload: createQrPayload(result) }, { status: 201 });
        }
        catch (error) {
            if (isDatabaseUnavailable(error)) {
                return NextResponse.json({ error: "Database is temporarily unavailable. Please try again." }, { status: 503 });
            }
            if (isDatabaseSchemaError(error)) {
                return NextResponse.json({ error: "Database schema is not up to date. Run the database migration and try again." }, { status: 503 });
            }
            if (error?.code === "WEEKLY_REQUEST_LIMIT") {
                return NextResponse.json({ error: error.message, code: error.code, weeklyCount: error.weeklyCount, weeklyLimit: MAX_BATCHES_PER_WEEK }, { status: 429 });
            }
            return NextResponse.json({ error: "Could not create the laundry request. Try again." }, { status: 500 });
        }
    }
