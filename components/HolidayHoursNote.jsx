'use client';

import { useEffect, useState } from 'react';
import { holidayHours } from '@/lib/business-hours';

/**
 * The dated holiday-hours sentence, shown beside a typed "Mon–Sat 10am–5pm".
 * Renders nothing on the server and nothing outside the window (lib/business-hours.js
 * holidayHours), so cached HTML never carries a stale date and nothing needs removing after.
 */
export default function HolidayHoursNote({ as: Tag = 'p', className = '', online = false, where = 'note' }) {
  const [h, setH] = useState(null);
  useEffect(() => { setH(holidayHours()); }, []);
  if (!h) return null;
  return (
    <Tag className={className} data-holiday-hours={where}>
      {h.text}{online ? ' Online orders, quotes and measurement bookings stay open.' : ''}
    </Tag>
  );
}
