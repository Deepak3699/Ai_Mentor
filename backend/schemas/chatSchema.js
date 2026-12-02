import { z } from "zod";

export const optionalCourseIdSchema = z
  .union([
    z.string().trim().min(1, "Course ID must be a positive integer"),
    z
      .number()
      .int("Course ID must be a positive integer")
      .positive("Course ID must be a positive integer"),
  ])
  .refine(
    (value) => {
      const numericValue = Number(value);
      return Number.isInteger(numericValue) && numericValue > 0;
    },
    { message: "Course ID must be a positive integer" },
  )
  .transform((value) => Number(value))
  .optional();

export const chatSchema = z.object({
  message: z
    .string({
      required_error: "Message is required",
      invalid_type_error: "Message must be a string",
    })
    .trim()
    .min(1, "Message is required")
    .max(1000, "Message cannot exceed 1000 characters"),
  history: z.unknown().optional(),
  courseId: optionalCourseIdSchema,
});

export const assistantContextQuerySchema = z.object({
  courseId: optionalCourseIdSchema,
});

export const chatRequestSchema = chatSchema;
