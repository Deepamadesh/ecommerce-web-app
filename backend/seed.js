require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Category = require('./models/Category');
const Product = require('./models/Product');
const Review = require('./models/Review');
const Order = require('./models/Order');
const { slugify } = require('./utils/helpers');

const categories = [
  {
    name: 'Electronics',
    description: 'Headphones, smartwatches, speakers & everyday tech essentials.',
    image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80'
  },
  {
    name: 'Fashion',
    description: 'Timeless apparel, outerwear, footwear & modern accessories.',
    image: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=800&q=80'
  },
  {
    name: 'Home & Living',
    description: 'Minimalist decor, lighting, ceramics & cozy home upgrades.',
    image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=800&q=80'
  },
  {
    name: 'Beauty',
    description: 'Clean skincare, botanical serums & everyday self-care.',
    image: 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80'
  },
  {
    name: 'Sports',
    description: 'Performance gear, hydration & training accessories.',
    image: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=800&q=80'
  },
  {
    name: 'Books',
    description: 'Curated fiction, design monographs & productivity reads.',
    image: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=800&q=80'
  }
];

const products = [
  {
    name: 'Studio Pro Wireless Headphones',
    brand: 'Auralis',
    sku: 'AUR-HP-01',
    category: 'Electronics',
    price: 199.00,
    compareAtPrice: 259.00,
    stock: 24,
    soldCount: 148,
    isFeatured: true,
    tags: ['trending', 'bestseller'],
    description: 'Active noise cancellation with 40-hour battery life, plush memory-foam ear cushions, and lossless USB-C audio for immersive listening anywhere.',
    image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Apex Chrono Smartwatch',
    brand: 'Veloce',
    sku: 'VEL-SW-02',
    category: 'Electronics',
    price: 249.00,
    compareAtPrice: 299.00,
    stock: 15,
    soldCount: 112,
    isFeatured: true,
    tags: ['trending', 'new'],
    description: 'AMOLED edge-to-edge display, built-in GPS, heart-rate and sleep tracking, 7-day battery, and 5ATM water resistance in brushed aluminum.',
    image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Nordic Portable Bluetooth Speaker',
    brand: 'Klang',
    sku: 'KLA-SP-03',
    category: 'Electronics',
    price: 89.00,
    compareAtPrice: 119.00,
    stock: 32,
    soldCount: 94,
    tags: ['bestseller'],
    description: '360-degree room-filling sound wrapped in woven acoustic fabric. IP67 waterproof with 16 hours of playback and stereo pairing.',
    image: 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Compact Mechanical Keyboard',
    brand: 'Keycraft',
    sku: 'KEY-MK-04',
    category: 'Electronics',
    price: 129.00,
    stock: 4,
    soldCount: 73,
    tags: ['new'],
    description: '75% wireless mechanical keyboard with hot-swappable tactile switches, PBT keycaps, and multi-device Bluetooth connectivity.',
    image: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Tailored Wool Blend Overcoat',
    brand: 'Maison North',
    sku: 'MNO-OC-05',
    category: 'Fashion',
    price: 185.00,
    compareAtPrice: 240.00,
    stock: 11,
    soldCount: 86,
    isFeatured: true,
    tags: ['trending', 'bestseller'],
    description: 'Structured single-breasted silhouette crafted from recycled Italian wool blend with satin lining and horn buttons.',
    image: 'https://images.unsplash.com/photo-1539533018447-63fcce2678e3?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Minimalist Leather Sneaker',
    brand: 'Strata',
    sku: 'STR-SN-06',
    category: 'Fashion',
    price: 118.00,
    compareAtPrice: 145.00,
    stock: 19,
    soldCount: 165,
    tags: ['bestseller', 'trending'],
    description: 'Full-grain calfskin upper, breathable leather lining, and stitched Margom cupsole built for all-day comfort.',
    image: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Classic Aviator Sunglasses',
    brand: 'Solstice',
    sku: 'SOL-SG-07',
    category: 'Fashion',
    price: 74.00,
    stock: 28,
    soldCount: 62,
    tags: ['new'],
    description: 'Polarized UV400 lenses set in ultralight titanium frames with adjustable nose pads and a vegan leather travel case.',
    image: 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Structured Canvas Weekender Bag',
    brand: 'Atelier Roam',
    sku: 'ATR-WB-08',
    category: 'Fashion',
    price: 96.00,
    compareAtPrice: 120.00,
    stock: 9,
    soldCount: 54,
    tags: ['new'],
    description: 'Water-resistant waxed canvas with vegetable-tanned leather straps, padded laptop sleeve, and cabin-approved dimensions.',
    image: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Sculptural Ceramic Table Lamp',
    brand: 'Luma Studio',
    sku: 'LUM-TL-09',
    category: 'Home & Living',
    price: 92.00,
    compareAtPrice: 128.00,
    stock: 14,
    soldCount: 79,
    isFeatured: true,
    tags: ['trending', 'new'],
    description: 'Hand-finished matte stoneware base paired with a warm natural linen drum shade. Includes dimmable warm-white LED bulb.',
    image: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Artisan Pour-Over Coffee Set',
    brand: 'Kanso',
    sku: 'KAN-CO-10',
    category: 'Home & Living',
    price: 68.00,
    stock: 22,
    soldCount: 103,
    tags: ['bestseller'],
    description: 'Borosilicate glass carafe with brushed stainless dripper and matching ceramic mug designed for clean, balanced morning brews.',
    image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Organic Linen Throw Blanket',
    brand: 'Hearth & Loom',
    sku: 'HLO-LB-11',
    category: 'Home & Living',
    price: 78.00,
    compareAtPrice: 98.00,
    stock: 17,
    soldCount: 68,
    tags: ['new'],
    description: 'Stonewashed 100% European flax linen throw that softens with every wash. Generously sized at 50" x 70".',
    image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Botanical Glow Vitamin C Serum',
    brand: 'Verdant Lab',
    sku: 'VER-VC-12',
    category: 'Beauty',
    price: 54.00,
    compareAtPrice: 68.00,
    stock: 36,
    soldCount: 192,
    tags: ['bestseller', 'trending'],
    description: 'Stabilized 15% Vitamin C with hyaluronic acid and sea buckthorn extract to visibly brighten and hydrate all skin types.',
    image: 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Barrier Repair Daily Moisturizer',
    brand: 'Verdant Lab',
    sku: 'VER-BM-13',
    category: 'Beauty',
    price: 42.00,
    stock: 29,
    soldCount: 88,
    tags: ['new'],
    description: 'Lightweight fragrance-free cream powered by ceramides, squalane, and niacinamide for calm, resilient skin.',
    image: 'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Insulated Titanium Water Bottle',
    brand: 'PeakForm',
    sku: 'PKF-WB-14',
    category: 'Sports',
    price: 38.00,
    stock: 42,
    soldCount: 134,
    tags: ['bestseller'],
    description: 'Double-wall vacuum insulated 750ml bottle keeping drinks ice cold for 24 hours or piping hot for 12.',
    image: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Pro Grip Cork Yoga Mat',
    brand: 'PeakForm',
    sku: 'PKF-YM-15',
    category: 'Sports',
    price: 84.00,
    compareAtPrice: 105.00,
    stock: 3,
    soldCount: 57,
    tags: ['trending'],
    description: 'Antimicrobial sustainably harvested cork surface with high-density natural rubber base for unmatched studio traction.',
    image: 'https://images.unsplash.com/photo-1592432678016-e910b452f9a2?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Designing Calm Interfaces',
    brand: 'Monograph Press',
    sku: 'MON-BK-16',
    category: 'Books',
    price: 34.00,
    stock: 25,
    soldCount: 64,
    tags: ['new'],
    description: 'A hardcover visual guide exploring typography, spacing, and humane product design for modern digital creators.',
    image: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&w=900&q=80'
  }
];

