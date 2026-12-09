// Generic Zod validation middleware.
// Usage: router.post("/path", validate(someSchema), controller)
// On failure returns 400 with the exact fields that failed; on success it
// replaces req.body with the parsed (sanitized) data and continues.
export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: result.error.issues.map((i) => ({
        field: i.path.join(".") || "(body)",
        message: i.message,
      })),
    });
  }
  req.body = result.data;
  next();
};
