import { useEffect, useId, useRef } from 'react';
import type { WordTheme } from '../engine/types';

export interface SettingsPopoverProps {
  readonly wordTheme: WordTheme;
  readonly isOpen: boolean;
  readonly onToggleOpen: () => void;
  readonly onClose: () => void;
  readonly onChangeWordTheme: (theme: WordTheme) => void;
}

export function SettingsPopover({
  wordTheme,
  isOpen,
  onToggleOpen,
  onClose,
  onChangeWordTheme
}: SettingsPopoverProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const dialogId = useId();
  const titleId = useId();
  const switchLabelId = useId();
  const switchDescId = useId();

  const isNoel = wordTheme === 'noel';

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleOutsideMouseDown = (event: MouseEvent) => {
      const target = event.target;
      if (
        wrapperRef.current !== null &&
        target instanceof Node &&
        !wrapperRef.current.contains(target)
      ) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown);
    };
  }, [isOpen, onClose]);

  return (
    <>
      {isOpen && (
        <div
          className="settings-backdrop"
          data-testid="settings-backdrop"
          aria-hidden="true"
          onClick={onClose}
        />
      )}

      <div ref={wrapperRef} className="stage-settings-anchor">
        <div className="stage-settings-controls">
          <button
            type="button"
            className={`stage-settings-btn${isOpen ? ' stage-settings-btn--open' : ''}${isNoel ? ' stage-settings-btn--themed' : ''}`}
            data-testid="settings-toggle"
            aria-label="Game settings"
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            aria-controls={dialogId}
            title="Settings"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleOpen();
            }}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle
                cx="12"
                cy="12"
                r="3.2"
                stroke="currentColor"
                strokeWidth="1.9"
              />
              <path
                d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 .92-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 .92 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51.92H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51.92z"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          {isNoel && (
            <button
              type="button"
              className="theme-indicator-pill"
              data-testid="noel-theme-badge"
              aria-label="Christmas / Noel words filter active. Open settings"
              title="Christmas / Noel Words Only active"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleOpen();
              }}
            >
              <span className="theme-indicator-dot" aria-hidden="true" />
              <span className="theme-indicator-label">Noel</span>
            </button>
          )}
        </div>

        {isOpen && (
          <div
            id={dialogId}
            className="settings-popover"
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            data-testid="settings-popover"
          >
            <div className="settings-popover-header">
              <h2 id={titleId} className="settings-popover-title">
                Settings
              </h2>
              <button
                type="button"
                className="settings-close-btn"
                data-testid="settings-close"
                aria-label="Close settings"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onClose();
                }}
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path
                    d="M3 3l8 8M11 3l-8 8"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <div className="settings-option-row">
              <div className="settings-option-copy">
                <span id={switchLabelId} className="settings-option-label">
                  Christmas / Noel Words Only
                </span>
                <p id={switchDescId} className="settings-option-help">
                  Limits secret answers to Christmas &amp; winter-holiday words. Wordle still accepts normal English guesses.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={isNoel}
                aria-labelledby={switchLabelId}
                aria-describedby={switchDescId}
                data-testid="noel-theme-switch"
                className={`settings-switch${isNoel ? ' settings-switch--checked' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onChangeWordTheme(isNoel ? 'all' : 'noel');
                }}
              >
                <span className="settings-switch-thumb" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
