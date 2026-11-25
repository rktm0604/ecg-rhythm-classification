import './RadioCardGroup.css';

export interface RadioCardOption<T extends string> {
  value: T;
  title: string;
  description?: string;
  badge?: string;
  disabled?: boolean;
}

export interface RadioCardGroupProps<T extends string> {
  name: string;
  legend: string;
  options: RadioCardOption<T>[];
  value: T;
  onChange: (value: T) => void;
  columns?: 1 | 2;
  className?: string;
}

export function RadioCardGroup<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  columns = 2,
  className = '',
}: RadioCardGroupProps<T>) {
  return (
    <fieldset className={`radio-card-fieldset ${className}`}>
      <legend className="radio-card-legend">{legend}</legend>
      <div className={`radio-card-grid cols-${columns}`} role="radiogroup" aria-label={legend}>
        {options.map((opt) => {
          const isSelected = opt.value === value;
          return (
            <label
              key={opt.value}
              className={`radio-card ${isSelected ? 'is-selected' : ''} ${opt.disabled ? 'is-disabled' : ''}`}
            >
              <input
                type="radio"
                name={name}
                value={opt.value}
                checked={isSelected}
                disabled={opt.disabled}
                onChange={() => onChange(opt.value)}
                className="radio-card-input"
              />
              <div className="radio-card-header">
                <span className="radio-card-indicator" aria-hidden="true" />
                <span className="radio-card-title">{opt.title}</span>
                {opt.badge && <span className="radio-card-badge">{opt.badge}</span>}
              </div>
              {opt.description && (
                <p className="radio-card-desc">{opt.description}</p>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
