const router = require('express').Router();
const uploadController = require('../controllers/uploadController');
const { validateUploadBody } = require('../middleware/validationMiddleware');
const { requireIdempotency } = require('../middleware/idempotencyMiddleware');

router.post(
  '/upload-url',
  validateUploadBody,
  requireIdempotency({ ttlHours: 1 }),
  uploadController.createUploadUrl,
);

module.exports = router;
