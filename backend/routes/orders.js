const router = require('express').Router();
const { protect, admin } = require('../middleware/auth');
const ctrl = require('../controllers/orderController');

router.post('/', protect, ctrl.placeOrder);
router.get('/my', protect, ctrl.getMyOrders);
router.get('/', protect, admin, ctrl.getAllOrders);
router.put('/:id/status', protect, admin, ctrl.updateOrderStatus);
router.put('/:id/cancel', protect, ctrl.cancelMyOrder);
router.get('/:id', protect, ctrl.getOrderById);

module.exports = router;
