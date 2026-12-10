import { redirect } from 'next/navigation';

// Bookings are managed in the CRM (Lead Command Center), filtered to bookings.
export default function AdminBookingsRedirect() {
  redirect('/admin/crm?source=booking');
}
