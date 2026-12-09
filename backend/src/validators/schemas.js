import { z } from "zod";

// .passthrough() keeps any extra fields the controllers rely on (location,
// remarks, etc.) instead of stripping them — we validate the fields that matter
// and leave the rest untouched.

export const registerSchema = z
  .object({
    username: z.string().min(2, "Username must be at least 2 characters").max(50),
    email: z.string().email("A valid email is required"),
    password: z.string().min(6, "Password must be at least 6 characters"),
    tenantCode: z.string().min(1, "Tenant code is required"),
  })
  .passthrough();

export const loginSchema = z
  .object({
    identifier: z.string().min(1, "Email or username is required"),
    password: z.string().min(1, "Password is required"),
  })
  .passthrough();

export const createComplaintSchema = z
  .object({
    title: z.string().min(3, "Title must be at least 3 characters").max(100),
    description: z.string().min(5, "Description must be at least 5 characters").max(500),
    category: z.enum(["Infrastructure", "Sanitation", "Water", "Electricity", "Other"]).optional(),
    priority: z.enum(["Low", "Medium", "High"]).optional(),
  })
  .passthrough();

export const updateStatusSchema = z
  .object({
    complaintId: z.string().min(1, "complaintId is required"),
    status: z.enum(["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"]),
  })
  .passthrough();

export const checkDuplicatesSchema = z
  .object({
    title: z.string().min(1, "title is required"),
    description: z.string().min(1, "description is required"),
  })
  .passthrough();
