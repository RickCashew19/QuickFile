const staffService = require('../services/staff.service');
const adminService = require('../services/admin.service');
const reportsService = require('../services/reports.service');
const requestLockService = require('../services/requestLock.service');
const { formatContentDisposition } = require('../helpers/contentDisposition');
const asyncHandler = require('../helpers/asyncHandler');
const { validateListQuery } = require('../middlewares/validateListQuery.middleware');

const getDashboard = asyncHandler(async (req, res) => {
  const result = await staffService.getDashboardKPIs();
  return res.status(200).json({
    success: true,
    message: 'Staff dashboard summary retrieved successfully.',
    data: result,
  });
});

const getLiveStats = asyncHandler(async (req, res) => {
  const result = await staffService.getLiveStats();
  return res.status(200).json({
    success: true,
    message: 'Live request stats retrieved.',
    data: result,
  });
});

const listRequests = asyncHandler(async (req, res) => {
  validateListQuery(req.query);
  const { page, limit, status, document_type_id, from, to, search } = req.query;
  const result = await staffService.listStaffRequests({
    page,
    limit,
    status,
    document_type_id,
    from,
    to,
    search,
  });
  return res.status(200).json({
    success: true,
    message: 'Staff document requests retrieved successfully.',
    data: result,
  });
});

const getRequest = asyncHandler(async (req, res) => {
  const result = await staffService.getStaffRequestDetails(req.params.id);
  return res.status(200).json({
    success: true,
    message: 'Staff request details retrieved successfully.',
    data: result,
  });
});

const appendNotes = asyncHandler(async (req, res) => {
  const { notes, note } = req.body;
  const noteText = notes || note;
  const result = await staffService.appendStaffNotes(
    req.params.id,
    noteText,
    req.user,
    req.ip,
    req.get('User-Agent')
  );
  return res.status(200).json({
    success: true,
    message: 'Staff note appended successfully.',
    data: result,
  });
});

const reviewRequest = asyncHandler(async (req, res) => {
  const result = await staffService.reviewRequest(
    req.params.id,
    req.user,
    req.ip,
    req.get('User-Agent')
  );
  return res.status(200).json({
    success: true,
    message: 'Request moved to UNDER_REVIEW successfully.',
    data: result,
  });
});

const approveRequest = asyncHandler(async (req, res) => {
  const result = await staffService.approveRequest(
    req.params.id,
    req.user,
    req.ip,
    req.get('User-Agent')
  );
  return res.status(200).json({
    success: true,
    message: 'Request APPROVED successfully.',
    data: result,
  });
});

const rejectRequest = asyncHandler(async (req, res) => {
  const { rejection_reason } = req.body;
  const result = await staffService.rejectRequest(
    req.params.id,
    rejection_reason,
    req.user,
    req.ip,
    req.get('User-Agent')
  );
  return res.status(200).json({
    success: true,
    message: 'Request REJECTED successfully.',
    data: result,
  });
});

const prepareRequest = asyncHandler(async (req, res) => {
  const result = await staffService.prepareRequest(
    req.params.id,
    req.user,
    req.ip,
    req.get('User-Agent')
  );
  return res.status(200).json({
    success: true,
    message: 'Request moved to IN_PREPARATION successfully.',
    data: result,
  });
});

const issueRequest = asyncHandler(async (req, res) => {
  const result = await staffService.issueRequest(
    req.params.id,
    req.user,
    req.ip,
    req.get('User-Agent')
  );
  return res.status(200).json({
    success: true,
    message: 'Document issued successfully and marked READY_FOR_PICKUP.',
    data: result,
  });
});

const getPrintData = asyncHandler(async (req, res) => {
  const result = await staffService.getPrintData(req.params.id);
  return res.status(200).json({
    success: true,
    message: 'Official certificate print data retrieved successfully.',
    data: result,
  });
});

const downloadCertificate = asyncHandler(async (req, res) => {
  const { format } = req.query;
  if (format && format !== 'docx') {
    return res.status(400).json({
      success: false,
      message: 'Invalid or unsupported format. Only format=docx is supported.',
      data: null,
    });
  }

  const { buffer, certificate_number } = await staffService.generateCertificateDocx(
    req.params.id,
    req.user,
    req.ip,
    req.get('User-Agent')
  );

  const filename = `certificate-${certificate_number}.docx`;
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader('Content-Disposition', formatContentDisposition('attachment', filename));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  return res.status(200).send(buffer);
});

