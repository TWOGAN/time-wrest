'use client';

export function CookieSettingsButton() {
  return (
    <button
      type="button"
      className="link-like"
      onClick={() => window.dispatchEvent(new Event('tv:open-cookie-settings'))}
    >
      Настройки cookie
    </button>
  );
}
