/**
 * Small declarative field validators shared by controllers and services.
 *
 * Hand-rolled to match the project's existing validator style (no new
 * dependency). All failures carry statusCode 400 so the global error handler
 * returns a clean 400 instead of a TypeError-driven 500.
 */

class ValidationError extends Error {
  constructor(field, message) {
    super(message);
    this.statusCode = 400;
    this.code = 'VALIDATION_ERROR';
    this.field = field;
  }
}

/**
 * Validate + trim a string field.
 * Undefined/null are treated as empty; empty is allowed unless `required`.
 * Any other type (number, array, object, boolean) is rejected with 400.
 */
function str(value, field, { min = 0, max = 500, pattern, required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new ValidationError(field, `Validation error: ${field} is required.`);
    return '';
  }
  if (typeof value !== 'string') {
    throw new ValidationError(field, `Validation error: ${field} must be a string.`);
  }

  const trimmed = value.trim();
  if (required && trimmed.length === 0) {
    throw new ValidationError(field, `Validation error: ${field} is required.`);
  }
  if (trimmed.length < min) {
    throw new ValidationError(field, `Validation error: ${field} must be at least ${min} characters.`);
  }
  if (trimmed.length > max) {
    throw new ValidationError(field, `Validation error: ${field} must be at most ${max} characters.`);
  }
  if (pattern && trimmed && !pattern.test(trimmed)) {
    throw new ValidationError(field, `Validation error: ${field} has an invalid format.`);
  }
  return trimmed;
}

module.exports = { ValidationError, str };