const releaseRequest = asyncHandler(async (req, res) => {
  const result = await staffService.releaseRequest(
    req.params.id,
    req.body,
    req.user,
    req.ip,
    req.get('User-Agent')
  );
  return res.status(200).json({
    success: true,
    message: 'Document request RELEASED successfully.',
    data: result,
  });
});

const archiveRequest = asyncHandler(async (req, res) => {
  const result = await staffService.archiveRequest(
    req.params.id,
    req.user,
    req.ip,
    req.get('User-Agent')
  );
  return res.status(200).json({
    success: true,
    message: 'Document request ARCHIVED successfully.',
    data: result,
  });
});

const listRecords = asyncHandler(async (req, res) => {
  validateListQuery(req.query);
  const { page, limit, status, document_type_id, from, to, search } = req.query;
  const result = await staffService.listRecords({
    page,
    limit,
    status,
    document_type_id,
    from,
    to,
    search,
  });
  return res.status(200).json({
    success: true,
    message: 'Archived and released records retrieved successfully.',
    data: result,
  });
});

const searchResidents = asyncHandler(async (req, res) => {
  if (Array.isArray(req.query.search) || (typeof req.query.search === 'object' && req.query.search !== null)) {
    return res.status(400).json({
      success: false,
      message: 'Validation error: search parameter must be a single string.',
      data: null,
    });
  }
  const { search } = req.query;
  const result = await staffService.searchResidents(search);
  return res.status(200).json({
    success: true,
    message: 'Matching resident citizens retrieved.',
    data: result,
  });
});

/**
 * Staff verification of a resident's voter registration status. Reuses the
 * admin-managed update service (including its audit trail) but is gated on
 * either can_review_requests or can_prepare_documents at the route layer.
 */
const updateResidentVoterStatus = asyncHandler(async (req, res) => {
  const result = await adminService.updateCitizenVoterStatus(req.params.id, req.body, req.user);
  return res.status(200).json({
    success: true,
    message: 'Resident voter registration status verified and updated successfully.',
    data: result,
  });
});

const createWalkIn = asyncHandler(async (req, res) => {
  const { citizen_id, document_type_id, purpose, copies, form_data } = req.body;
  const result = await staffService.createWalkInRequest({
    citizen_id,
    document_type_id,
    purpose,
    copies,
    form_data,
    files: req.files || [],
    actorUser: req.user,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  });
  return res.status(201).json({
    success: true,
    message: 'Walk-in document request created successfully.',
    data: result,
  });
});

const getReports = asyncHandler(async (req, res) => {
  const { from, to, document_type_id, page, limit } = req.query;
  const result = await reportsService.generateReportData({
    from,
    to,
    document_type_id,
    page,
    limit,
  });
  return res.status(200).json({
    success: true,
    message: 'Aggregated reports generated successfully.',
    data: result,
  });
});

const exportStaffReport = asyncHandler(async (req, res) => {
  const { format, from, to, document_type_id } = req.query;
  const result = await reportsService.exportReport({
    format,
    from,
    to,
    document_type_id,
    scope: 'staff',
    actorUser: req.user,
  });

  if (result.truncated) {
    res.setHeader('X-Export-Truncated', 'true');
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', result.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
  return res.status(200).send(result.buffer);
});

const acquireOrRenewLock = asyncHandler(async (req, res) => {
  const lock = await requestLockService.acquireLock(req.params.id, req.user, {
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  });
  return res.status(200).json({
    success: true,
    message: 'Lock acquired successfully.',
    data: lock,
  });
});

const releaseRequestLock = asyncHandler(async (req, res) => {
  await requestLockService.releaseLock(req.params.id, req.user, {
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
  });
  return res.status(200).json({
    success: true,
    message: 'Lock released successfully.',
    data: null,
  });
});

const getRequestLockStatus = asyncHandler(async (req, res) => {
  const status = await requestLockService.getLockStatus(req.params.id, req.user);
  return res.status(200).json({
    success: true,
    message: 'Lock status retrieved.',
    data: status,
  });
});

module.exports = {
  getDashboard,
  getLiveStats,
  listRequests,
  getRequest,
  appendNotes,
  reviewRequest,
  approveRequest,
  rejectRequest,
  prepareRequest,
  issueRequest,
  getPrintData,
  downloadCertificate,
  releaseRequest,
  archiveRequest,
  listRecords,
  searchResidents,
  updateResidentVoterStatus,
  createWalkIn,
  getReports,
  exportStaffReport,
  acquireOrRenewLock,
  releaseRequestLock,
  getRequestLockStatus,
};
