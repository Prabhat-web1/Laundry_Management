import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isDatabaseSchemaError, isDatabaseUnavailable } from "@/lib/prisma-errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const deliveryHistoryInclude = {
  orderBy: { changedAt: "desc" },
  include: { staff: { select: { id: true, name: true, email: true } } },
};

export async function GET(request, { params }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in to view student records." }, { status: 401 });
    }
    if (user.role !== "STAFF") {
      return NextResponse.json({ error: "Laundry staff access is required." }, { status: 403 });
    }

    const { studentId: rawStudentId } = await params;
    const studentId = decodeURIComponent(rawStudentId ?? "").trim().toUpperCase();
    const filter = new URL(request.url).searchParams.get("filter")?.toUpperCase() || "ALL";
    if (!studentId) {
      return NextResponse.json({ error: "Enter a student ID." }, { status: 400 });
    }
    if (!["ALL", "ACTIVE", "COMPLETED", "DISPUTED"].includes(filter)) {
      return NextResponse.json({ error: "Unknown student record filter." }, { status: 400 });
    }

    const student = await prisma.user.findFirst({
      where: { role: "STUDENT", studentId },
      select: { id: true, name: true, email: true, studentId: true, room: true, hostel: true, phone: true },
    });
    if (!student) {
      return NextResponse.json({ error: "No student was found with that Student ID." }, { status: 404 });
    }

    const requestWhere = {
      userId: student.id,
      ...(filter === "ACTIVE" ? { status: { not: "DELIVERED" } } : {}),
      ...(filter === "COMPLETED" ? { status: "DELIVERED" } : {}),
      ...(filter === "DISPUTED" ? { disputes: { some: {} } } : {}),
    };

    const requests = await prisma.laundryRequest.findMany({
      where: requestWhere,
      include: {
        disputes: { orderBy: { createdAt: "desc" } },
        photos: { orderBy: { createdAt: "asc" } },
        deliveryUpdates: deliveryHistoryInclude,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ student, requests, filter });
  } catch (error) {
    console.error("Load student records error:", error);
    if (isDatabaseUnavailable(error)) {
      return NextResponse.json({ error: "Database is temporarily unavailable. Please try again." }, { status: 503 });
    }
    if (isDatabaseSchemaError(error)) {
      return NextResponse.json({ error: "Database schema is not up to date. Run the database migration and try again." }, { status: 503 });
    }
    return NextResponse.json({ error: "Could not load student records." }, { status: 500 });
  }
}
