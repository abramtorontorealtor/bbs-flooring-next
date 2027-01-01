// The shop's Telegram alerts and the order emails print what a stranger posted: as text, never as markup
// (Jan 1 2027). Pure builders; the one email call is caught at fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

process.env.BREVO_API_KEY = 'x';
register('./fixtures/jsx-hooks.mjs', import.meta.url);
const { formatBookingAlert, formatContactAlert, formatOrderAlert } = await import('@/lib/telegram');
const email = await import('@/lib/email');
const TAG = '<i id=evil>x'; const TEXT = '&lt;i id=evil&gt;x';

test('contact, booking and order alerts: the phone is text', () => {
  for (const [name, make] of Object.entries({
    contact: (phone) => formatContactAlert({ name: 'Sam', email: 'c@example.com', phone }),
    booking: (customer_phone) => formatBookingAlert({ customer_name: 'Sam', customer_phone }),
    order: (customer_phone) => formatOrderAlert({ order: { order_number: 'BBS-1', items: [], delivery_preference: 'pickup', customer_phone } }),
  })) {
    assert.ok(make(TAG).includes(`📞 ${TEXT}`), name);
    assert.ok(!make(TAG).includes('<i id'), name);
    assert.ok(make('(647) 000-0000').includes('📞 (647) 000-0000\n'), name);
    for (const none of [undefined, null, '']) assert.ok(make(none).includes('📞 N/A\n'), name);
  }
});

test('booking alert: date, time and service type are text; a real booking reads as before', () => {
  const made = formatBookingAlert({ customer_name: 'Sam', preferred_date: TAG, preferred_time: TAG, flooring_type: 'Oak', service_type: `free_${TAG}` });
  assert.ok(made.includes(`📅 ${TEXT} @ ${TEXT}`) && made.includes(`🏷 Oak · free ${TEXT}`), made);
  assert.ok(!made.includes('<i id'));
  const real = formatBookingAlert({ customer_name: 'Sam', customer_email: 'c@example.com', customer_phone: '6470000000', preferred_date: '2027-01-12', preferred_time: '11:00 AM', flooring_type: 'Hardwood', service_type: 'free_measurement' });
  assert.equal(real, '📅 <b>New Booking Request</b>\n👤 Sam\n📞 6470000000\n📧 c@example.com\n📅 2027-01-12 @ 11:00 AM\n🏷 Hardwood · free measurement');
  assert.match(formatBookingAlert({ customer_name: 'Sam' }), /📅 TBD/);
});

test('delivery choice: a made-up one is text, the five real ones and none at all read as before', async () => {
  const mails = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => { mails.push(JSON.parse(init.body).htmlContent); return new Response('{}', { status: 201 }); };
  try {
    const WORDS = {
      pickup: ['🏪 Warehouse Pickup (FREE)', 'Warehouse Pickup', '🏭 Warehouse Pickup (FREE)'], delivery: ['🚚 Delivery', 'Delivery', '🚚 Delivery'],
      inside: ['🏠 Inside Delivery ($200)', 'Inside Delivery', '🏠 Inside Delivery ($200)'], garage: ['🚪 Garage Delivery ($140)', 'Garage Delivery', '🚪 Garage Delivery ($140)'],
      custom_freight: ['🚛 Custom Freight Delivery', 'Custom Freight Delivery', '🚛 Custom Freight Delivery'],
      '': ['📦 Unknown', 'Unknown', '📦 Unknown'], [TAG]: [`📦 ${TEXT}`, TEXT, `📦 ${TEXT}`],
    };
    for (const [delivery_preference, [customer, shop, alert]] of Object.entries(WORDS)) {
      const order = { order_number: 'BBS-1', customer_name: 'Sam', customer_email: 'c@example.com', customer_phone: '6470000000', payment_method: 'etransfer', items: [{ product_name: 'Oak', product_id: 'p', actual_sqft: 100, line_total: 499 }], subtotal: 499, tax: 64.87, total: 563.87, delivery_fee: 0, delivery_preference };
      mails.length = 0;
      await email.sendOrderCustomerConfirmation({ order });
      await email.sendOrderAdminNotification({ order });
      assert.ok(mails[0].includes(`Delivery method:</strong> ${customer}</p>`), delivery_preference);
      assert.ok(mails[1].includes(`>${shop}</td>`), delivery_preference);
      assert.ok(formatOrderAlert({ order }).includes(`\n${alert}\n`), delivery_preference);
      assert.doesNotMatch(mails.join(), /<i id=evil/);
    }
  } finally { globalThis.fetch = real; }
});
