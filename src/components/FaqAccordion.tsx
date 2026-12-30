'use client';

import { useId, useState } from 'react';
import { Plus } from 'lucide-react';

export interface FaqItem {
  q: string;
  a: string;
}

/**
 * Аккордеон «Частые вопросы» в духе индустриального референса:
 * строка вопроса + оранжевая квадратная кнопка с плюсом, который
 * поворачивается в крестик при раскрытии.
 */
export function FaqAccordion({ items, defaultOpen = 0 }: { items: FaqItem[]; defaultOpen?: number | null }) {
  const [open, setOpen] = useState<number | null>(defaultOpen);
  const baseId = useId();

  return (
    <div className="faq">
      {items.map((item, i) => {
        const expanded = open === i;
        const btnId = `${baseId}-q-${i}`;
        const panelId = `${baseId}-a-${i}`;
        return (
          <div key={item.q} className={`faq-item${expanded ? ' faq-item--open' : ''}`}>
            <h3 className="faq-item__heading">
              <button
                type="button"
                id={btnId}
                className="faq-item__q"
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => setOpen(expanded ? null : i)}
              >
                <span>{item.q}</span>
                <span className="faq-item__toggle" aria-hidden="true">
                  <Plus size={20} strokeWidth={2.2} />
                </span>
              </button>
            </h3>
            <div id={panelId} role="region" aria-labelledby={btnId} className="faq-item__panel" hidden={!expanded}>
              <p>{item.a}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
