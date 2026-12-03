import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { uploadPhotoToCloudinary } from "@/lib/cloudinary";
import { isDatabaseSchemaError, isDatabaseUnavailable } from "@/lib/prisma-errors";

export const runtime = "nodejs";

const MAX_PHOTOS = 6;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

export async function POST(request, { params }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in before uploading laundry photos." }, { status: 401 });
    }

    const { id } = await params;
    const laundryRequest = await prisma.laundryRequest.findUnique({
      where: { id },
      select: { id: true, userId: true, studentId: true, batchTag: true, status: true },
    });
    if (!laundryRequest) {
      return NextResponse.json({ error: "This laundry batch could not be found." }, { status: 404 });
    }

    const requestedType = new URL(request.url).searchParams.get("type") || "STUDENT_SUBMISSION";
    if (!["STUDENT_SUBMISSION", "STAFF_RETURN"].includes(requestedType)) {
      return NextResponse.json({ error: "Unknown laundry photo type." }, { status: 400 });
    }
    if (requestedType === "STUDENT_SUBMISSION" && (user.role !== "STUDENT" || laundryRequest.userId !== user.id)) {
      return NextResponse.json({ error: "You can only upload photos for your own laundry batch." }, { status: 403 });
    }
    if (requestedType === "STUDENT_SUBMISSION" && laundryRequest.status !== "REQUESTED") {
      return NextResponse.json({ error: "Student intake photos can only be added before processing starts." }, { status: 409 });
    }
    if (requestedType === "STAFF_RETURN" && (user.role !== "STAFF" || !["READY", "DELIVERED"].includes(laundryRequest.status))) {
      return NextResponse.json({ error: "Only authenticated staff can upload return photos for READY or DELIVERED batches." }, { status: 403 });
    }

    const form = await request.formData();
    const files = form.getAll("photos").filter((value) => typeof value?.arrayBuffer === "function");
    if (!files.length) {
      return NextResponse.json({ error: "Choose at least one photo." }, { status: 400 });
    }
    if (files.length > MAX_PHOTOS) {
      return NextResponse.json({ error: `Upload no more than ${MAX_PHOTOS} photos at a time.` }, { status: 400 });
    }
    for (const file of files) {
      if (!String(file.type || "").startsWith("image/")) {
        return NextResponse.json({ error: "Only image files can be uploaded." }, { status: 400 });
      }
      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json({ error: "Each photo must be 10 MB or smaller." }, { status: 400 });
      }
    }

    const photoType = requestedType;
    const folder = `washday/${photoType === "STAFF_RETURN" ? "return" : "intake"}/${laundryRequest.studentId}`;
    const uploaded = [];
    for (const file of files) {
      const sourceKey = `upload-${crypto.randomUUID()}`;
      const cloudPhoto = await uploadPhotoToCloudinary(file, {
        folder,
        publicId: `${laundryRequest.batchTag}-${sourceKey}`,
      });
      const saved = await prisma.laundryPhoto.create({
        data: {
          sourceKey,
          userId: laundryRequest.userId,
          studentId: laundryRequest.studentId,
          requestId: laundryRequest.id,
          url: cloudPhoto.url,
          label: photoType === "STAFF_RETURN" ? "Staff return photo" : "Student intake photo",
          isDemo: false,
          uploaderRole: user.role,
          photoType,
        },
      });
      uploaded.push(saved);
    }

    return NextResponse.json({ photos: uploaded }, { status: 201 });
  } catch (error) {
    console.error("Laundry photo upload error:", error);
    if (error?.code === "PHOTO_STORAGE_NOT_CONFIGURED") {
      return NextResponse.json({ error: "Photo storage is not configured. Add the Cloudinary environment variables and try again." }, { status: 503 });
    }
    if (error?.code === "PHOTO_STORAGE_UPLOAD_FAILED") {
      return NextResponse.json({ error: "The photo could not be uploaded. Your laundry operation was not changed." }, { status: 502 });
    }
    if (isDatabaseUnavailable(error)) {
      return NextResponse.json({ error: "Database is temporarily unavailable. Please try again." }, { status: 503 });
    }
    if (isDatabaseSchemaError(error)) {
      return NextResponse.json({ error: "Photo storage tables are not up to date. Run the database migration and try again." }, { status: 503 });
    }
    return NextResponse.json({ error: "Could not save the laundry photos." }, { status: 500 });
  }
}
