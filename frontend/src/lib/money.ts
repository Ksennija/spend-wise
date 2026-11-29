// Formatting only: the amounts themselves come from the server in cents.
// "€3,200.00", with no sign for a positive amount and a minus for a negative one.
export function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}

// The same with the sign always shown, except for zero: "+€2,207.71", "-€12.00", "€0.00".
export function formatSignedMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    signDisplay: "exceptZero",
  }).format(cents / 100);
}

// Whole units with no decimals, rounded half away from zero: "€60" for 5,995 cents. For amounts
// where the cents are noise. A page that shows the sign another way, such as an arrow, passes the
// amount without its sign.
export function formatWholeMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}
