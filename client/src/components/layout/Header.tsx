
import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { ShoppingCart, Search, Menu, X } from 'lucide-react'
import useAuth from '../../hooks/useAuth'

function Header() {
  const navigate = useNavigate()

  const { user, isAuthenticated, isLoggingOut, logout } = useAuth()

  const [logoutError, setLogoutError] = useState('')
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? 'font-semibold text-indigo-600'
      : 'text-gray-600 hover:text-indigo-600'

  function closeMenu() {
    setIsMenuOpen(false)
  }

  async function handleLogout() {
    setLogoutError('')
    closeMenu()

    try {
      await logout()
      navigate('/login')
    } catch {
      setLogoutError('Logout failed. Please try again.')
    }
  }

  const roleName =
    user?.role_id === '1' ? 'Admin' :
    user?.role_id === '2' ? 'Customer' :
    user?.role_id === '3' ? 'Staff' :
    user?.role_id === '4' ? 'Supplier' :
    'User'

  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4">

        {/* Logo */}
        <Link
          to="/"
          onClick={closeMenu}
          className="shrink-0 text-2xl font-bold text-gray-900"
        >
          HomeStore
        </Link>

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-6 md:flex">
          <NavLink to="/" className={navLinkClass}>
            Home
          </NavLink>

          <NavLink to="/products" className={navLinkClass}>
            Products
          </NavLink>

          <NavLink to="/cart" className={navLinkClass}>
            Cart
          </NavLink>
        </nav>

        {/* Header actions */}
        <div className="flex items-center gap-3">

          <button
            type="button"
            onClick={() => {
              closeMenu()
              navigate('/products')
            }}
            aria-label="Search products"
            className="text-gray-600 hover:text-indigo-600"
          >
            <Search size={20} />
          </button>

          <Link
            to="/cart"
            onClick={closeMenu}
            aria-label="Shopping cart"
            className="text-gray-600 hover:text-indigo-600"
          >
            <ShoppingCart size={21} />
          </Link>

          {isAuthenticated ? (
            <div className="flex items-center gap-3">

              {user?.role_id === '2' && (
                <Link
                  to="/account"
                  onClick={closeMenu}
                  className="hidden text-sm font-medium text-gray-700 hover:text-indigo-600 sm:inline"
                >
                  My Account
                </Link>
              )}

              <div className="hidden text-right sm:block">
                <p className="text-sm font-medium text-gray-900">
                  {user?.first_name || user?.email}
                </p>

                <p className="text-xs text-gray-500">
                  {roleName}
                </p>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLoggingOut ? 'Signing out...' : 'Logout'}
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              onClick={closeMenu}
              className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
            >
              Login
            </Link>
          )}

          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setIsMenuOpen((open) => !open)}
            aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-navigation"
            className="rounded-lg p-2 text-gray-700 hover:bg-gray-100 hover:text-indigo-600 md:hidden"
          >
            {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* Mobile navigation */}
      {isMenuOpen && (
        <nav
          id="mobile-navigation"
          className="border-t border-gray-200 bg-white px-4 py-4 md:hidden"
        >
          <div className="flex flex-col gap-4">

            <NavLink
              to="/"
              onClick={closeMenu}
              className={navLinkClass}
            >
              Home
            </NavLink>

            <NavLink
              to="/products"
              onClick={closeMenu}
              className={navLinkClass}
            >
              Products
            </NavLink>

            <NavLink
              to="/cart"
              onClick={closeMenu}
              className={navLinkClass}
            >
              Cart
            </NavLink>

            {isAuthenticated && user?.role_id === '2' && (
              <NavLink
                to="/account"
                onClick={closeMenu}
                className={navLinkClass}
              >
                My Account
              </NavLink>
            )}

          </div>
        </nav>
      )}

      {logoutError && (
        <p className="mx-auto max-w-7xl px-4 pb-3 text-sm text-red-600">
          {logoutError}
        </p>
      )}
    </header>
  )
}

export default Header
