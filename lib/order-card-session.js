// Server only: the one Stripe Checkout session of a card order. The first checkout
// (app/api/stripe/checkout) and a resumed one (app/api/orders/resume) both open it here, so the fraud
// checks, the 60 minute expiry and what the card statement says cannot differ between them.
import { orderKey } from './order-link.js';
import { paidPath, resumePath } from './order-link-address.js';

// ── Fraud: Velocity limiting ────────────────────────────────────
// Max orders per email within a time window (prevents card testing)
const MAX_ORDERS_PER_EMAIL = 3;
const VELOCITY_WINDOW_HOURS = 1;
export const MIN_CC_AMOUNT = 10;

async function checkVelocity(supabase, email) {
  const windowStart = new Date(Date.now() - VELOCITY_WINDOW_HOURS * 60 * 60 * 1000).toISOString();
  const { count, error } = await supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('customer_email', email)
    .gte('created_at', windowStart);

  if (error) return { ok: true }; // Don't block on DB errors
  return { ok: (count || 0) < MAX_ORDERS_PER_EMAIL, count };
}

/**
 * `order` is the row read from the database, never anything the browser sent. Returns { url }, or
 * { refused: 'total' | 'minimum' | 'velocity' } with nothing opened: each route answers in its own words.
 */
export async function openCardSession(supabase, stripeKey, order) {
  const amount = Number(order.total);
  const orderNumber = order.order_number;
  if (!amount || !Number.isFinite(amount) || amount <= 0) return { refused: 'total' };
  if (amount < MIN_CC_AMOUNT) return { refused: 'minimum' };
  if (!(await checkVelocity(supabase, order.customer_email)).ok) return { refused: 'velocity' };

  const stripe = require('stripe')(stripeKey);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://bbsflooring.ca';
  const key = orderKey(order);

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    mode: 'payment',

    // ── Fraud: Collect billing address for AVS (Address Verification) ──
    billing_address_collection: 'required',

    payment_intent_data: {
      capture_method: 'manual', // Authorize only — capture after stock verification

      // ── Fraud: Statement descriptor — clear name on card statements ──
      statement_descriptor: 'BBS FLOORING',
      statement_descriptor_suffix: orderNumber, // e.g. "BBS-10001" — Stripe needs at least one letter

      // ── Fraud: Metadata for Stripe Radar rules ──
      metadata: {
        order_id: order.id,
        order_number: orderNumber,
        customer_name: order.customer_name || '',
        shipping_city: order.shipping_city || '',
        shipping_postal_code: order.shipping_postal_code || '',
      },
    },

    // ── Fraud: 3D Secure — request SCA when supported ──
    // Shifts chargeback liability from merchant to issuing bank
    payment_method_options: {
      card: {
        request_three_d_secure: 'automatic',
      },
    },

    customer_email: order.customer_email,
    expires_at: Math.floor(Date.now() / 1000) + 3600, // 60 min expiry → triggers checkout.session.expired webhook

    line_items: [{
      price_data: {
        currency: 'cad',
        product_data: {
          name: `BBS Flooring — Order ${orderNumber}`,
          description: 'Premium flooring products',
        },
        unit_amount: Math.round(amount * 100), // Stripe uses cents
      },
      quantity: 1,
    }],

    success_url: `${siteUrl}${paidPath(orderNumber, key)}`,
    cancel_url: `${siteUrl}${resumePath(orderNumber, key)}`,

    metadata: {
      order_id: order.id,
      order_number: orderNumber,
    },

    // ── Fraud: Custom text — reduces "I don't recognize this charge" disputes ──
    custom_text: {
      submit: {
        message: 'Your card will be authorized (not charged) until we verify stock. You\'ll see "BBS FLOORING" on your statement.',
      },
    },
  });

  return { url: session.url };
}
