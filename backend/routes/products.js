const router = require('express').Router();
const { protect, admin } = require('../middleware/auth');
const ctrl = require('../controllers/productController');

router.get('/', ctrl.getProducts);
router.get('/suggestions', ctrl.getSuggestions);
router.get('/:id', ctrl.getProductById);
router.post('/', protect, admin, ctrl.createProduct);
router.put('/:id', protect, admin, ctrl.updateProduct);
router.delete('/:id', protect, admin, ctrl.deleteProduct);

module.exports = router;
