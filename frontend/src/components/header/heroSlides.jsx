import { useEffect, useState } from "react";
import "../../styles/public/Hero.css";

const heroSlides = [
  {
    id: 1,
    title: "Everything You Need,",
    title2: "All in One Place",
    description:
      "Discover quality products from trusted sellers across multiple categories.",
    button: "Shop Now",
    image: "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=1200", // marketplace concept
  },
  {
    id: 2,
    title: "Discover Amazing",
    title2: "Products & Brands",
    description:
      "Explore thousands of products from trusted sellers at great prices.",
    button: "Explore Products",
    image: "https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=1200", // shopping variety
  },
  {
    id: 3,
    title: "Shop From Trusted",
    title2: "Crown Sellers",
    description:
      "Find reliable sellers and discover products you can shop with confidence.",
    button: "Find Sellers",
    image: "https://images.unsplash.com/photo-1556761175-b413da4baf72?w=1200", // handshake/trust
  },
  {
    id: 4,
    title: "Food, Fashion &",
    title2: "Everything More",
    description:
      "From everyday essentials to premium products, SJR CROWNIA has it all.",
    button: "Start Shopping",
    image: "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1200", // lifestyle/food & fashion
  },
];

export const Hero = () => {
  const [activeSlide, setActiveSlide] = useState(0);

  /*
   * Automatically change slide every 5 minutes
   * 5 minutes = 5 × 60 × 1000 milliseconds
   */
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveSlide((current) =>
        current === heroSlides.length - 1
          ? 0
          : current + 1
      );
    },  10 * 1000);

    return () => clearInterval(interval);
  }, []);

  const slide = heroSlides[activeSlide];

  return (
    <section className="hero-section">

      <div className="hero-container">

        {/* ================= LEFT CONTENT ================= */}
        <div
          key={`content-${slide.id}`}
          className="hero-content"
        >
          <span className="hero-crown">
            ♛ SJR CROWNIA
          </span>

          <h1>
            {slide.title}
            <br />
            <span>{slide.title2}</span>
          </h1>

          <p>
            {slide.description}
          </p>

          <button className="hero-button">
            {slide.button}
            <span className="hero-button-arrow">
              →
            </span>
          </button>
        </div>


        {/* ================= RIGHT IMAGE ================= */}
        <div
          key={`image-${slide.id}`}
          className="hero-image-wrapper"
        >
          <div className="hero-image-frame">

            <img
              src={slide.image}
              alt={slide.title}
              className="hero-image"
            />

            <div className="hero-image-glow"></div>

          </div>
        </div>

      </div>


      {/* ================= SLIDER DOTS ================= */}

      <div className="hero-dots">

        {heroSlides.map((item, index) => (
          <button
            key={item.id}
            className={
              index === activeSlide
                ? "hero-dot active"
                : "hero-dot"
            }
            onClick={() => setActiveSlide(index)}
            aria-label={`Go to slide ${index + 1}`}
          />
        ))}

      </div>

    </section>
  );
};

export default Hero;