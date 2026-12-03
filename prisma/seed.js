/*
 * Demo-data seed (JavaScript port of the original prisma/seed.ts, corrected for the current schema:
 * Dispute now requires itemName/issueType). Idempotent: users are upserted, the sample request is
 * created only when the student has none. Run with:  pnpm db:seed
 */
const bcrypt = require("bcryptjs");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const demoPhotoCatalog = [
  {
    label: "Demo evidence · Intake bag",
    url: "https://images.unsplash.com/photo-1545173168-9f1947eebb7f?auto=format&fit=crop&w=1200&q=80",
  },
  {
    label: "Demo evidence · Folded items",
    url: "https://images.unsplash.com/photo-1582735689369-4fe89db7114c?auto=format&fit=crop&w=1200&q=80",
  },
  {
    label: "Demo evidence · Laundry desk",
    url: "https://images.unsplash.com/photo-1517677208171-0bc6725a3e60?auto=format&fit=crop&w=1200&q=80",
  },
];

async function attachDemoPhotos(student) {
  if (!student.studentId)
    return 0;
  const request = await prisma.laundryRequest.findFirst({
    where: { userId: student.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, batchTag: true },
  });
  if (!request)
    return 0;

  for (const [index, photo] of demoPhotoCatalog.entries()) {
    await prisma.laundryPhoto.upsert({
      where: { sourceKey: `demo-${student.studentId}-${request.id}-${index}` },
      update: { userId: student.id, studentId: student.studentId, requestId: request.id, url: photo.url, label: `${photo.label} · ${request.batchTag}`, isDemo: true, uploaderRole: "STUDENT", photoType: "STUDENT_SUBMISSION" },
      create: { sourceKey: `demo-${student.studentId}-${request.id}-${index}`, userId: student.id, studentId: student.studentId, requestId: request.id, url: photo.url, label: `${photo.label} · ${request.batchTag}`, isDemo: true, uploaderRole: "STUDENT", photoType: "STUDENT_SUBMISSION" },
    });
  }
  return demoPhotoCatalog.length;
}

async function main() {
  const passwordHash = await bcrypt.hash("washday123", 10);

  const student = await prisma.user.upsert({
    where: { email: "student@washday.demo" },
    update: { passwordHash, name: "Aarav Mehta", role: "STUDENT", studentId: "STU-1024", room: "B-204", hostel: "Maple House", phone: "+91 98765 43210" },
    create: { email: "student@washday.demo", passwordHash, name: "Aarav Mehta", role: "STUDENT", studentId: "STU-1024", room: "B-204", hostel: "Maple House", phone: "+91 98765 43210" },
  });

  const rohan = await prisma.user.upsert({
    where: { email: "rohan@washday.demo" },
    update: { passwordHash, name: "Rohan Kapoor", role: "STUDENT", studentId: "STU-1088", room: "C-118", hostel: "Cedar House", phone: "+91 98765 43211" },
    create: { email: "rohan@washday.demo", passwordHash, name: "Rohan Kapoor", role: "STUDENT", studentId: "STU-1088", room: "C-118", hostel: "Cedar House", phone: "+91 98765 43211" },
  });

  await prisma.user.upsert({
    where: { email: "staff@washday.demo" },
    update: { passwordHash, name: "Laundry Operations", role: "STAFF" },
    create: { email: "staff@washday.demo", passwordHash, name: "Laundry Operations", role: "STAFF" },
  });

  const requestCount = await prisma.laundryRequest.count({ where: { userId: student.id } });
  if (requestCount === 0) {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const request = await prisma.laundryRequest.create({
      data: {
        studentName: student.name, studentId: student.studentId, userId: student.id,
        room: student.room, hostel: student.hostel, phone: student.phone,
        items: JSON.stringify([{ name: "T-shirts", quantity: 4 }, { name: "Jeans", quantity: 2 }, { name: "Bedsheet", quantity: 1 }]),
        pickupAt: new Date(now - day), dropOffAt: new Date(now + day), expectedAt: new Date(now + 2 * day),
        notes: "Please keep the bedsheet separate.", batchTag: "MA-2601", status: "WASHING", collectedAt: new Date(now - day), expectedDeliveryAt: new Date(now + 2 * day),
      },
    });
    await prisma.dispute.create({
      data: { requestId: request.id, itemName: "Socks", issueType: "Missing item", description: "One sock was missing from the previous batch.", status: "INVESTIGATING", resolution: "" },
    });
  }

  const rohanRequest = await prisma.laundryRequest.findFirst({ where: { userId: rohan.id } });
  if (!rohanRequest) {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    await prisma.laundryRequest.create({
      data: {
        studentName: rohan.name, studentId: rohan.studentId, userId: rohan.id,
        room: rohan.room, hostel: rohan.hostel, phone: rohan.phone,
        items: JSON.stringify([{ name: "Shirts", quantity: 3 }, { name: "Towels", quantity: 2 }]),
        pickupAt: new Date(now - day), dropOffAt: new Date(now - 12 * 60 * 60 * 1000), expectedAt: new Date(now + 2 * day),
        expectedDeliveryAt: new Date(now + 2 * day), collectedAt: new Date(now - 12 * 60 * 60 * 1000),
        notes: "Demo request for the student photo gallery.", batchTag: "CE-DEMO-1088", status: "COLLECTED",
      },
    });
  }

  const students = await prisma.user.findMany({ where: { role: "STUDENT" }, select: { id: true, studentId: true } });
  let photoCount = 0;
  for (const demoStudent of students)
    photoCount += await attachDemoPhotos(demoStudent);
  console.log(`Seed complete: demo accounts ready with ${photoCount} demo laundry photos (password for all three: washday123).`);
}

main()
  .catch((error) => { console.error("Seed failed:", String(error.message).split("\n").filter(Boolean).slice(-2).join(" | ")); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
