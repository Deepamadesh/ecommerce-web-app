const router = require('express').Router();
const { protect, admin } = require('../middleware/auth');
const ctrl = require('../controllers/adminController');

router.use(protect, admin);

router.get('/stats', ctrl.getDashboardStats);
router.get('/users', ctrl.getUsers);
router.put('/users/:id', ctrl.updateUser);
router.get('/newsletter', ctrl.getNewsletterSubscribers);

module.exports = router;
