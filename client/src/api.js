export const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
let reauthenticationHandler;
let pendingConfirmation;
export function setReauthenticationHandler(handler) { reauthenticationHandler = handler; }

export async function api(path, options = {}) {
  const isForm = options.body instanceof FormData;
  let response;
  try {
    response = await fetch(`${apiBase}/api${path}`, {
      credentials: 'include',
      ...options,
      headers: { ...(options.body && !isForm ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
      body: options.body && !isForm ? JSON.stringify(options.body) : options.body,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Cannot reach ExamPrep. Check that the backend and database are running.');
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (response.status === 428 && path.startsWith('/admin/') && !options.confirmationRetried && reauthenticationHandler) {
    if (!pendingConfirmation) pendingConfirmation = reauthenticationHandler().finally(() => { pendingConfirmation = null; });
    await pendingConfirmation;
    return api(path, { ...options, confirmationRetried: true });
  }
  if (!response.ok) throw new Error(data?.message || `Request failed (${response.status}). Please try again.`);
  if (!data) throw new Error('The API returned an unexpected response. Check the backend configuration.');
  return data;
}

export const fileUrl = (id, download = false) => `${apiBase}/api/resources/${id}/file${download ? '?download=1' : ''}`;
