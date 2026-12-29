type SectionHeadingProps = {
  title: string
  description: string
}

function SectionHeading({
  title,
  description,
}: SectionHeadingProps) {
  return (
    <div className="mb-8">
      <h2 className="text-2xl md:text-3xl font-bold text-gray-900">
        {title}
      </h2>

      <p className="text-gray-500 mt-3">
        {description}
      </p>
    </div>
  )
}

export default SectionHeading