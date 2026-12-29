
import { useParams, Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {getPayment,submitMockPayment} from '../services/paymentService'

function PaymentPage() {
    const { paymentId } = useParams<{ paymentId: string }>()
    const queryClient = useQueryClient()

    const paymentQuery = useQuery({
        queryKey: ['payment', paymentId],
        queryFn: () => getPayment(paymentId!),
        enabled: Boolean(paymentId),
        retry: false,
    })

    const paymentMutation = useMutation({
        mutationFn: (status: 'successful' | 'failed') =>
            submitMockPayment(paymentId!, status),

        onSettled: async () => {
            await Promise.all([
                queryClient.invalidateQueries({
                    queryKey: ['payment', paymentId],
                }),
                queryClient.invalidateQueries({
                    queryKey: ['cart'],
                }),
            ])
        },
    })

    function formatPrice(value: string) {
        return Number(value).toLocaleString('en-US')
    }

    if (!paymentId) {
        return (
            <main className="mx-auto max-w-3xl p-6">
                <p className="rounded-lg bg-red-50 p-4 text-red-700">
                    Invalid payment ID.
                </p>
            </main>
        )
    }

    if (paymentQuery.isLoading) {
        return (
            <main className="p-6 text-center">
                Loading payment information...
            </main>
        )
    }

    if (paymentQuery.isError) {
        return (
            <main className="mx-auto max-w-3xl p-6">
                <h1 className="text-2xl font-bold">Payment</h1>

                <p className="mt-4 rounded-lg bg-red-50 p-4 text-red-700">
                    {(paymentQuery.error as Error).message}
                </p>

                <button
                    type="button"
                    onClick={() => paymentQuery.refetch()}
                    className="mt-4 rounded-lg bg-blue-600 px-5 py-3 text-white hover:bg-blue-700"
                >
                    Try Again
                </button>
            </main>
        )
    }

    if (!paymentQuery.data) {
        return (
            <main className="mx-auto max-w-3xl p-6">
                <p className="text-red-600">Payment information is unavailable.</p>
            </main>
        )
    }

    const { payment, order } = paymentQuery.data

    const isPending = payment.status === 'pending'
    const isSuccessful = payment.status === 'successful'
    const isFailed = payment.status === 'failed'

    return (
        <main className="mx-auto max-w-3xl p-6">
            <section className="rounded-xl border bg-white p-8 shadow-sm">
                <h1 className="text-3xl font-bold">Payment</h1>

                <p className="mt-2 text-gray-600">
                    Review your order and payment information.
                </p>

                <div className="mt-6 space-y-4 rounded-lg bg-gray-50 p-5">
                    <div className="flex justify-between gap-4">
                        <span className="text-gray-500">Order Number</span>
                        <strong>{order.order_number}</strong>
                    </div>

                    <div className="flex justify-between gap-4">
                        <span className="text-gray-500">Payment ID</span>
                        <strong>{payment.id}</strong>
                    </div>

                    <div className="flex justify-between gap-4">
                        <span className="text-gray-500">Amount</span>
                        <strong>
                            {formatPrice(payment.amount)} {payment.currency}
                        </strong>
                    </div>

                    <div className="flex justify-between gap-4">
                        <span className="text-gray-500">Order Status</span>
                        <strong>{order.status}</strong>
                    </div>

                    <div className="flex justify-between gap-4">
                        <span className="text-gray-500">Payment Status</span>
                        <strong>{payment.status}</strong>
                    </div>
                </div>

                {isPending && (
                    <>
                        <p className="mt-5 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">
                            This is a mock payment. No real money will be charged.
                        </p>

                        <div className="mt-6 grid gap-3 sm:grid-cols-2">
                            <button
                                type="button"
                                onClick={() =>
                                    paymentMutation.mutate('successful')
                                }
                                disabled={paymentMutation.isPending}
                                className="rounded-lg bg-green-600 px-5 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                            >
                                {paymentMutation.isPending
                                    ? 'Processing...'
                                    : 'Simulate Successful Payment'}
                            </button>

                            <button
                                type="button"
                                onClick={() =>
                                    paymentMutation.mutate('failed')
                                }
                                disabled={paymentMutation.isPending}
                                className="rounded-lg bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                            >
                                {paymentMutation.isPending
                                    ? 'Processing...'
                                    : 'Simulate Failed Payment'}
                            </button>
                        </div>
                    </>
                )}

                {isSuccessful && (
                    <p className="mt-6 rounded-lg bg-green-50 p-5 font-semibold text-green-700">
                        Payment completed successfully. Your order is confirmed.
                    </p>
                )}

                {isFailed && (
                    <p className="mt-6 rounded-lg bg-red-50 p-5 font-semibold text-red-700">
                        Payment failed. Your order has been cancelled and reserved stock has been released.
                    </p>
                )}

                {paymentMutation.isError && (
                    <div className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">
                        {(paymentMutation.error as Error).message}
                    </div>
                )}

                {!isPending && (
                    <Link
                        to="/products"
                        className="mt-6 inline-block rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700"
                    >
                        Continue Shopping
                    </Link>
                )}
            </section>
        </main>
    )
}

export default PaymentPage
