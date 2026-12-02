/**
 * Shared list-query validation for staff and admin listing endpoints.
 *
 * Originally file-local to staff.controller.js. Admin routes (All Records,
 * Reports) consumed the same query shapes without calling it, which allowed
 * arrays/objects to reach services and cause 500s or unbounded queries.
 *
 * Rejects array/object params, over-long searches, invalid pagination,
 * invalid ISO date ranges, and malformed document_type_id values.
 */

const MAX_SEARCH_LENGTH = 100;

function validationError(message) {
  const error = new Error(`Validation error: ${message}`);
  error.statusCode = 400;
  return error;
}

function validateListQuery(query = {}) {
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value) || (typeof value === 'object' && value !== null)) {
      throw validationError(`Parameter "${key}" must be a single string, not an array or object.`);
    }
  }

  if (typeof query.search === 'string' && query.search.length > MAX_SEARCH_LENGTH) {
    throw validationError(`Search query cannot exceed ${MAX_SEARCH_LENGTH} characters.`);
  }

  if (query.page !== undefined) {
    const page = Number(query.page);
    if (!Number.isInteger(page) || page < 1) {
      throw validationError('"page" must be a positive integer.');
    }
  }

  if (query.limit !== undefined) {
    const limit = Number(query.limit);
    if (!Number.isInteger(limit) || limit < 1) {
      throw validationError('"limit" must be a positive integer.');
    }
  }

  if (query.from || query.to) {
    if (query.from && Number.isNaN(new Date(query.from).getTime())) {
      throw validationError('"from" date must be a valid ISO date.');
    }
    if (query.to && Number.isNaN(new Date(query.to).getTime())) {
      throw validationError('"to" date must be a valid ISO date.');
    }
    if (query.from && query.to && new Date(query.from) > new Date(query.to)) {
      throw validationError('"from" date must be earlier than or equal to "to" date.');
    }
  }

  if (query.document_type_id && !/^[0-9a-fA-F]{24}$/.test(query.document_type_id)) {
    throw validationError('document_type_id must be a valid 24-character hexadecimal ObjectId.');
  }

  return query;
}

module.exports = { validateListQuery, MAX_SEARCH_LENGTH };
