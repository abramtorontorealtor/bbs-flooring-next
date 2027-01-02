'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  TIMING_ASAP, TIMING_DATE_HINT, TIMING_HEADING, TIMING_INSTALL_DATE, TIMING_LATER, TIMING_NO_DATE_HINT,
  TIMING_NO_INSTALLER, TIMING_NOTE, TIMING_NOT_BEFORE, addDays, isUsableDay, lastDay, torontoToday, weekOptions,
} from '@/lib/delivery-timing';
import { isClosedDay } from '@/lib/business-hours';

// The date boxes belong to no form (this id does not exist), so the browser never holds the order
// back over a past or half-typed date. A date we cannot use is dropped by normalizeTiming().
const NO_FORM = 'timing-outside-the-order-form';

function Choice({ value, label, selected, wide }) {
  const id = `timing-${value}`;
  return (
    <label
      htmlFor={id}
      className={`flex min-h-tap items-center gap-1.5 rounded-xl border-2 px-2 py-2.5 sm:gap-2.5 sm:px-3 cursor-pointer transition-colors ${wide ? 'col-span-full' : ''} ${selected ? 'border-amber-500 bg-amber-50' : 'border-slate-200'}`}
    >
      <RadioGroupItem value={value} id={id} className="flex-shrink-0" />
      <span className="text-sm font-medium tracking-tight text-slate-800 sm:tracking-normal">{label}</span>
    </label>
  );
}

/**
 * Preferred timing, inside the checkout's Delivery or Pickup card. Optional from top to bottom.
 * askInstall false (no flooring in the cart) = no installation questions.
 */
export default function CheckoutTiming({ pickup, askInstall, value, onChange }) {
  const today = torontoToday();
  const dates = { min: addDays(today, 1), max: lastDay(today), form: NO_FORM };
  const { requested_timing: timing, requested_from: from, install_date: installDate, needs_installer: noInstaller } = value;
  const choice = timing === 'week' ? from : timing;
  const set = (patch) => onChange((prev) => ({ ...prev, ...patch }));
  const pick = (v) => set(v === 'asap' || v === 'not_before'
    ? { requested_timing: v, requested_from: null }
    : { requested_timing: 'week', requested_from: v });

  return (
    <div className="mt-6 border-t border-slate-200 pt-5" data-testid="checkout-timing">
      <h3 id="timing-heading" className="font-semibold text-slate-800">{pickup ? TIMING_HEADING.pickup : TIMING_HEADING.delivery}</h3>
      <RadioGroup value={choice} onValueChange={pick} aria-labelledby="timing-heading" aria-describedby="timing-note" className="mt-3 grid-cols-2 sm:grid-cols-3">
        <Choice value="asap" label={TIMING_ASAP} selected={choice === 'asap'} wide />
        {weekOptions(today, isClosedDay).map((w) => <Choice key={w.from} value={w.from} label={w.label} selected={choice === w.from} />)}
        <Choice value="not_before" label={TIMING_LATER} selected={choice === 'not_before'} wide />
      </RadioGroup>

      {timing === 'not_before' && (
        <div className="mt-3">
          <Label htmlFor="timing_from">{TIMING_NOT_BEFORE}</Label>
          <Input
            id="timing_from" type="date" {...dates}
            value={from || ''} onChange={(e) => set({ requested_from: e.target.value || null })}
            className="mt-1 h-11 md:text-base lg:h-9 lg:text-sm sm:max-w-xs" aria-describedby="timing_from_hint"
          />
          {!isUsableDay(from, today) && <p id="timing_from_hint" className="mt-1.5 text-xs text-slate-500">{TIMING_NO_DATE_HINT}</p>}
        </div>
      )}

      {askInstall && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 sm:items-end">
            <div>
              <Label htmlFor="timing_install" className={noInstaller ? 'text-slate-400' : ''}>{TIMING_INSTALL_DATE}</Label>
              <Input
                id="timing_install" type="date" {...dates} disabled={noInstaller}
                value={installDate || ''} onChange={(e) => set({ install_date: e.target.value || null })}
                className="mt-1 h-11 md:text-base lg:h-9 lg:text-sm" aria-describedby="timing_install_hint"
              />
            </div>
            <label className="flex min-h-tap lg:min-h-0 lg:h-9 items-center gap-3 text-sm font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox" checked={noInstaller} data-testid="timing-no-installer"
                onChange={(e) => set({ needs_installer: e.target.checked, ...(e.target.checked && { install_date: null }) })}
                className="w-4 h-4 accent-amber-500"
              />
              {TIMING_NO_INSTALLER}
            </label>
          </div>
          {installDate && !isUsableDay(installDate, today) && <p id="timing_install_hint" className="mt-1.5 text-xs text-slate-500">{TIMING_DATE_HINT}</p>}
        </>
      )}

      <p id="timing-note" className="mt-4 text-xs text-slate-500">{TIMING_NOTE}</p>
    </div>
  );
}
