'use client';

import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';

// Keep the full paragraph in its original position, including links and inline prices.
export default function GridIntro({ children }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  return (
    <div className="flex min-h-tap items-center gap-2 text-note text-second md:mt-1 md:min-h-0">
      <p id={id} className={expanded ? '' : 'line-clamp-2 md:line-clamp-none'}>{children}</p>
      <Button kind="text" className="w-tap shrink-0 rounded-button bg-band md:hidden"
        aria-expanded={expanded} aria-controls={id} aria-label={expanded ? 'Show less' : 'Show more'}
        onClick={() => setExpanded(!expanded)}>
        <ChevronDown className={expanded ? 'rotate-180' : ''} aria-hidden="true" />
      </Button>
    </div>
  );
}
