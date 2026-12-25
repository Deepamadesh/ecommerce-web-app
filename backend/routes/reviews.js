const router = require('express').Router();
const { protect } = require('../middleware/auth');
const ctrl = require('../controllers/reviewController');

router.get('/:productId', ctrl.getReviews);
router.post('/:productId', protect, ctrl.addReview);
router.delete('/:id', protect, ctrl.deleteReview);

module.exports = router;
