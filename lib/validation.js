
import { z } from "zod";

const dateField = z
  .string()
  .min(1, "Choose a date and time.")
  .refine(
    (value) => !Number.isNaN(new Date(value).getTime()),
    "Enter a valid date and time."
  );
                                                                                                                                      
export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const requestSchema = z
  .object({
    items: z
      .array(
        z.object({
          name: z.string().trim().min(1, "Add an item name."),
          quantity: z.coerce.number().int().min(1).max(99),
        })
      )
      .min(1, "Add at least one laundry item."),
    pickupAt: dateField,
    dropOffAt: dateField,
    expectedAt: dateField,
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    const totalItems = data.items.reduce((total, item) => total + item.quantity, 0);
  if (totalItems > 0 && totalItems <= 9) {
  ctx.addIssue({code: "custom",path: ["items"],message: "Each laundry batch must contain between 5 and 9 clothes.",
  });
}
  });

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DROP_OFF_DAYS = 7;
const MIN_EXPECTED_COMPLETION_DAYS = 7;
const MAX_EXPECTED_COMPLETION_DAYS = 10;

export function validateRequestSchedule(data, now = new Date()) {
  const pickupAt = new Date(data.pickupAt);
  const dropOffAt = new Date(data.dropOffAt);
  const expectedAt = new Date(data.expectedAt);
  const latestDropOff = new Date(now.getTime() + MAX_DROP_OFF_DAYS * DAY_MS);
  const earliestExpected = new Date(dropOffAt.getTime() + MIN_EXPECTED_COMPLETION_DAYS * DAY_MS);
  const latestExpected = new Date(dropOffAt.getTime() + MAX_EXPECTED_COMPLETION_DAYS * DAY_MS);

  if (pickupAt < now)
    return "Collection window cannot be in the past.";
  if (dropOffAt < now || dropOffAt > latestDropOff)
    return "Laundry drop-off must be between now and 7 days from now.";
  if (dropOffAt < pickupAt)
    return "Laundry drop-off must be after the collection window.";
  if (expectedAt < earliestExpected || expectedAt > latestExpected)
    return "Expected completion must be 7 to 10 days after laundry drop-off.";
  return null;
}

export const disputeSchema = z.object({
  requestId: z.string().min(1),
  type: z.string().trim().min(1, "Choose an issue type."),
  description: z
    .string()
    .trim()
    .min(8, "Describe the issue in a little more detail.")
    .max(1000),
});

// New registration validation
export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(80),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address.")
    .max(254),
  studentId: z.string().trim().toUpperCase().min(3).max(30),
  hostel: z.string().trim().min(2).max(60),
  room: z.string().trim().min(1).max(20),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9\s()-]{5,18}[0-9]$/),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password must be 72 characters or fewer.")
    .regex(/[A-Za-z]/, "Password must include at least one letter.")
    .regex(/[0-9]/, "Password must include at least one number."),
})
