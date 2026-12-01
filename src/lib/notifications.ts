import { toast, type Id, type TypeOptions } from 'react-toastify';

const messageFor = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';
const duration = (type: TypeOptions) => type === 'error' || type === 'warning' ? 8000 : 5000;

function show(message: string, type: TypeOptions) {
  return toast(message, {
    type, toastId: `${type}:${message}`, autoClose: duration(type),
    role: type === 'error' || type === 'warning' ? 'alert' : 'status',
  });
}

/** One notification policy for every page, dialog and async operation. */
export const notify = {
  success: (message: string) => show(message, 'success'),
  info: (message: string) => show(message, 'info'),
  warning: (message: string) => show(message, 'warning'),
  error: (error: unknown) => show(typeof error === 'string' ? error : messageFor(error), 'error'),
  dismiss: (id?: Id) => toast.dismiss(id),
  async track<T>(task: () => Promise<T>, options: {
    pending?: string; success?: string; loading?: boolean;
  } = {}): Promise<T> {
    let id: Id | undefined;
    // Quick local writes do not flash a loader. Dialogs already show the shared inline loader.
    const timer = options.loading === false ? undefined : window.setTimeout(() => {
      id = toast.loading(options.pending ?? 'Updating your space…', {
        role: 'status', closeButton: false, closeOnClick: false,
      });
    }, 600);
    try {
      const result = await task();
      if (id !== undefined) {
        if (options.success) toast.update(id, {
          render: options.success, type: 'success', isLoading: false, autoClose: duration('success'),
          closeButton: null, closeOnClick: false, role: 'status',
        });
        else toast.dismiss(id);
      } else if (options.success) notify.success(options.success);
      return result;
    } catch (error) {
      if (id !== undefined) toast.update(id, {
        render: messageFor(error), type: 'error', isLoading: false, autoClose: duration('error'),
        closeButton: null, closeOnClick: false, role: 'alert',
      });
      else notify.error(error);
      throw error;
    } finally {
      window.clearTimeout(timer);
    }
  },
};
