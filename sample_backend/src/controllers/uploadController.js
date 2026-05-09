const uploadService = require('../services/uploadService');

async function createUploadUrl(req, res, next) {
  try {
    const result = await uploadService.createUploadUrl(req.validatedBody || {});
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { createUploadUrl };
