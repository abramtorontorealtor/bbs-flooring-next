import AdminPriceLinksClient from '@/components/admin/AdminPriceLinksClient';

export const metadata = {
  title: 'Price links',
  robots: { index: false, follow: false },
};

export default function AdminPriceLinksPage() {
  return <AdminPriceLinksClient />;
}
