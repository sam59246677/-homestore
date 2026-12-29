
import {Tv, Refrigerator,Wind, WashingMachine,Microwave,  Package, Utensils,} from 'lucide-react'

import { Link } from 'react-router-dom'

import SectionHeading from '../common/SectionHeading'
import { useCategories } from '../../hooks/useCategories'

const categoryIcons: Record<string, typeof Tv> = {
  televisions: Tv,
  refrigerators: Refrigerator,
  'washing-machines': WashingMachine,
  'air-conditioners': Wind,
  'vacuum-cleaners': Package,
  microwaves: Microwave,
  dishwashers: Utensils,
}

function CategorySection() {
  const {
    data,
    isLoading,
    isError,
  } = useCategories()

  const categories = data?.categories ?? []

  return (
    <section className="mx-auto max-w-7xl px-6 py-20">
      <SectionHeading
        title="Shop by Category"
        description="Explore our wide range of home appliances."
      />

      {isLoading && (
        <p className="py-10 text-center text-gray-500">
          Loading categories...
        </p>
      )}

      {isError && (
        <p className="py-10 text-center text-red-500">
          Failed to load categories.
        </p>
      )}

      {!isLoading && !isError && categories.length === 0 && (
        <p className="py-10 text-center text-gray-500">
          No categories available.
        </p>
      )}

      {!isLoading && !isError && categories.length > 0 && (
        <div className="grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-7">
          {categories.map((category) => {
            const Icon = categoryIcons[category.slug] ?? Package

            return (
              <Link
                key={category.id}
                to={`/products?category=${category.id}`}
                className="flex flex-col items-center gap-4 rounded-xl border border-gray-200 bg-white p-6 transition hover:border-indigo-500 hover:shadow-md"
              >
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-indigo-50">
                  <Icon size={30} className="text-indigo-600" />
                </div>

                <span className="text-center text-sm font-semibold text-gray-800">
                  {category.name}
                </span>
              </Link>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default CategorySection