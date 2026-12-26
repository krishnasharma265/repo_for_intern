export function checkoutData(user_id: string, high = false) {
  const price = high ? "2200.00" : "180.00";
  const id = () => crypto.randomUUID();
  const item = {
    id: id(),
    dish_id: "D1",
    name: "Garden Paneer",
    quantity: 1,
    unit_price: price,
    total_price: price,
  };
  const cart = {
    id: id(),
    user_id,
    restaurant_id: "R1",
    version: 2,
    authorized_budget: null,
    items: [item],
    total_items: 1,
    subtotal: price,
    budget_exceeded: high,
  };
  const empty = {
    ...cart,
    version: 3,
    items: [],
    total_items: 0,
    subtotal: "0.00",
    restaurant_id: null,
    budget_exceeded: false,
  };
  const profile = {
    user_id,
    city: "Pune",
    address: "12 Garden Lane",
    latitude: 18,
    longitude: 73,
    budget: "1000.00",
    diet: "veg" as const,
    allergens: [],
    updated_at: new Date().toISOString(),
  };
  const ref = {
    cart_id: cart.id,
    cart_version: cart.version,
    total_amount: price,
  };
  const preview = {
    ...ref,
    restaurant_id: "R1",
    items: [item],
    subtotal: price,
    budget_exceeded: high,
    snapshot_hash: "b".repeat(64),
    delivery_address: profile.address,
    requires_extra_confirmation: high,
  };
  const confirmation = {
    ...ref,
    status: "confirmed" as const,
    confirmation_id: id(),
    expires_at: new Date(Date.now() + 300000).toISOString(),
  };
  const order = {
    id: id(),
    user_id,
    restaurant_id: "R1",
    status: "PLACED" as const,
    total_amount: price,
    created_at: new Date().toISOString(),
    delivery_city: "Pune",
    delivery_address: profile.address,
    confirmation_id: confirmation.confirmation_id,
    eta_minutes: 35,
    items: [
      {
        id: id(),
        dish_id: "D1",
        dish_name: item.name,
        quantity: 1,
        unit_price: price,
        subtotal: price,
      },
    ],
  };
  const list = {
    total: 1,
    limit: 20,
    offset: 0,
    orders: [
      {
        id: order.id,
        status: order.status,
        restaurant_id: order.restaurant_id,
        total_amount: price,
        created_at: order.created_at,
      },
    ],
  };
  return { cart, empty, profile, preview, confirmation, order, list };
}
