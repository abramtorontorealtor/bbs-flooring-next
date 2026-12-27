import { Check } from 'lucide-react';

export default function StepBar({ current, labels }) {
  return (
    <ol className="mb-3 flex gap-1.5 sm:gap-3" aria-label="Progress">
      {labels.map((label, i) => {
        const done = i + 1 < current;
        const active = i + 1 === current;
        return (
          <li key={label} aria-current={active ? 'step' : undefined}
            className={`flex flex-1 items-center gap-1 max-[375px]:flex-col max-[375px]:text-center border-b-[3px] pb-2 text-label sm:gap-2 sm:text-note ${
              active ? 'border-ink !font-bold text-ink' : done ? 'border-good text-good' : 'border-line text-second'
            }`}>
            <span className={`flex size-5 shrink-0 items-center justify-center rounded-full text-label font-bold sm:size-6 ${
              active ? 'bg-ink text-page' : done ? 'bg-good text-page' : 'bg-band'
            }`}>{done ? <Check size={14} aria-hidden /> : i + 1}</span>
            <span className="min-w-0">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
