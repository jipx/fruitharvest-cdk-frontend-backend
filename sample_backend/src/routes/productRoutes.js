const router = require('express').Router();
const productController = require('../controllers/productController');
const {
  validateProductBody,
  validateProductIdParam,
} = require('../middleware/validationMiddleware');
const { requireIdempotency } = require('../middleware/idempotencyMiddleware');

router.get('/', productController.list);

router.post(
  '/',
  validateProductBody,
  requireIdempotency({ ttlHours: 24 }),
  productController.create,
);

router.get('/:productId', validateProductIdParam, productController.get);

router.put(
  '/:productId',
  validateProductIdParam,
  validateProductBody,
  requireIdempotency({ ttlHours: 24 }),
  productController.update,
);

router.delete('/:productId', validateProductIdParam, productController.remove);

module.exports = router;
