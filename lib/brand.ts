const location = {
  streetAddress: "Juan de Garay 2090",
  addressLocality: "San Francisco",
  addressRegion: "Córdoba",
  postalCode: "2400",
  addressCountry: "AR",
} as const;

export const brand = {
  name: "SFSTORE Importados",
  categories: ["Perfumes", "Mates"],
  whatsapp: "3564646475",
  instagram: "sfstore.importados",
  location,
  address: `${location.streetAddress}, ${location.addressLocality}, ${location.addressRegion}, Argentina`,
  hours: "Lunes a sábado, de 17:30 a 20:30 hs",
  openingHours: { days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], opens: "17:30", closes: "20:30" },
  priceRange: "$2.000–$150.000",
  // Owner, 10/12: what buyers can expect from pickup and shipping, shown on the product, checkout, receipt and help.
  delivery: {
    pickup: "Una vez acreditado el pago, podés retirar tu pedido en el horario de atención.",
    dispatch: "Si el pago se acredita hasta las 13 hs de un día hábil, el envío sale ese día; si no, el día hábil siguiente.",
    transit: "Andreani lo entrega en 2 a 5 días hábiles.",
    tracking: "Cuando lo despachamos, te mandamos el código de seguimiento por WhatsApp.",
    branch: "Si preferís retirarlo en una sucursal de Andreani, avisanos por WhatsApp.",
    // Owner decision 10/12/2026: Andreani shipping is free from this cash total (whole pesos). The database checks the
    // same amount in public.checkout_free_shipping_threshold(); a test keeps both equal.
    freeShippingFrom: 175000,
  },
} as const;

export const brandLinks = {
  whatsapp: `https://wa.me/549${brand.whatsapp}`,
  instagram: `https://instagram.com/${brand.instagram}`,
  maps: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(brand.address)}`,
} as const;
