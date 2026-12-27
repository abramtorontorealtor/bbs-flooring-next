// The body the checkout posts to /api/orders/create. Moved out of CheckoutClient.jsx word for word
// (Dec 26 2026) so tests/checkout-order.test.mjs can hold it to the bodies the page sent before.
import { isPaymentMethod } from './checkout-totals.js';
import { normalizeTiming } from './delivery-timing.js';
import { hasNoFlooringLines } from './fulfilment.js';

/** null = no payment method picked yet: there is nothing to send. A freight quote takes no payment, so it needs none. */
export function orderRequest({ formData, cartItems, totals, isCustomZone, termsAcceptedAt, priceLinkCode, timing }) {
  if (!isCustomZone && !isPaymentMethod(formData.payment_method)) return null;
  const orderData = {
    customer_name: formData.customer_name,
    customer_email: formData.customer_email,
    customer_phone: formData.customer_phone,
    shipping_address: formData.shipping_address,
    shipping_city: formData.shipping_city,
    shipping_postal_code: formData.shipping_postal_code,
    delivery_preference: isCustomZone ? 'custom_freight' : formData.delivery_preference,
    shipping_zone: isCustomZone ? 'custom_zone' : 'safe_zone',
    notes: formData.notes,
    items: cartItems.map(item => ({
      product_id: item.product_id,
      product_name: item.product_name,
      sku: item.sku,
      variant_label: item.variant_label,
      sqft_needed: item.sqft_needed,
      sqft_per_box: item.sqft_per_box,
      boxes_required: item.boxes_required,
      actual_sqft: item.actual_sqft,
      price_per_sqft: item.price_per_sqft,
      line_total: item.line_total,
      // Accessory/transition tag-through (fix Aug 25 2026): these fields let
      // orders/create re-price add-ons from the trusted accessoryCatalog.
      // Without them the server couldn't identify accessory/transition lines
      // (item_type null), priced them via the product path (no product_id),
      // and DROPPED them from subtotal/tax/total — the $25 still displayed
      // but wasn't charged (BBS-10046 −$50, BBS-10044 −$300).
      item_type: item.item_type,
      transition_type: item.transition_type,
      transition_quantity: item.transition_quantity,
      quantity: item.quantity,
    })),
    subtotal: totals.subtotal,
    tax: totals.tax,
    delivery_fee: totals.deliveryFee,
  };
  return {
    orderData,
    paymentMethod: isCustomZone ? 'quote_request' : formData.payment_method,
    isCustomZone,
    termsAcceptedAt,
    // A price Abram set for this customer (app/q/[code]). The server bills the quoted lines
    // from its own copy of the link; with no quoted line in the cart it ignores the code.
    priceLinkCode: priceLinkCode || undefined,
    // Preferred timing, always last and on its own: everything above is what the page sent before it existed.
    deliveryTiming: normalizeTiming(timing, new Date(), !hasNoFlooringLines(cartItems)) || undefined,
  };
}
