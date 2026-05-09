const router = require('express').Router();
const healthController = require('../controllers/healthController');

router.get('/health', healthController.health);
router.get('/ready', healthController.ready);
router.get('/health/deep', healthController.deepHealth);

module.exports = router;
