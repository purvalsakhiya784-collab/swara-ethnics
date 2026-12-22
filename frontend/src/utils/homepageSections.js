export const DEFAULT_HOMEPAGE_SECTIONS = {
  trendingLooks: {
    enabled: true,
    sortOrder: 1,
    title: 'Trending Festive Looks',
    subtitle: 'Discover beautiful outfits for every little celebration.',
    cards: [
      {
        id: 'navratri',
        title: 'Navratri Twirl Looks',
        description: 'Spin in Tradition.',
        buttonText: 'Shop Now',
        link: '/shop?category=Navratri+Special',
        image: '/uploads/samples/coord-magenta-1.jpg',
        matchKeyword: 'navratri',
      },
      {
        id: 'wedding',
        title: 'Wedding Ready Styles',
        description: 'Little Princess Vibes.',
        buttonText: 'Explore Styles',
        link: '/shop?category=Wedding+%26+Festive',
        image: '/uploads/samples/coord-wine-1.jpg',
        matchKeyword: 'wedding',
      },
      {
        id: 'birthday',
        title: 'Birthday Party Looks',
        description: 'Celebrate in Style.',
        buttonText: 'Shop Now',
        link: '/shop?occasion=Birthday+Party',
        image: '/uploads/samples/coord-floral-pink-1.jpg',
        matchKeyword: 'floral',
      },
    ],
  },
  littleLooks: {
    enabled: true,
    sortOrder: 2,
    title: 'Little Looks, Big Happiness',
    subtitle: 'A little guidance to make every outfit special.',
    cards: [
      {
        id: 'size-guide',
        title: 'Find Her Perfect Size',
        description:
          'Find the perfect fit with our age-wise size guide for girls aged 1–12 years.',
        buttonText: 'Size Guide',
        action: 'size-guide',
        link: '/shop',
        image: '/uploads/samples/coord-floral-mono-1.jpg',
      },
      {
        id: 'fabric-care',
        title: 'Fabric & Care Guide',
        description:
          "Keep your little one's outfits beautiful with simple fabric care tips.",
        buttonText: 'Read More',
        action: 'fabric-care',
        link: '/shop',
        image: '/uploads/samples/coord-magenta-2.jpg',
      },
      {
        id: 'styling-tips',
        title: 'Occasion Styling Tips',
        description:
          'Discover outfit ideas for Navratri, weddings, birthdays and special occasions.',
        buttonText: 'Explore Styles',
        action: 'link',
        link: '/shop?category=Wedding+%26+Festive',
        image: '/uploads/samples/coord-wine-1.jpg',
      },
    ],
  },
};
