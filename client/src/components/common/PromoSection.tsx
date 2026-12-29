import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

function PromoSection() {
  return (
    <section className="max-w-7xl mx-auto px-6 pb-20">

      <div className="bg-indigo-600 rounded-3xl px-8 py-14 md:px-16 text-white flex flex-col md:flex-row items-center justify-between gap-8">

        <div>
          <h2 className="text-3xl md:text-4xl font-bold">
            Upgrade Your Home
          </h2>

          <p className="text-indigo-100 mt-4">
            Explore our collection and find what your home needs.
          </p>
        </div>

        <Link
          to="/products"
          className="inline-flex items-center gap-3 bg-white text-indigo-700 px-7 py-3 rounded-lg font-semibold hover:bg-indigo-50 transition"
        >
          Shop Now
          <ArrowRight size={20} />
        </Link>

      </div>
    </section>
  )
}

export default PromoSection