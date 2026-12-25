const router = require('express').Router();
const { protect } = require('../middleware/auth');
const auth = require('../controllers/authController');

router.post('/register', auth.register);
router.post('/login', auth.login);
router.get('/me', protect, auth.getMe);
router.put('/profile', protect, auth.updateProfile);
router.put('/change-password', protect, auth.changePassword);

router.get('/wishlist', protect, auth.getWishlist);
router.post('/wishlist/:productId', protect, auth.toggleWishlist);
router.post('/wishlist-sync', protect, auth.syncWishlist);

module.exports = router;
