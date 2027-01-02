// A North American phone number, typed any way people type it: (647) 527-6077, 647.527.6077,
// +1 647 527 6077. Only digits, spaces, ( ) - . and one leading + are allowed. What counts is the
// digits: 10 of them, or 11 starting with 1, and neither the area code nor the next three may start
// with 0 or 1. Until Dec 30 2026 this took the spaces out and then asked for one, so the field's own
// hint, (647) 000-0000, was a shape it refused. The value itself is never changed here.
export const validatePhone = (phone) => {
  if (typeof phone !== 'string' || !/^\s*\+?[\d\s().-]+$/.test(phone)) return false;
  return /^1?[2-9]\d{2}[2-9]\d{6}$/.test(phone.replace(/\D/g, ''));
};

export const validateEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};
