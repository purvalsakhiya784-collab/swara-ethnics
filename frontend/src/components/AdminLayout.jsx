import { NavLink, Link } from 'react-router-dom';
import { LayoutDashboard, Shirt, ClipboardList, ArrowLeft, Home } from 'lucide-react';

export default function AdminLayout({ title, subtitle, children }) {
  const linkClass = ({ isActive }) =>
    `inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-[#8B1E3F] text-white shadow-sm'
        : 'bg-white text-stone-700 border border-stone-200 hover:border-[#8B1E3F] hover:text-[#8B1E3F]'
    }`;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 border-b border-amber-200/80 no-print">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B1E3F] hover:underline mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Storefront
          </Link>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900">
            {title}
          </h1>
          {subtitle && <p className="text-sm text-stone-600 mt-0.5">{subtitle}</p>}
        </div>

        <nav className="flex flex-wrap gap-2">
          <NavLink to="/admin" end className={linkClass}>
            <LayoutDashboard className="w-4 h-4" />
            Dashboard
          </NavLink>
          <NavLink to="/admin/products" className={linkClass}>
            <Shirt className="w-4 h-4" />
            Products
          </NavLink>
          <NavLink to="/admin/homepage-products" className={linkClass}>
            <Home className="w-4 h-4" />
            Homepage Products
          </NavLink>
          <NavLink to="/admin/orders" className={linkClass}>
            <ClipboardList className="w-4 h-4" />
            Orders
          </NavLink>
        </nav>
      </div>

      <div className="mt-6">{children}</div>
    </div>
  );
}
