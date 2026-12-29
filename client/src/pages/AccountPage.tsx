
import { Link } from 'react-router-dom'
import useAuth from '../hooks/useAuth'

function AccountPage() {
    const { user, isLoading, logout, isLoggingOut } = useAuth()

    if (isLoading) {
        return (
            <main className="flex min-h-[50vh] items-center justify-center">
                <p className="text-gray-500">Loading account...</p>
            </main>
        )
    }

    if (!user) {
        return null
    }

    async function handleLogout() {
        try {
            await logout()
        } catch (error) {
            console.error('Logout failed:', error)
        }
    }

    return (
        <main className="mx-auto min-h-[60vh] max-w-4xl px-4 py-12">
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-gray-900">
                    My Account
                </h1>
                <p className="mt-2 text-gray-500">
                    Manage your HomeStore account.
                </p>
            </div>

            <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
                <h2 className="mb-6 text-xl font-semibold text-gray-900">
                    Account Information
                </h2>

                <div className="space-y-5">
                    <div>
                        <p className="text-sm text-gray-500">First Name</p>
                        <p className="mt-1 font-medium text-gray-900">
                            {user.first_name || 'Not provided'}
                        </p>
                    </div>

                    <div>
                        <p className="text-sm text-gray-500">Last Name</p>
                        <p className="mt-1 font-medium text-gray-900">
                            {user.last_name || 'Not provided'}
                        </p>
                    </div>

                    <div>
                        <p className="text-sm text-gray-500">Email</p>
                        <p className="mt-1 font-medium text-gray-900">
                            {user.email || 'Not provided'}
                        </p>
                    </div>

                    <div>
                        <p className="text-sm text-gray-500">Account Role</p>
                        <p className="mt-1 font-medium text-gray-900">
                            Customer
                        </p>
                    </div>
                </div>

                <div className="mt-8 flex flex-wrap gap-3">
                    <Link
                        to="/"
                        className="rounded-lg border border-gray-300 px-5 py-2.5 font-medium text-gray-700 hover:bg-gray-50"
                    >
                        Continue Shopping
                    </Link>

                    <button
                        type="button"
                        onClick={handleLogout}
                        disabled={isLoggingOut}
                        className="rounded-lg bg-gray-900 px-5 py-2.5 font-medium text-white hover:bg-gray-700 disabled:opacity-60"
                    >
                        {isLoggingOut ? 'Signing out...' : 'Logout'}
                    </button>
                </div>
            </section>
        </main>
    )
}

export default AccountPage