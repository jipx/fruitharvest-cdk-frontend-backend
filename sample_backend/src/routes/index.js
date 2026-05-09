const router = require('express').Router();
const healthRoutes = require('./healthRoutes');
const productRoutes = require('./productRoutes');
const inventoryRoutes = require('./inventoryRoutes');
const uploadRoutes = require('./uploadRoutes');

router.use('/', healthRoutes);
router.use('/api/v1/products', productRoutes);
router.use('/api/v1/inventory', inventoryRoutes);
router.use('/api/v1', uploadRoutes);

module.exports = router;
