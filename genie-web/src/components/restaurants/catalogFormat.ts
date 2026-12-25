export const diets = {
  veg: "Vegetarian",
  egg: "Contains egg",
  nonveg: "Non-vegetarian",
};
export function rupees(price: string) {
  const [whole, fraction] = price.split(".");
  return (
    "₹" +
    BigInt(whole!).toLocaleString("en-IN") +
    "." +
    (fraction ?? "").padEnd(2, "0")
  );
}
