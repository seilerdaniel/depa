'use client';

import { FocusTimer } from '../FocusTimer';

export function HomeFocusRow() {
  return (
    <section aria-label="Enfoque del día" className="mb-4">
      <FocusTimer variant="compact" className="w-full" />
    </section>
  );
}
