/**
 * The app is free. Ko-fi is the only monetisation — a link out to a third
 * party, not a payment flow the app itself runs. Configurable so a fork can
 * point somewhere else.
 */
export const KOFI_HANDLE = import.meta.env.VITE_KOFI_HANDLE ?? 'sunspotter';
export const KOFI_URL = `https://ko-fi.com/${KOFI_HANDLE}`;
