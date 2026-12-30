import { Link } from 'react-router-dom';
import { Phone, MapPin, Heart, MessageCircle } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-[#3B0D1C] text-amber-50/90 mt-16 border-t-4 border-[#D97706] no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="md:col-span-2">
          <h3 className="font-display text-2xl font-bold text-amber-300">
            SwaraEthnics
          </h3>
          <p className="mt-3 text-sm text-amber-100/80 max-w-md leading-relaxed">
            A family-owned studio from Gujarat crafting joyful, breathable, and authentic
            girls Chaniya Cholis and ethnic wear for ages 8–12 years — perfect for Navratri,
            family weddings, and festive milestones.
          </p>
          <div className="mt-4 flex flex-wrap gap-3 text-xs">
            <span className="px-3 py-1 rounded-full bg-white/10 border border-amber-300/20">
              100% Cotton Lining
            </span>
            <span className="px-3 py-1 rounded-full bg-white/10 border border-amber-300/20">
              8–12 Years
            </span>
            <span className="px-3 py-1 rounded-full bg-white/10 border border-amber-300/20">
              Pan-India COD
            </span>
          </div>
        </div>

        <div>
          <h4 className="font-semibold text-amber-300 text-sm uppercase tracking-wider mb-3">
            Collections
          </h4>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/shop?category=Navratri+Special" className="hover:text-amber-300">
                Navratri Special
              </Link>
            </li>
            <li>
              <Link to="/shop?category=Wedding+%26+Festive" className="hover:text-amber-300">
                Wedding & Festive
              </Link>
            </li>
            <li>
              <Link to="/shop?category=Mirror+Work" className="hover:text-amber-300">
                Mirror Work
              </Link>
            </li>
            <li>
              <Link to="/shop?category=Cotton+Daily" className="hover:text-amber-300">
                Cotton Daily
              </Link>
            </li>
            <li>
              <Link to="/shop?category=Designer+Silk" className="hover:text-amber-300">
                Designer Silk
              </Link>
            </li>
            <li>
              <Link to="/terms-and-conditions" className="hover:text-amber-300">
                Terms &amp; Conditions
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-semibold text-amber-300 text-sm uppercase tracking-wider mb-3">
            Family Store Desk
          </h4>
          <ul className="space-y-2.5 text-sm text-amber-100/80">
            <li className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>CG Road, Ahmedabad, Gujarat 380009</span>
            </li>
            <li className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-amber-400 shrink-0" />
              <span>+91 99259 17011</span>
            </li>
            <li>
              <a
                href="https://wa.me/919925917011?text=Namaste!%20I%20have%20a%20question%20about%20Kids%20Chaniya%20Choli%20sizing."
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 mt-1 px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Chat on WhatsApp
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10 py-4 px-4 text-center text-xs text-amber-100/60 flex flex-wrap items-center justify-center gap-2">
        <span className="inline-flex items-center gap-1">
          Made with <Heart className="w-3.5 h-3.5 text-amber-400 fill-amber-400" /> for festive
          childhood memories • SwaraEthnics © 2026
        </span>
        <span>•</span>
        <Link to="/terms-and-conditions" className="underline hover:text-amber-300">
          Terms &amp; Conditions
        </Link>
      </div>
    </footer>
  );
}
