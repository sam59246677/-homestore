import HeroSection from '../components/common/HeroSection'
import PromoSection from '../components/common/PromoSection'
import CategorySection from '../components/products/CategorySection'
import FeaturedProducts from '../components/products/FeaturedProducts'
import BenefitsSection from '../components/products/BenefitsSection'

function HomePage() {
  return (
    <>
      <HeroSection />

      <CategorySection />

      <FeaturedProducts />

      <BenefitsSection />

      <PromoSection />
    </>
  )
}

export default HomePage