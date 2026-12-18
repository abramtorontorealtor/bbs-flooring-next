import { redirect } from 'next/navigation';

// Calendar events link here. Opens that one booking in the CRM.
export default async function AdminBookingRedirect({ params }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) redirect('/admin/crm?source=booking');
  redirect(`/admin/crm?source=booking&lead=booking-${id}`);
}
