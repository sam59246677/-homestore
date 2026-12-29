import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

function HeroSection() {
  return (
    <section className="bg-gray-100">
      <div className="max-w-7xl mx-auto px-6 py-20">

        <div className="max-w-2xl">

          <span className="text-indigo-600 font-semibold">
            Welcome to HomeStore
          </span>

          <h1 className="text-4xl md:text-6xl font-bold text-gray-900 mt-4 leading-tight">
            Make Your Home
            <span className="text-indigo-600"> Better</span>
          </h1>

          <p className="text-gray-600 text-lg mt-6 leading-8">
            Discover quality home appliances designed
            to make your everyday life easier.
          </p>

          <Link
            to="/products"
            className="inline-flex items-center gap-3 bg-indigo-600 text-white px-7 py-3 rounded-lg mt-8 hover:bg-indigo-700 transition"
          >
            Explore Products
            <ArrowRight size={20} />
          </Link>

        </div>

      </div>
    </section>
  )
}

export default HeroSection