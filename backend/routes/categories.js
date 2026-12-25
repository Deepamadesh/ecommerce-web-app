const router = require('express').Router();
const { protect, admin } = require('../middleware/auth');
const ctrl = require('../controllers/categoryController');

router.get('/', ctrl.getCategories);
router.post('/', protect, admin, ctrl.createCategory);
router.put('/:id', protect, admin, ctrl.updateCategory);
router.delete('/:id', protect, admin, ctrl.deleteCategory);

module.exports = router;