async function seed() {
  await connectDB();

  console.log('Clearing existing categories & products...');
  await Category.deleteMany({});
  await Product.deleteMany({});
  await Review.deleteMany({});

  // Create categories
  for (const c of categories) {
    await Category.create({ ...c, slug: slugify(c.name) });
  }
  console.log(`Seeded ${categories.length} categories`);

  // Create demo users (preserve if already exists)
  let admin = await User.findOne({ email: 'admin@shopease.com' });
  if (!admin) {
    admin = await User.create({
      name: 'Alex Morgan',
      email: 'admin@shopease.com',
      password: 'Password123!',
      role: 'admin',
      phone: '+1 (555) 201-4400',
      address: { street: '500 Market Street', city: 'San Francisco', state: 'CA', zip: '94105', country: 'United States' }
    });
  }
  let customer = await User.findOne({ email: 'customer@shopease.com' });
  if (!customer) {
    customer = await User.create({
      name: 'Jordan Lee',
      email: 'customer@shopease.com',
      password: 'Password123!',
      role: 'user',
      phone: '+1 (555) 839-2210',
      address: { street: '742 Evergreen Ave', city: 'Seattle', state: 'WA', zip: '98101', country: 'United States' }
    });
  }

  // Create products
  const createdProducts = await Product.insertMany(products);
  console.log(`Seeded ${createdProducts.length} products`);

  // Seed sample reviews for top products
  const sampleReviews = [
    { idx: 0, rating: 5, title: 'Incredible noise cancellation', comment: 'Blocks out airplane and cafe noise effortlessly. Soundstage is warm, crisp, and balanced.' },
    { idx: 1, rating: 5, title: 'Battery lasts all week', comment: 'Finally a smartwatch I do not have to charge every night. Display is bright even in direct sun.' },
    { idx: 4, rating: 4, title: 'Elevated everyday coat', comment: 'Tailoring feels much more expensive than the price. Warm enough for brisk mornings.' },
    { idx: 5, rating: 5, title: 'My go-to sneakers', comment: 'Zero break-in time and pairs effortlessly with jeans or tailored trousers.' },
    { idx: 8, rating: 5, title: 'Warm cozy ambiance', comment: 'The ceramic texture looks sculptural even when turned off. Gorgeous craftsmanship.' },
    { idx: 11, rating: 5, title: 'Visible brightness in 2 weeks', comment: 'Absorbs cleanly with zero stickiness and layers nicely under sunscreen.' }
  ];

  for (const r of sampleReviews) {
    const prod = createdProducts[r.idx];
    if (!prod) continue;
    await Review.create({
      product: prod._id,
      user: customer._id,
      userName: customer.name,
      rating: r.rating,
      title: r.title,
      comment: r.comment
    });
    prod.avgRating = r.rating;
    prod.reviewCount = 1;
    await prod.save();
  }

  // Seed one sample order if none exist
  const orderCount = await Order.countDocuments();
  if (orderCount === 0) {
    const p0 = createdProducts[0];
    const p1 = createdProducts[9];
    const subtotal = p0.price + p1.price;
    const tax = Number((subtotal * 0.08).toFixed(2));
    await Order.create({
      user: customer._id,
      items: [
        { product: p0._id, name: p0.name, image: p0.image, price: p0.price, qty: 1 },
        { product: p1._id, name: p1.name, image: p1.image, price: p1.price, qty: 1 }
      ],
      subtotal,
      shippingFee: 0,
      discount: 0,
      tax,
      total: Number((subtotal + tax).toFixed(2)),
      status: 'delivered',
      paymentMethod: 'card_test',
      paymentStatus: 'paid',
      transactionId: 'TXN-SEED-10001',
      deliveryMethod: 'standard',
      shippingAddress: {
        fullName: customer.name,
        phone: customer.phone,
        street: customer.address.street,
        city: customer.address.city,
        state: customer.address.state,
        zip: customer.address.zip,
        country: 'United States'
      },
      statusHistory: [
        { status: 'pending', note: 'Order placed' },
        { status: 'processing', note: 'Payment confirmed & packed' },
        { status: 'shipped', note: 'Handed over to courier' },
        { status: 'delivered', note: 'Delivered to front porch' }
      ]
    });
  }

  console.log('\nSeed complete!');
  console.log('Demo Admin:    admin@shopease.com / Password123!');
  console.log('Demo Customer: customer@shopease.com / Password123!');
  await mongoose.disconnect();
}

seed().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
