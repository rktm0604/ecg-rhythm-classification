import React, { useState, useId } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import './Accordion.css';

export interface AccordionProps {
  title: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const Accordion: React.FC<AccordionProps> = ({
  title,
  defaultOpen = false,
  children,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const contentId = useId();
  const headerId = useId();

  return (
    <div className={`shared-accordion ${isOpen ? 'is-open' : ''} ${className}`}>
      <button
        id={headerId}
        type="button"
        className="shared-accordion-trigger"
        aria-expanded={isOpen}
        aria-controls={contentId}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <span className="shared-accordion-title">{title}</span>
        <span className="shared-accordion-icon" aria-hidden="true">
          {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
        </span>
      </button>

      {isOpen && (
        <div
          id={contentId}
          role="region"
          aria-labelledby={headerId}
          className="shared-accordion-panel"
        >
          {children}
        </div>
      )}
    </div>
  );
};
