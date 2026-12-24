import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import {
  sendContactAdminNotification,
  sendContactCustomerConfirmation,
  sendRemovalEstimateCustomerConfirmation,
  sendRemovalEstimateAdminNotification,
  sendPriceRequestReply,
} from '@/lib/email';
import { sendTelegramAlert, formatContactAlert } from '@/lib/telegram';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { detectSpamLead } from '@/lib/spam-filter';
import { getVisitorIdFromRequest, identifyVisitor } from '@/lib/identify';
import { handleContact } from '@/lib/contact/contact-handler';
import { buildLeadContext } from '@/lib/leadContext';
import { buildPriceReply, priceReplyMode, priceTextMode } from '@/lib/contact/price-reply';
import { autoPriceAlertLine } from '@/lib/price-request-reply';

/** Contact form submissions (incl. B4 measurement_alternate_time). Logic: lib/contact/contact-handler.js */
export async function POST(request) {
  const r = await handleContact(request, {
    getSupabase: getSupabaseAdminClient,
    checkRateLimit, getClientIP, detectSpamLead, getVisitorIdFromRequest, identifyVisitor,
    email: { sendContactAdminNotification, sendContactCustomerConfirmation, sendRemovalEstimateCustomerConfirmation, sendRemovalEstimateAdminNotification, sendPriceRequestReply },
    sendTelegramAlert, formatContactAlert, buildLeadContext, logger: console,
    // Automatic price reply for PDP price requests: off unless PRICE_REQUEST_AUTO_REPLY is 'on' or 'dry'.
    buildPriceReply, priceReplyMode: priceReplyMode(), priceTextMode: priceTextMode(), autoPriceAlertLine,
  });
  return NextResponse.json(r.body, { status: r.status, ...(r.headers && { headers: r.headers }) });
}
