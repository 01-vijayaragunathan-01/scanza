'use client';

import hotToast, { type ToastOptions } from 'react-hot-toast';
import { getErrorMessage } from './api';

/**
 * The only way to notify the user (SCANZAA.md Rule 19). Thin wrapper over react-hot-toast so the
 * library can change without touching call sites, and so errors always get a readable message.
 */
export const toast = {
  success: (message: string, opts?: ToastOptions) => hotToast.success(message, opts),
  /** Accepts a string or any thrown value (ApiError, axios error, Error). */
  error: (messageOrError: unknown, opts?: ToastOptions) =>
    hotToast.error(
      typeof messageOrError === 'string' ? messageOrError : getErrorMessage(messageOrError),
      opts,
    ),
  /** Returns the toast id: pass it to success/error via `{ id }` to replace the spinner. */
  loading: (message: string, opts?: ToastOptions) => hotToast.loading(message, opts),
  info: (message: string, opts?: ToastOptions) => hotToast(message, opts),
  /** Spinner → success/error for a promise. `error` defaults to the API's error message. */
  promise: <T>(
    promise: Promise<T>,
    msgs: {
      loading: string;
      success: string | ((value: T) => string);
      error?: string | ((err: unknown) => string);
    },
    opts?: ToastOptions,
  ) =>
    hotToast.promise(
      promise,
      {
        loading: msgs.loading,
        success: msgs.success,
        error: msgs.error ?? ((err: unknown) => getErrorMessage(err)),
      },
      opts,
    ),
  dismiss: (id?: string) => hotToast.dismiss(id),
};
