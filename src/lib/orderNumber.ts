/**
 * Orders are numbered "0001", "0002", … and shown as "#0001". Orders recorded
 * before numbering existed hold a Stripe session id, which is shown as is.
 */
export function displayOrderNumber(orderNumber: string): string {
  return /^\d+$/.test(orderNumber) ? `#${orderNumber}` : orderNumber;
}
