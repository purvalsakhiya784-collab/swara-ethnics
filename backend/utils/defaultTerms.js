const DEFAULT_TERMS_SECTIONS = [
  {
    sectionNumber: 1,
    slug: 'introduction-and-acceptance',
    title: 'Introduction & Acceptance of Terms',
    content:
      'Welcome to Swara Ethnics ("we", "our", "us"). These Terms & Conditions govern your access to and use of our website, products, and services. By browsing our store, creating an account, or placing an order, you agree to be bound by these Terms & Conditions and our Privacy practices in compliance with the Information Technology Act, 2000 and the Consumer Protection Act, 2019 of India.',
  },
  {
    sectionNumber: 2,
    slug: 'eligibility-to-use',
    title: 'Eligibility to Use Website',
    content:
      'Purchases on Swara Ethnics may only be made by individuals who are 18 years of age or older and legally competent to enter into a binding contract under the Indian Contract Act, 1872. Since our collections are designed for girls aged 1 to 12 years, all orders must be placed and supervised by a parent or legal guardian.',
  },
  {
    sectionNumber: 3,
    slug: 'about-swara-ethnics-and-products',
    title: 'About Swara Ethnics & Product Nature',
    content:
      'Swara Ethnics is a girls-only kids ethnic wear studio based in Ahmedabad, Gujarat, specializing in handcrafted Chaniya Cholis, Lehenga Cholis, festive co-ord sets, and traditional occasion wear for ages 1–12 years. Minor artisanal variations in hand embroidery, mirror placement, or threadwork are inherent to authentic craftsmanship and do not constitute defects.',
  },
  {
    sectionNumber: 4,
    slug: 'account-registration-and-security',
    title: 'Account Registration & Security',
    content:
      'You are responsible for maintaining the confidentiality of your account credentials, Google Sign-In access, and password. You agree to provide accurate, current, and complete contact and delivery details. Swara Ethnics reserves the right to suspend or terminate accounts engaged in fraudulent, abusive, or unauthorized activity.',
  },
  {
    sectionNumber: 5,
    slug: 'product-information-sizing-color',
    title: 'Product Information, Sizing & Color Disclaimer',
    content:
      'We make every effort to display product colors, embroidery details, and age-wise measurements accurately. However, actual colors may vary slightly due to device screen calibration and photography lighting. Customers are advised to consult our Age & Inch Size Guide before ordering.',
  },
  {
    sectionNumber: 6,
    slug: 'pricing-taxes-and-currency',
    title: 'Pricing, Taxes (GST) & Currency',
    content:
      'All prices listed on Swara Ethnics are in Indian Rupees (INR / ₹) and are inclusive of applicable Goods and Services Tax (GST) unless explicitly stated otherwise. Prices and promotional offers are subject to change without prior notice prior to order confirmation.',
  },
  {
    sectionNumber: 7,
    slug: 'order-placement-and-confirmation',
    title: 'Order Placement, Confirmation & Acceptance',
    content:
      'Placing an item in your cart does not reserve inventory. An order is deemed accepted only after successful verification of stock availability, payment authorization (or COD confirmation), and issuance of an Order ID. We reserve the right to cancel or limit quantities in case of stock unavailability or pricing errors.',
  },
  {
    sectionNumber: 8,
    slug: 'payment-terms-and-methods',
    title: 'Payment Terms & Methods',
    content:
      'Swara Ethnics supports Cash on Delivery (COD), WhatsApp-assisted UPI/GPay confirmation, and online payments via Razorpay (UPI, Debit/Credit Cards, Netbanking) when enabled. All online transactions are processed through PCI-DSS compliant payment gateways; Swara Ethnics never stores your card numbers or UPI PINs.',
  },
  {
    sectionNumber: 9,
    slug: 'cash-on-delivery-terms',
    title: 'Cash on Delivery (COD) Terms & Verification',
    content:
      'COD is available across serviceable Indian pin codes. We may verify COD orders via phone or WhatsApp before dispatch. Repeated refusal of COD deliveries without valid cause may result in disabling COD eligibility for future orders on that account or address.',
  },
  {
    sectionNumber: 10,
    slug: 'shipping-and-delivery',
    title: 'Shipping, Dispatch & Pan-India Delivery',
    content:
      'Orders are typically dispatched within 2–4 business days from our Ahmedabad studio, with estimated delivery within 4–8 business days across India depending on your pin code. Festive peak seasons (such as Navratri) may require additional transit time. Tracking details are shared via your My Orders dashboard once shipped.',
  },
  {
    sectionNumber: 11,
    slug: 'order-cancellation-policy',
    title: 'Order Cancellation Policy',
    content:
      'Customers may request order cancellation prior to dispatch by contacting our Store Desk on WhatsApp (+91 99259 17011) with their Order ID. Once an order has been packed or handed over to our courier partner, it cannot be cancelled.',
  },
  {
    sectionNumber: 12,
    slug: 'no-return-no-exchange-policy',
    title: 'No Return & No Exchange Policy (With Legal Exceptions)',
    content:
      'Due to the delicate handcrafted nature of kids festive ethnic wear and strict hygiene standards, Swara Ethnics follows a No Return & No Exchange policy for size preference, change of mind, or minor shade variations. However, in full compliance with the Consumer Protection Act, 2019 and E-Commerce Rules, 2020, this restriction does NOT apply if the product delivered is defective, physically damaged in transit, incorrect (wrong item/size sent), or materially misrepresented compared to the product listing.',
  },
  {
    sectionNumber: 13,
    slug: 'defective-or-incorrect-claims',
    title: 'Defective, Damaged or Incorrect Product Claims',
    content:
      'If you receive a defective, damaged, or wrong product, please notify us within 48 hours of delivery via WhatsApp (+91 99259 17011) along with your Order ID, clear photographs, and a continuous unboxing video showing the sealed parcel label. Upon verification, we will arrange a free replacement or full refund at no additional cost to you.',
  },
  {
    sectionNumber: 14,
    slug: 'refund-processing-and-timelines',
    title: 'Refund Processing & Timelines',
    content:
      'Approved refunds for cancelled prepaid orders or verified defective/incorrect product claims are processed within 5–7 business days back to the original payment method (Razorpay/UPI/bank account). For COD orders eligible for a refund, the amount will be transferred via UPI or NEFT to the customer’s verified bank details.',
  },
  {
    sectionNumber: 15,
    slug: 'coupons-and-promotional-offers',
    title: 'Coupons, Discounts & Promotional Offers',
    content:
      'Promotional coupon codes are subject to minimum order values, validity dates, and single/per-customer usage limits. Coupons cannot be combined unless explicitly stated, cannot be redeemed for cash, and will be proportionally adjusted in case of partial or full cancellations.',
  },
  {
    sectionNumber: 16,
    slug: 'intellectual-property-rights',
    title: 'Intellectual Property Rights',
    content:
      'All website content—including the Swara Ethnics brand name, logos, product photography, reels, designs, text, and graphics—is the exclusive intellectual property of Swara Ethnics. Unauthorized reproduction, scraping, or commercial use is strictly prohibited.',
  },
  {
    sectionNumber: 17,
    slug: 'prohibited-activities',
    title: 'Prohibited Activities & User Conduct',
    content:
      'Users shall not attempt unauthorized access to admin endpoints, submit fake reviews, manipulate pricing or coupons, upload malicious files, or disrupt website operations. Violations may result in account suspension and legal action under applicable Indian law.',
  },
  {
    sectionNumber: 18,
    slug: 'privacy-and-data-protection',
    title: 'Privacy & Data Protection',
    content:
      'We collect only the personal information necessary to process orders, provide delivery updates, and improve your shopping experience (such as name, email, mobile number, and shipping address). We never sell or rent customer data to third parties and handle personal data in accordance with applicable Indian data protection standards.',
  },
  {
    sectionNumber: 19,
    slug: 'limitation-of-liability',
    title: 'Limitation of Liability & Force Majeure',
    content:
      'To the maximum extent permitted by Indian law, Swara Ethnics’ total liability for any claim arising out of an order shall not exceed the actual amount paid by you for that order. We are not liable for delays caused by events beyond our reasonable control, including natural calamities, courier strikes, or government restrictions.',
  },
  {
    sectionNumber: 20,
    slug: 'governing-law-and-grievance',
    title: 'Governing Law, Jurisdiction & Grievance Officer',
    content:
      'These Terms & Conditions are governed by the laws of India, and any disputes shall be subject to the exclusive jurisdiction of the competent courts in Ahmedabad, Gujarat. For grievances or consumer support under the Consumer Protection (E-Commerce) Rules, 2020, contact our Grievance Desk at CG Road, Ahmedabad, Gujarat 380009 or WhatsApp/Phone: +91 99259 17011.',
  },
];

module.exports = { DEFAULT_TERMS_SECTIONS };
