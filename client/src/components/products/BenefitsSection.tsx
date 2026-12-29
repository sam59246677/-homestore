import { Truck, ShieldCheck, Headphones, CreditCard,} from 'lucide-react'

import SectionHeading from '../common/SectionHeading'

const benefits = [
  {
    title: 'Fast Delivery',
    description: 'Reliable delivery for your orders.',
    icon: Truck,
  },
  {
    title: 'Secure Shopping',
    description: 'A safer shopping experience.',
    icon: ShieldCheck,
  },
  {
    title: 'Customer Support',
    description: 'We are here to help you.',
    icon: Headphones,
  },
  {
    title: 'Easy Payment',
    description: 'A simple and convenient checkout.',
    icon: CreditCard,
  },
]

function BenefitsSection() {
  return (
    <section className="max-w-7xl mx-auto px-6 py-20">

      <SectionHeading
        title="Why Choose HomeStore?"
        description="A convenient shopping experience for your home."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">

        {benefits.map((benefit) => {
          const Icon = benefit.icon

          return (
            <div
              key={benefit.title}
              className="flex items-start gap-4"
            >
              <div className="bg-indigo-50 p-3 rounded-xl">
                <Icon
                  size={27}
                  className="text-indigo-600"
                />
              </div>

              <div>
                <h3 className="font-bold text-gray-900">
                  {benefit.title}
                </h3>

                <p className="text-gray-500 text-sm mt-2 leading-6">
                  {benefit.description}
                </p>
              </div>
            </div>
          )
        })}

      </div>
    </section>
  )
}

export default BenefitsSection