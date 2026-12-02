const citizenService = require('../services/citizen.service');
const asyncHandler = require('../helpers/asyncHandler');
const { str } = require('../validators/fieldValidator');

/**
 * Get current citizen profile + completeness score
 * GET /api/v1/citizen/profile
 */
const getProfile = asyncHandler(async (req, res) => {
  const result = await citizenService.getCitizenProfile(req.user._id);

  return res.status(200).json({
    success: true,
    message: 'Citizen profile retrieved successfully.',
    data: result,
  });
});

/**
 * Update current citizen profile and sync User name & phone
 * PUT /api/v1/citizen/profile
 */
const updateProfile = asyncHandler(async (req, res) => {
  // Fix 4: Validate field types if present
  if (req.body.birthdate && isNaN(new Date(req.body.birthdate).getTime())) {
    return res.status(400).json({
      success: false,
      message: 'Validation error: birthdate must be a valid date.',
      data: null,
    });
  }

  const stringFields = [
    'first_name',
    'middle_name',
    'last_name',
    'suffix',
    'gender',
    'civil_status',
    'contact_number',
    'purok_zone',
    'street_address',
    'barangay',
    'city',
    'province',
    'occupation',
    'emergency_contact_name',
    'emergency_contact_number',
    'valid_id_type',
    'valid_id_number',
  ];

  for (const field of stringFields) {
    if (req.body[field] !== undefined && req.body[field] !== null && typeof req.body[field] !== 'string') {
      return res.status(400).json({
        success: false,
        message: `Validation error: ${field} must be a string.`,
        data: null,
      });
    }
  }

  // Rules already enforced in the browser must also hold for direct API calls.
  const fieldMaxLengths = {
    first_name: 100, middle_name: 100, last_name: 100, suffix: 20,
    gender: 20, civil_status: 20, contact_number: 30,
    purok_zone: 100, street_address: 200, barangay: 100, city: 100,
    province: 100, occupation: 100, emergency_contact_name: 100,
    emergency_contact_number: 30, valid_id_type: 50, valid_id_number: 50,
  };
  try {
    for (const field of stringFields) {
      if (typeof req.body[field] === 'string') {
        req.body[field] = str(req.body[field], field, { max: fieldMaxLengths[field] });
      }
    }
  } catch (err) {
    return res.status(err.statusCode || 400).json({
      success: false,
      message: err.message,
      data: null,
    });
  }

  if (req.body.birthdate && new Date(req.body.birthdate).getTime() > Date.now()) {
    return res.status(400).json({
      success: false,
      message: 'Validation error: birthdate cannot be in the future.',
      data: null,
    });
  }

  if (req.body.gender !== undefined && !['male', 'female', 'other', ''].includes(req.body.gender)) {
    return res.status(400).json({
      success: false,
      message: 'Validation error: gender must be a valid option.',
      data: null,
    });
  }

  if (req.body.civil_status !== undefined && !['single', 'married', 'widowed', 'separated'].includes(req.body.civil_status)) {
    return res.status(400).json({
      success: false,
      message: 'Validation error: civil_status must be a valid option.',
      data: null,
    });
  }

  const result = await citizenService.updateCitizenProfile(
    req.user._id,
    req.body,
    req.ip,
    req.get('User-Agent')
  );

  return res.status(200).json({
    success: true,
    message: 'Citizen profile updated successfully.',
    data: result,
  });
});

/**
 * Get reusable profile data for prefilling forms
 * GET /api/v1/citizen/profile/reuse
 */
const getReuseData = asyncHandler(async (req, res) => {
  const result = await citizenService.getProfileReuseData(req.user._id);

  return res.status(200).json({
    success: true,
    message: 'Profile reuse data retrieved successfully.',
    data: result,
  });
});

/**
 * Get active document types for catalog
 * GET /api/v1/citizen/catalog
 */
const getCatalog = asyncHandler(async (req, res) => {
  const result = await citizenService.getActiveCatalog(req.user ? req.user._id : null);

  return res.status(200).json({
    success: true,
    message: 'Active document catalog retrieved successfully.',
    data: result,
  });
});

module.exports = {
  getProfile,
  updateProfile,
  getReuseData,
  getCatalog,
};

