
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import useAuth from '../hooks/useAuth'
import { getAdminProducts, activateProduct, deactivateProduct } from '../services/productService'
import AdminShipmentReceipts from '../components/admin/AdminShipmentReceipts'

import {
    getInventory, createInitialInventory, restockInventory, recordInventoryDamage, recordInventoryLoss, adjustInventory,
    getInventoryMovements,
} from '../services/inventoryService'

import type {
    InventoryItem,
    InventoryMovement,
} from '../services/inventoryService'

type AdminTab = 'products' | 'inventory' | 'receipts'

type InventoryAction = 'initial' | 'restock' | 'damage' | 'loss' | 'adjustment'

function AdminDashboardPage() {
    const queryClient = useQueryClient()
    const navigate = useNavigate()

    const { isLoggingOut, logout } = useAuth()

    const inventoryFormRef = useRef<HTMLDivElement>(null)

    const [logoutError, setLogoutError] = useState('')

    const [activeTab, setActiveTab] =
        useState<AdminTab>('products')

    const [selectedProduct, setSelectedProduct] =
        useState<InventoryItem | null>(null)

    const [action, setAction] =
        useState<InventoryAction>('initial')

    const [quantity, setQuantity] = useState('')
    const [note, setNote] = useState('')
    const [formError, setFormError] = useState('')
    const [formSuccess, setFormSuccess] = useState('')

    const [historyProduct, setHistoryProduct] =
        useState<InventoryItem | null>(null)

    const [historyPage, setHistoryPage] = useState(1)

    // Logout
    async function handleLogout() {
        setLogoutError('')

        try {
            await logout()
            navigate('/login')
        } catch {
            setLogoutError('Logout failed. Please try again.')
        }
    }

    // Scroll to inventory form when an operation is selected
    useEffect(() => {
        if (selectedProduct) {
            inventoryFormRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
            })
        }
    }, [selectedProduct, action])

    // Products query
    const {
        data: productsData,
        isLoading: productsLoading,
        isError: productsError,
        error: productsErrorMessage,
    } = useQuery({
        queryKey: ['admin', 'products'],
        queryFn: getAdminProducts,
        enabled: activeTab === 'products',
    })

    // Inventory query
    const {
        data: inventoryData,
        isLoading: inventoryLoading,
        isError: inventoryError,
        error: inventoryErrorMessage,
    } = useQuery({
        queryKey: ['admin', 'inventory'],
        queryFn: getInventory,
        enabled: activeTab === 'inventory',
    })

    // Inventory movement history
    const {
        data: historyData,
        isLoading: historyLoading,
        isError: historyError,
        error: historyErrorMessage,
    } = useQuery({
        queryKey: [
            'admin',
            'inventory',
            'movements',
            historyProduct?.product_id,
            historyPage,
        ],
        queryFn: () =>
            getInventoryMovements(
                historyProduct!.product_id,
                {
                    page: historyPage,
                    limit: 10,
                },
            ),
        enabled: historyProduct !== null,
    })

    const refreshProducts = () =>
        queryClient.invalidateQueries({
            queryKey: ['admin', 'products'],
        })

    const refreshInventory = async (productId?: number) => {
        await queryClient.invalidateQueries({
            queryKey: ['admin', 'inventory'],
        })

        if (productId) {
            await queryClient.invalidateQueries({
                queryKey: [
                    'admin',
                    'inventory',
                    'movements',
                    productId,
                ],
            })
        }
    }

    // Product mutations
    const activateMutation = useMutation({
        mutationFn: activateProduct,
        onSuccess: refreshProducts,
    })

    const deactivateMutation = useMutation({
        mutationFn: deactivateProduct,
        onSuccess: refreshProducts,
    })

    // Inventory mutation
    const inventoryMutation = useMutation({
        mutationFn: async (variables: {
            productId: number
            action: InventoryAction
            quantity: number
            note: string
        }) => {
            const { productId, action, quantity, note } =
                variables

            if (action === 'initial') {
                return createInitialInventory({
                    product_id: productId,
                    initial_stock: quantity,
                    note,
                })
            }

            if (action === 'restock') {
                return restockInventory(productId, {
                    quantity,
                    note,
                })
            }

            if (action === 'damage') {
                return recordInventoryDamage(productId, {
                    quantity,
                    note,
                })
            }

            if (action === 'loss') {
                return recordInventoryLoss(productId, {
                    quantity,
                    note,
                })
            }

            return adjustInventory(productId, {
                new_on_hand: quantity,
                note,
            })
        },

        onSuccess: async (_, variables) => {
            await refreshInventory(variables.productId)

            setFormSuccess('Inventory updated successfully.')
            setFormError('')
            setSelectedProduct(null)
            setQuantity('')
            setNote('')
        },

        onError: (error) => {
            setFormError(
                error instanceof Error
                    ? error.message
                    : 'Inventory operation failed.',
            )
            setFormSuccess('')
        },
    })

    const products = productsData?.products ?? []
    const inventory = inventoryData?.inventory ?? []

    const openInventoryForm = (
        product: InventoryItem,
        selectedAction: InventoryAction,
    ) => {
        setSelectedProduct(product)
        setAction(selectedAction)
        setQuantity('')
        setNote('')
        setFormError('')
        setFormSuccess('')
    }

    const closeInventoryForm = () => {
        setSelectedProduct(null)
        setQuantity('')
        setNote('')
        setFormError('')
    }

    const submitInventoryForm = (
        event: React.FormEvent<HTMLFormElement>,
    ) => {
        event.preventDefault()

        if (!selectedProduct) return

        const parsedQuantity = Number(quantity)

        if (
            !Number.isSafeInteger(parsedQuantity) ||
            parsedQuantity < 0 ||
            parsedQuantity > 2147483647
        ) {
            setFormError('Enter a valid whole number.')
            return
        }

        if (
            (action === 'initial' ||
                action === 'restock' ||
                action === 'damage' ||
                action === 'loss') &&
            parsedQuantity < 1
        ) {
            setFormError('Quantity must be at least 1.')
            return
        }

        if (
            action === 'initial' &&
            selectedProduct.id !== null
        ) {
            setFormError(
                'Inventory already exists for this product.',
            )
            return
        }

        if (
            action !== 'initial' &&
            selectedProduct.id === null
        ) {
            setFormError(
                'Initial inventory must be created first.',
            )
            return
        }

        const productId = Number(selectedProduct.product_id)

        if (
            !Number.isSafeInteger(productId) ||
            productId <= 0
        ) {
            setFormError('Invalid product ID.')
            return
        }

        inventoryMutation.mutate({
            productId,
            action,
            quantity: parsedQuantity,
            note,
        })
    }

    const getActionTitle = () => {
        const titles: Record<InventoryAction, string> = {
            initial: 'Set Initial Stock',
            restock: 'Restock Inventory',
            damage: 'Record Damaged Stock',
            loss: 'Record Lost Stock',
            adjustment: 'Adjust Physical Stock',
        }

        return titles[action]
    }

    const getQuantityLabel = () => {
        return action === 'adjustment'
            ? 'New On Hand Quantity'
            : 'Quantity'
    }

    const getMovementLabel = (
        movement: InventoryMovement,
    ) => {
        return movement.movement_type.replaceAll('_', ' ')
    }

    return (
        <main className="mx-auto max-w-7xl p-6">
            {/* Admin header */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b pb-5">
                <h1 className="text-3xl font-bold">
                    Admin Dashboard
                </h1>

                <button
                    type="button"
                    onClick={handleLogout}
                    disabled={isLoggingOut}
                    className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {isLoggingOut ? 'Signing out...' : 'Logout'}
                </button>
            </div>

            {logoutError && (
                <p className="mb-5 rounded-lg bg-red-50 p-3 text-sm text-red-600">
                    {logoutError}
                </p>
            )}

            {/* Dashboard tabs */}
            <div className="mb-6 flex flex-wrap gap-3 border-b">
                <button
                    type="button"
                    onClick={() => setActiveTab('products')}
                    className={`px-5 py-3 font-medium ${activeTab === 'products'
                        ? 'border-b-2 border-blue-600 text-blue-600'
                        : 'text-gray-500'
                        }`}
                >
                    Product Management
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('inventory')}
                    className={`px-5 py-3 font-medium ${activeTab === 'inventory'
                        ? 'border-b-2 border-blue-600 text-blue-600'
                        : 'text-gray-500'
                        }`}
                >
                    Inventory Management
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('receipts')}
                    className={activeTab === 'receipts'
                        ? 'border-b-2 border-blue-600 px-4 py-3 font-semibold text-blue-600'
                        : 'px-4 py-3 text-gray-500 hover:text-gray-800'}
                >
                    Shipment Receipts
                </button>
            </div>

            {/* Product Management */}
            {activeTab === 'products' && (
                <section>
                    <h2 className="mb-4 text-xl font-bold">
                        Product Management
                    </h2>

                    {productsLoading && (
                        <p>Loading products...</p>
                    )}

                    {productsError && (
                        <p className="text-red-600">
                            {productsErrorMessage instanceof Error
                                ? productsErrorMessage.message
                                : 'Failed to load products.'}
                        </p>
                    )}

                    {!productsLoading && !productsError && (
                        <>
                            <p className="mb-4 text-gray-600">
                                Total products: {products.length}
                            </p>

                            <div className="overflow-x-auto rounded-xl border bg-white">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-gray-100">
                                        <tr>
                                            <th className="p-4">Name</th>
                                            <th className="p-4">SKU</th>
                                            <th className="p-4">Category</th>
                                            <th className="p-4">Brand</th>
                                            <th className="p-4">Status</th>
                                            <th className="p-4">Actions</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {products.map((product) => {
                                            const isActivating =
                                                activateMutation.isPending &&
                                                activateMutation.variables === product.id

                                            const isDeactivating =
                                                deactivateMutation.isPending &&
                                                deactivateMutation.variables === product.id

                                            return (
                                                <tr
                                                    key={product.id}
                                                    className="border-t"
                                                >
                                                    <td className="p-4 font-medium">
                                                        {product.name}
                                                    </td>

                                                    <td className="p-4">
                                                        {product.sku}
                                                    </td>

                                                    <td className="p-4">
                                                        {product.category_name}
                                                    </td>

                                                    <td className="p-4">
                                                        {product.brand_name ?? '-'}
                                                    </td>

                                                    <td className="p-4">
                                                        {product.status}
                                                    </td>

                                                    <td className="p-4">
                                                        {product.status === 'draft' && (
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    activateMutation.isPending ||
                                                                    deactivateMutation.isPending
                                                                }
                                                                onClick={() =>
                                                                    activateMutation.mutate(product.id)
                                                                }
                                                                className="rounded-lg bg-green-600 px-3 py-2 text-white disabled:opacity-50"
                                                            >
                                                                {isActivating
                                                                    ? 'Activating...'
                                                                    : 'Activate'}
                                                            </button>
                                                        )}

                                                        {product.status === 'active' && (
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    activateMutation.isPending ||
                                                                    deactivateMutation.isPending
                                                                }
                                                                onClick={() =>
                                                                    deactivateMutation.mutate(product.id)
                                                                }
                                                                className="rounded-lg bg-red-600 px-3 py-2 text-white disabled:opacity-50"
                                                            >
                                                                {isDeactivating
                                                                    ? 'Deactivating...'
                                                                    : 'Deactivate'}
                                                            </button>
                                                        )}

                                                        {product.status === 'inactive' && (
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    activateMutation.isPending ||
                                                                    deactivateMutation.isPending
                                                                }
                                                                onClick={() =>
                                                                    activateMutation.mutate(product.id)
                                                                }
                                                                className="rounded-lg bg-blue-600 px-3 py-2 text-white disabled:opacity-50"
                                                            >
                                                                Reactivate
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </section>
            )}

            {/* Inventory Management */}
            {activeTab === 'inventory' && (
                <section>
                    <div className="mb-5">
                        <h2 className="text-xl font-bold">
                            Inventory Management
                        </h2>

                        <p className="mt-1 text-sm text-gray-500">
                            Manage the store's physical inventory.
                        </p>
                    </div>

                    {/* Inventory operation form */}
                    {selectedProduct && (
                        <div
                            ref={inventoryFormRef}
                            className="mb-6 scroll-mt-6 rounded-xl border bg-white p-6 shadow-sm"
                        >
                            <div className="mb-4 flex items-center justify-between">
                                <div>
                                    <h3 className="text-lg font-bold">
                                        {getActionTitle()}
                                    </h3>

                                    <p className="text-sm text-gray-500">
                                        {selectedProduct.product_name}
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={closeInventoryForm}
                                    disabled={inventoryMutation.isPending}
                                    className="text-gray-500 hover:text-gray-800"
                                >
                                    Close
                                </button>
                            </div>

                            <form
                                onSubmit={submitInventoryForm}
                                className="max-w-xl space-y-4"
                            >
                                <div>
                                    <label className="mb-1 block text-sm font-medium">
                                        {getQuantityLabel()}
                                    </label>

                                    <input
                                        type="number"
                                        min={action === 'adjustment' ? 0 : 1}
                                        max={2147483647}
                                        step={1}
                                        required
                                        value={quantity}
                                        onChange={(event) =>
                                            setQuantity(event.target.value)
                                        }
                                        className="w-full rounded-lg border px-3 py-2"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-sm font-medium">
                                        Note (Optional)
                                    </label>

                                    <textarea
                                        value={note}
                                        maxLength={1000}
                                        onChange={(event) =>
                                            setNote(event.target.value)
                                        }
                                        className="w-full rounded-lg border px-3 py-2"
                                        rows={3}
                                    />
                                </div>

                                {formError && (
                                    <p className="text-sm text-red-600">
                                        {formError}
                                    </p>
                                )}

                                <button
                                    type="submit"
                                    disabled={inventoryMutation.isPending}
                                    className="rounded-lg bg-blue-600 px-5 py-2 text-white disabled:opacity-50"
                                >
                                    {inventoryMutation.isPending
                                        ? 'Saving...'
                                        : 'Save'}
                                </button>
                            </form>
                        </div>
                    )}

                    {inventoryLoading && (
                        <p>Loading inventory...</p>
                    )}

                    {inventoryError && (
                        <p className="text-red-600">
                            {inventoryErrorMessage instanceof Error
                                ? inventoryErrorMessage.message
                                : 'Failed to load inventory.'}
                        </p>
                    )}

                    {!inventoryLoading && !inventoryError && (
                        <div className="overflow-x-auto rounded-xl border bg-white">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-100">
                                    <tr>
                                        <th className="p-4">Product</th>
                                        <th className="p-4">SKU</th>
                                        <th className="p-4">On Hand</th>
                                        <th className="p-4">Reserved</th>
                                        <th className="p-4">Available</th>
                                        <th className="p-4">Target Stock</th>
                                        <th className="p-4">Actions</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {inventory.map((item) => (
                                        <tr
                                            key={item.product_id}
                                            className="border-t"
                                        >
                                            <td className="p-4 font-medium">
                                                {item.product_name}
                                            </td>

                                            <td className="p-4">
                                                {item.sku}
                                            </td>

                                            <td className="p-4">
                                                {item.on_hand ?? '-'}
                                            </td>

                                            <td className="p-4">
                                                {item.reserved ?? '-'}
                                            </td>

                                            <td className="p-4">
                                                {item.available_stock ?? '-'}
                                            </td>

                                            <td className="p-4">
                                                {item.target_stock ?? '-'}
                                            </td>

                                            <td className="p-4">
                                                {item.id === null ? (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            openInventoryForm(item, 'initial')
                                                        }
                                                        className="rounded-lg bg-blue-600 px-3 py-2 text-white hover:bg-blue-700"
                                                    >
                                                        Set Initial Stock
                                                    </button>
                                                ) : (
                                                    <div className="flex min-w-40 flex-wrap gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openInventoryForm(item, 'restock')
                                                            }
                                                            className="rounded bg-green-600 px-2 py-1 text-white"
                                                        >
                                                            Restock
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openInventoryForm(item, 'damage')
                                                            }
                                                            className="rounded bg-orange-500 px-2 py-1 text-white"
                                                        >
                                                            Damage
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openInventoryForm(item, 'loss')
                                                            }
                                                            className="rounded bg-red-600 px-2 py-1 text-white"
                                                        >
                                                            Loss
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openInventoryForm(item, 'adjustment')
                                                            }
                                                            className="rounded bg-gray-700 px-2 py-1 text-white"
                                                        >
                                                            Adjust
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setHistoryProduct(item)
                                                                setHistoryPage(1)
                                                            }}
                                                            className="rounded bg-blue-100 px-2 py-1 text-blue-700"
                                                        >
                                                            History
                                                        </button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))}

                                    {inventory.length === 0 && (
                                        <tr>
                                            <td
                                                colSpan={7}
                                                className="p-6 text-center text-gray-500"
                                            >
                                                No active products found.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            {/* Success message */}
            {formSuccess && (
                <div className="mt-5 rounded-lg bg-green-50 p-4 text-green-700">
                    {formSuccess}
                </div>
            )}

            {/* Movement history */}
            {historyProduct && (
                <section className="mt-8 rounded-xl border bg-white p-6">
                    <div className="mb-4 flex items-center justify-between">
                        <div>
                            <h3 className="text-lg font-bold">
                                Movement History
                            </h3>

                            <p className="text-sm text-gray-500">
                                {historyProduct.product_name}
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => setHistoryProduct(null)}
                            className="text-gray-500 hover:text-gray-800"
                        >
                            Close
                        </button>
                    </div>

                    {historyLoading && (
                        <p>Loading history...</p>
                    )}

                    {historyError && (
                        <p className="text-red-600">
                            {historyErrorMessage instanceof Error
                                ? historyErrorMessage.message
                                : 'Failed to load movement history.'}
                        </p>
                    )}

                    {!historyLoading && !historyError && (
                        <>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-gray-100">
                                        <tr>
                                            <th className="p-3">Type</th>
                                            <th className="p-3">Quantity</th>
                                            <th className="p-3">Note</th>
                                            <th className="p-3">Date</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {(historyData?.movements ?? []).map(
                                            (movement) => (
                                                <tr
                                                    key={movement.id}
                                                    className="border-t"
                                                >
                                                    <td className="p-3 capitalize">
                                                        {getMovementLabel(movement)}
                                                    </td>

                                                    <td className="p-3">
                                                        {movement.quantity}
                                                    </td>

                                                    <td className="p-3">
                                                        {movement.note ?? '-'}
                                                    </td>

                                                    <td className="p-3">
                                                        {new Date(
                                                            movement.created_at,
                                                        ).toLocaleString()}
                                                    </td>
                                                </tr>
                                            ),
                                        )}

                                        {(historyData?.movements.length ?? 0) === 0 && (
                                            <tr>
                                                <td
                                                    colSpan={4}
                                                    className="p-4 text-center text-gray-500"
                                                >
                                                    No movements found.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <div className="mt-4 flex items-center justify-between">
                                <p className="text-sm text-gray-500">
                                    Page {historyData?.pagination.currentPage ?? 1}
                                    {' '}of{' '}
                                    {historyData?.pagination.totalPages ?? 0}
                                </p>

                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        disabled={
                                            !historyData?.pagination.hasPreviousPage
                                        }
                                        onClick={() =>
                                            setHistoryPage((page) => page - 1)
                                        }
                                        className="rounded border px-3 py-1 disabled:opacity-40"
                                    >
                                        Previous
                                    </button>

                                    <button
                                        type="button"
                                        disabled={
                                            !historyData?.pagination.hasNextPage
                                        }
                                        onClick={() =>
                                            setHistoryPage((page) => page + 1)
                                        }
                                        className="rounded border px-3 py-1 disabled:opacity-40"
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </section>
            )}
            {/* Shipment Receipts */}
            {activeTab === 'receipts' && <AdminShipmentReceipts />}
        </main>
    )
}

export default AdminDashboardPage
