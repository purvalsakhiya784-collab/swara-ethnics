require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');

const samplesDir = path.join(__dirname, '..', 'uploads', 'samples');

const createSvgArtwork = ({
  filename,
  title,
  subtitle,
  primary,
  secondary,
  accent,
  patternType = 'mirror',
}) => {
  if (!fs.existsSync(samplesDir)) {
    fs.mkdirSync(samplesDir, { recursive: true });
  }

  const mirrorDots =
    patternType === 'mirror'
      ? `<g fill="#FDE68A" stroke="#FFFBEB" stroke-width="1.5">
           <circle cx="170" cy="250" r="6"/><circle cx="200" cy="242" r="7"/><circle cx="230" cy="250" r="6"/>
           <circle cx="155" cy="295" r="5"/><circle cx="185" cy="290" r="6"/><circle cx="215" cy="290" r="6"/><circle cx="245" cy="295" r="5"/>
           <circle cx="140" cy="340" r="7"/><circle cx="175" cy="344" r="6"/><circle cx="200" cy="336" r="8"/><circle cx="225" cy="344" r="6"/><circle cx="260" cy="340" r="7"/>
         </g>`
      : patternType === 'gamthi'
      ? `<g fill="none" stroke="${accent}" stroke-width="2.5">
           <path d="M135 280 Q150 265 165 280 T195 280 T225 280 T265 280"/>
           <path d="M120 330 Q145 312 170 330 T220 330 T280 330"/>
           <polygon points="200,228 208,240 200,252 192,240" fill="#FEF3C7"/>
           <polygon points="165,305 173,315 165,325 157,315" fill="#FEF3C7"/>
           <polygon points="235,305 243,315 235,325 227,315" fill="#FEF3C7"/>
         </g>`
      : `<g fill="none" stroke="${accent}" stroke-width="2">
           <path d="M130 270 L270 270" stroke-dasharray="6 4"/>
           <path d="M115 320 L285 320" stroke-dasharray="8 4"/>
           <circle cx="200" cy="295" r="14" stroke="#FDE68A"/>
           <circle cx="160" cy="295" r="10" stroke="#FDE68A"/>
           <circle cx="240" cy="295" r="10" stroke="#FDE68A"/>
         </g>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" width="400" height="500">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FAF8F5"/>
      <stop offset="100%" stop-color="#F3ECE1"/>
    </linearGradient>
    <linearGradient id="skirt" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${primary}"/>
      <stop offset="100%" stop-color="${secondary}"/>
    </linearGradient>
    <linearGradient id="choli" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${secondary}"/>
      <stop offset="100%" stop-color="${primary}"/>
    </linearGradient>
  </defs>
  <rect width="400" height="500" fill="url(#bg)"/>
  <rect x="16" y="16" width="368" height="468" rx="18" fill="none" stroke="${accent}" stroke-width="1.5" stroke-opacity="0.45"/>
  <path d="M150 95 L175 82 L200 94 L225 82 L250 95 L268 135 L245 145 L240 120 L236 168 L164 168 L160 120 L155 145 L132 135 Z" fill="url(#choli)" stroke="${accent}" stroke-width="2.5"/>
  <path d="M180 94 Q200 118 220 94" fill="none" stroke="#FDE68A" stroke-width="2.5"/>
  <path d="M162 178 L238 178 L310 385 Q200 410 90 385 Z" fill="url(#skirt)" stroke="${accent}" stroke-width="2.5"/>
  <path d="M162 178 L238 178 L242 195 L158 195 Z" fill="${accent}"/>
  <path d="M98 362 Q200 384 302 362 L310 385 Q200 410 90 385 Z" fill="${accent}" fill-opacity="0.9"/>
  <path d="M162 195 L135 372 M185 195 L170 380 M215 195 L230 380 M238 195 L265 372" stroke="#FFFBEB" stroke-opacity="0.22" stroke-width="1.5"/>
  <path d="M148 96 Q115 180 112 290 Q125 300 138 282 Q138 190 165 110 Z" fill="${accent}" fill-opacity="0.72" stroke="#FDE68A" stroke-width="1.5"/>
  ${mirrorDots}
  <text x="200" y="436" text-anchor="middle" font-family="Georgia, serif" font-size="16" font-weight="bold" fill="#4A1525">${title}</text>
  <text x="200" y="458" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#785A40">${subtitle}</text>
</svg>`;

  fs.writeFileSync(path.join(samplesDir, filename), svg, 'utf8');
  return `/uploads/samples/${filename}`;
};

