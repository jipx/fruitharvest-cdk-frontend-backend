const router = require('express').Router();
const inventoryController = require('../controllers/inventoryController');
const {
  validateProductIdParam,
  validateInventoryBody,
} = require('../middleware/validationMiddleware');
const { requireIdempotency } = require('../middleware/idempotencyMiddleware');

router.get('/:productId', validateProductIdParam, inventoryController.get);

router.put(
  '/:productId',
  validateProductIdParam,
  validateInventoryBody,
  requireIdempotency({ ttlHours: 24 }),
  inventoryController.update,
);

module.exports = router;
