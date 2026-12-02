const { DocumentType, DocumentRequest, AuditLog } = require('../models');
const { str } = require('../validators/fieldValidator');

/**
 * List all document types (including inactive)
 */
async function getAllDocumentTypes() {
  return DocumentType.find({}).sort({ created_at: -1 }).lean();
}

/**
 * Get document type by ID
 */
async function getDocumentTypeById(id) {
  const docType = await DocumentType.findById(id);
  if (!docType) {
    const error = new Error('Document type not found.');
    error.statusCode = 404;
    throw error;
  }
  return docType;
}

/**
 * Create a new document type
 */
async function createDocumentType(data, actorUser, ipAddress, userAgent) {
  const { name, code, description, fee, processing_days, requirements, is_active } = data;

  const trimmedName = str(name, 'name', { min: 1, max: 100 });
  const normalizedCode = str(code, 'code', { min: 1, max: 50 }).toUpperCase();
  const trimmedDescription = str(description, 'description', { max: 500 });
  const requirementsList = Array.isArray(requirements)
    ? requirements.map((item, i) => str(item, `requirements[${i}]`, { max: 500 }))
    : [];
  const existing = await DocumentType.findOne({ code: normalizedCode });
  if (existing) {
    const error = new Error(`Document type with code "${normalizedCode}" already exists.`);
    error.statusCode = 409;
    throw error;
  }

  const newDocType = await DocumentType.create({
    name: trimmedName,
    code: normalizedCode,
    description: trimmedDescription,
    fee: fee !== undefined ? Number(fee) : 0,
    processing_days: processing_days !== undefined ? Number(processing_days) : 1,
    requirements: requirementsList,
    is_active: is_active !== undefined ? Boolean(is_active) : true,
  });

  await AuditLog.create({
    user_id: actorUser._id,
    actor_name: actorUser.full_name,
    action: 'DOCUMENT_TYPE_CREATE',
    module: 'ADMIN',
    target_id: newDocType._id.toString(),
    target_type: 'DocumentType',
    details: { name: newDocType.name, code: newDocType.code, fee: newDocType.fee },
    ip_address: ipAddress || '',
    user_agent: userAgent || '',
  });

  return newDocType;
}

/**
 * Update an existing document type
 */
async function updateDocumentType(id, data, actorUser, ipAddress, userAgent) {
  const docType = await DocumentType.findById(id);
  if (!docType) {
    const error = new Error('Document type not found.');
    error.statusCode = 404;
    throw error;
  }

  const updatableFields = ['name', 'code', 'description', 'fee', 'processing_days', 'requirements', 'is_active'];

  const normalizedCode = data.code !== undefined
    ? str(data.code, 'code', { min: 1, max: 50 }).toUpperCase()
    : null;
  if (normalizedCode && normalizedCode !== docType.code) {
    const duplicate = await DocumentType.findOne({ code: normalizedCode });
    if (duplicate) {
      const error = new Error(`Document type with code "${data.code}" already exists.`);
      error.statusCode = 409;
      throw error;
    }
    docType.code = normalizedCode;
  }

  for (const field of updatableFields) {
    if (field !== 'code' && data[field] !== undefined) {
      if (field === 'name' || field === 'description') {
        docType[field] = str(data[field], field, { max: field === 'name' ? 100 : 500 });
      } else if (field === 'requirements') {
        docType[field] = Array.isArray(data[field])
          ? data[field].map((item, i) => str(item, `requirements[${i}]`, { max: 500 }))
          : [];
      } else if (field === 'fee' || field === 'processing_days') {
        docType[field] = Number(data[field]);
      } else if (field === 'is_active') {
        docType[field] = Boolean(data[field]);
      } else {
        docType[field] = data[field];
      }
    }
  }

  await docType.save();

  await AuditLog.create({
    user_id: actorUser._id,
    actor_name: actorUser.full_name,
    action: 'DOCUMENT_TYPE_UPDATE',
    module: 'ADMIN',
    target_id: docType._id.toString(),
    target_type: 'DocumentType',
    details: { name: docType.name, code: docType.code, updated_fields: Object.keys(data) },
    ip_address: ipAddress || '',
    user_agent: userAgent || '',
  });

  return docType;
}

/**
 * Delete a document type
 * Strictly blocked if referenced by any DocumentRequest; suggests deactivation instead
 */
async function deleteDocumentType(id, actorUser, ipAddress, userAgent) {
  const docType = await DocumentType.findById(id);
  if (!docType) {
    const error = new Error('Document type not found.');
    error.statusCode = 404;
    throw error;
  }

  // Check if any document requests reference this document type
  const requestCount = await DocumentRequest.countDocuments({ document_type_id: id });
  if (requestCount > 0) {
    const error = new Error(
      `Cannot delete document type "${docType.name}" because ${requestCount} existing document request(s) reference it. Please deactivate it instead.`
    );
    error.statusCode = 400;
    throw error;
  }

  await DocumentType.findByIdAndDelete(id);

  await AuditLog.create({
    user_id: actorUser._id,
    actor_name: actorUser.full_name,
    action: 'DOCUMENT_TYPE_DELETE',
    module: 'ADMIN',
    target_id: id.toString(),
    target_type: 'DocumentType',
    details: { name: docType.name, code: docType.code },
    ip_address: ipAddress || '',
    user_agent: userAgent || '',
  });

  return {
    message: `Document type "${docType.name}" deleted successfully.`,
  };
}

module.exports = {
  getAllDocumentTypes,
  getDocumentTypeById,
  createDocumentType,
  updateDocumentType,
  deleteDocumentType,
};