const buildDetailSvg = ({ filename, title, badge, primary, accent }) => {
  if (!fs.existsSync(samplesDir)) {
    fs.mkdirSync(samplesDir, { recursive: true });
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" width="400" height="500">
  <rect width="400" height="500" fill="#FAF8F5"/>
  <rect x="24" y="24" width="352" height="452" rx="16" fill="${primary}" stroke="${accent}" stroke-width="3"/>
  <circle cx="200" cy="215" r="108" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="10 6"/>
  <circle cx="200" cy="215" r="78" fill="none" stroke="#FEF3C7" stroke-width="2"/>
  <circle cx="200" cy="215" r="46" fill="${accent}" fill-opacity="0.28" stroke="#FFFBEB" stroke-width="2.5"/>
  <polygon points="200,152 214,196 260,196 222,222 236,266 200,240 164,266 178,222 140,196 186,196" fill="#FDE68A" stroke="#FFFBEB" stroke-width="1.5"/>
  <rect x="75" y="365" width="250" height="62" rx="10" fill="#FAF8F5" fill-opacity="0.95"/>
  <text x="200" y="392" text-anchor="middle" font-family="Georgia, serif" font-size="15" font-weight="bold" fill="#4A1525">${title}</text>
  <text x="200" y="413" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#8B1E3F">${badge}</text>
</svg>`;
  fs.writeFileSync(path.join(samplesDir, filename), svg, 'utf8');
  return `/uploads/samples/${filename}`;
};

const seedDatabase = async ({ silent = false } = {}) => {
  await User.deleteMany({});
  await Product.deleteMany({});
  await Order.deleteMany({});

  const admin = await User.create({
    _id: '660000000000000000000001',
    name: 'Viral Savaliya',
    email: 'admin@rangolikids.in',
    phone: '9876543210',
    password: 'admin123',
    role: 'admin',
    addresses: [
      {
        fullName: 'Viral Savaliya',
        phone: '9876543210',
        street: '14 Heritage Cloth Market, CG Road',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pincode: '380009',
        isDefault: true,
      },
    ],
  });

  const customer = await User.create({
    _id: '660000000000000000000002',
    name: 'Priya Sharma',
    email: 'priya@example.com',
    phone: '9825012345',
    password: 'customer123',
    role: 'customer',
    addresses: [
      {
        fullName: 'Priya Sharma',
        phone: '9825012345',
        street: 'B-402 Lotus Residency, Satellite',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pincode: '380015',
        isDefault: true,
      },
    ],
  });

  const createdProducts = [];

  const uploadedPhotoProducts = [
    {
      name: 'Magenta Collared Girls Co-ord Set',
      title: 'SwaraEthnics Magenta Collared Two-Piece Girls Co-ord Set',
      slug: 'magenta-collared-girls-coord-set',
      description:
        'Vibrant magenta-pink two-piece co-ord set featuring a classic collared half-sleeve top paired with relaxed straight-fit trousers for effortless everyday and party styling.',
      category: 'Co-ord Set',
      subcategory: 'Girls Two-Piece Co-ord Set',
      productType: 'Two-Piece Co-ord Set',
      fabric: 'Cotton Blend',
      color: 'Pink',
      pattern: 'Solid',
      workType: 'Classic Shirt Collar',
      occasion: 'Casual, Party Wear',
      style: 'Contemporary Casual',
      washCare: 'Gentle Machine Wash',
      sku: 'SW-COO-MAG-101',
      isFeatured: true,
      isNewArrival: true,
      isActive: true,
      status: 'Active',
      tags: ['girls coord set', 'magenta', 'collared top', 'two piece'],
      searchKeywords: ['magenta girls coord set', 'pink kids pant set', 'girls casual outfit'],
      images: [
        { url: '/uploads/samples/coord-magenta-1.jpg', public_id: '' },
        { url: '/uploads/samples/coord-magenta-2.jpg', public_id: '' },
        { url: '/uploads/samples/coord-magenta-3.jpg', public_id: '' },
        { url: '/uploads/samples/coord-magenta-4.jpg', public_id: '' },
        { url: '/uploads/samples/coord-magenta-5.jpg', public_id: '' },
      ],
      variants: [
        { ageGroup: '8–12 Years', lengthInches: 24, waistInches: 21, price: 1199, mrp: 1599, stock: 8 },
        { ageGroup: '8–12 Years', lengthInches: 26, waistInches: 22, price: 1299, mrp: 1699, stock: 10 },
        { ageGroup: '8–12 Years', lengthInches: 29, waistInches: 24, price: 1399, mrp: 1799, stock: 7 },
      ],
    },
    {
      name: 'Wine Maroon Collared Girls Co-ord Set',
      title: 'SwaraEthnics Wine Maroon Collared Two-Piece Girls Co-ord Set',
      slug: 'wine-maroon-collared-girls-coord-set',
      description:
        'Rich wine-maroon collared half-sleeve top and matching elasticated-waist straight trousers crafted for comfortable all-day wear and family outings.',
      category: 'Co-ord Set',
      subcategory: 'Girls Two-Piece Co-ord Set',
      productType: 'Two-Piece Co-ord Set',
      fabric: 'Cotton Blend',
      color: 'Maroon',
      pattern: 'Solid',
      workType: 'Classic Shirt Collar',
      occasion: 'Casual, Party Wear',
      style: 'Contemporary Casual',
      washCare: 'Gentle Machine Wash',
      sku: 'SW-COO-WIN-102',
      isFeatured: true,
      isNewArrival: true,
      isActive: true,
      status: 'Active',
      tags: ['girls coord set', 'wine maroon', 'collared top', 'two piece'],
      searchKeywords: ['maroon girls coord set', 'wine kids pant set', 'girls casual outfit'],
      images: [
        { url: '/uploads/samples/coord-wine-1.jpg', public_id: '' },
        { url: '/uploads/samples/coord-wine-2.jpg', public_id: '' },
      ],
      variants: [
        { ageGroup: '8–12 Years', lengthInches: 24, waistInches: 21, price: 1199, mrp: 1599, stock: 6 },
        { ageGroup: '8–12 Years', lengthInches: 26, waistInches: 22, price: 1299, mrp: 1699, stock: 9 },
        { ageGroup: '8–12 Years', lengthInches: 29, waistInches: 24, price: 1399, mrp: 1799, stock: 5 },
      ],
    },
    {
      name: 'Ivory & Pink Floral Sleeveless Co-ord Set',
      title: 'SwaraEthnics Ivory & Pink Floral Sleeveless Girls Co-ord Set',
      slug: 'ivory-pink-floral-sleeveless-coord-set',
      description:
        'Breezy ivory co-ord set adorned with vibrant pink and olive-green botanical floral prints, featuring a sleeveless collared button-down top and wide-leg palazzo trousers.',
      category: 'Cotton Daily',
      subcategory: 'Girls Floral Palazzo Co-ord Set',
      productType: 'Two-Piece Co-ord Set',
      fabric: 'Pure Cotton',
      color: 'Pink',
      pattern: 'Floral Print',
      workType: 'Button Placket & Collar',
      occasion: 'Casual, Summer Outing, Party Wear',
      style: 'Contemporary Floral',
      washCare: 'Gentle Hand Wash',
      sku: 'SW-FLR-PNK-103',
      isFeatured: true,
      isNewArrival: true,
      isActive: true,
      status: 'Active',
      tags: ['floral coord set', 'girls palazzo set', 'sleeveless', 'summer wear'],
      searchKeywords: ['floral girls coord set', 'pink floral palazzo set', 'kids summer outfit'],
      images: [
        { url: '/uploads/samples/coord-floral-pink-1.jpg', public_id: '' },
        { url: '/uploads/samples/coord-floral-pink-2.jpg', public_id: '' },
        { url: '/uploads/samples/coord-floral-pink-3.jpg', public_id: '' },
        { url: '/uploads/samples/coord-floral-pink-4.jpg', public_id: '' },
      ],
      variants: [
        { ageGroup: '8–12 Years', lengthInches: 25, waistInches: 21, price: 1349, mrp: 1799, stock: 7 },
        { ageGroup: '8–12 Years', lengthInches: 27, waistInches: 22, price: 1449, mrp: 1899, stock: 8 },
        { ageGroup: '8–12 Years', lengthInches: 30, waistInches: 24, price: 1549, mrp: 1999, stock: 6 },
      ],
    },
    {
      name: 'Monochrome Hibiscus Floral Co-ord Set',
      title: 'SwaraEthnics Monochrome Hibiscus Floral Sleeveless Co-ord Set',
      slug: 'monochrome-hibiscus-floral-coord-set',
      description:
        'Chic ivory and deep wine-black hibiscus floral printed sleeveless collared top paired with matching wide-leg palazzo pants for a standout modern look.',
      category: 'Cotton Daily',
      subcategory: 'Girls Floral Palazzo Co-ord Set',
      productType: 'Two-Piece Co-ord Set',
      fabric: 'Pure Cotton',
      color: 'Maroon',
      pattern: 'Floral Print',
      workType: 'Button Placket & Collar',
      occasion: 'Casual, Party Wear',
      style: 'Contemporary Floral',
      washCare: 'Gentle Hand Wash',
      sku: 'SW-FLR-MNO-104',
      isFeatured: true,
      isNewArrival: true,
      isActive: true,
      status: 'Active',
      tags: ['hibiscus print', 'floral coord set', 'girls palazzo', 'sleeveless'],
      searchKeywords: ['monochrome floral girls set', 'hibiscus coord set', 'girls palazzo'],
      images: [{ url: '/uploads/samples/coord-floral-mono-1.jpg', public_id: '' }],
      variants: [
        { ageGroup: '8–12 Years', lengthInches: 25, waistInches: 21, price: 1349, mrp: 1799, stock: 5 },
        { ageGroup: '8–12 Years', lengthInches: 27, waistInches: 22, price: 1449, mrp: 1899, stock: 7 },
        { ageGroup: '8–12 Years', lengthInches: 30, waistInches: 24, price: 1549, mrp: 1999, stock: 4 },
      ],
    },
  ];

  for (const item of uploadedPhotoProducts) {
    const product = await Product.create(item);
    createdProducts.push(product);
  }

  await Order.create([
    {
      orderId: 'ORD-2026-1001',
      user: customer._id,
      shippingAddress: {
        fullName: 'Priya Sharma',
        phone: '9825012345',
        street: 'B-402 Lotus Residency, Satellite',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pincode: '380015',
      },
      items: [
        {
          product: createdProducts[0]._id,
          name: createdProducts[0].name,
          image: createdProducts[0].images[0].url,
          ageGroup: '8–12 Years',
          price: 1699,
          quantity: 1,
        },
      ],
      totalAmount: 1699,
      paymentMethod: 'COD',
      paymentStatus: 'Pending',
      orderStatus: 'Shipped',
    },
    {
      orderId: 'ORD-2026-1002',
      user: customer._id,
      shippingAddress: {
        fullName: 'Priya Sharma',
        phone: '9825012345',
        street: 'B-402 Lotus Residency, Satellite',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pincode: '380015',
      },
      items: [
        {
          product: createdProducts[2]._id,
          name: createdProducts[2].name,
          image: createdProducts[2].images[0].url,
          ageGroup: '8–12 Years',
          price: 2499,
          quantity: 1,
        },
      ],
      totalAmount: 2499,
      paymentMethod: 'COD',
      paymentStatus: 'Paid',
      orderStatus: 'Delivered',
    },
    {
      orderId: 'ORD-2026-1003',
      user: null,
      shippingAddress: {
        fullName: 'Kavita Desai',
        phone: '9898112233',
        street: '22 Alkapuri Society',
        city: 'Vadodara',
        state: 'Gujarat',
        pincode: '390007',
      },
      items: [
        {
          product: createdProducts[1]._id,
          name: createdProducts[1].name,
          image: createdProducts[1].images[0].url,
          ageGroup: '8–12 Years',
          price: 1349,
          quantity: 2,
        },
      ],
      totalAmount: 2698,
      paymentMethod: 'WhatsApp',
      paymentStatus: 'Pending',
      orderStatus: 'Placed',
    },
  ]);

  if (!silent) {
    console.log('Seeded users, 8 kids chaniya choli products, and 3 sample orders.');
    console.log('Admin login: admin@rangolikids.in / admin123');
    console.log('Customer login: priya@example.com / customer123');
  }

  return { admin, customer, productsCount: createdProducts.length };
};

if (require.main === module) {
  connectDB()
    .then(() => seedDatabase())
    .then(() => disconnectDB())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
