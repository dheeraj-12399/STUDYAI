import { auth } from './firebase';

const DEFAULT_TIMEOUT_MS = 25_000;
const AI_TIMEOUT_MS = 95_000;

function getRequestTimeoutMs(url: string): number {
  if (
    url.includes('/analyze') ||
    url.includes('/generate') ||
    url.includes('/tutor/ask') ||
    url.includes('/exams/create') ||
    url.includes('/submit') ||
    url.includes('/evaluate-descriptive')
  ) {
    return AI_TIMEOUT_MS;
  }
  return DEFAULT_TIMEOUT_MS;
}

export async function getAuthToken(forceRefresh = false): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  return user.getIdToken(forceRefresh);
}

async function performRequest(
  url: string,
  options: RequestInit,
  forceRefreshToken: boolean
): Promise<Response> {
  const token = await getAuthToken(forceRefreshToken);
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  const timeoutMs = getRequestTimeoutMs(url);
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const externalSignal = options.signal;
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
    }
  }

  try {
    return await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'The request timed out while waiting for the server. Please try again.'
      );
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('You appear to be offline. Reconnect to the internet and retry.');
    }
    throw new Error('Network error while contacting StudyAI. Please try again.');
  } finally {
    clearTimeout(timer);
  }
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  let response = await performRequest(url, options, false);

  if (response.status === 401 && auth.currentUser) {
    try {
      response = await performRequest(url, options, true);
    } catch {
      throw new Error('Your session expired. Please sign in again.');
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const responseText = await response.text();

  if (!contentType.includes('application/json')) {
    throw new Error(
      response.status === 401
        ? 'Authentication required. Please sign in again.'
        : `Server returned an unexpected response (HTTP ${response.status}).`
    );
  }

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(responseText) as Record<string, unknown>;
  } catch {
    throw new Error('Server returned invalid JSON data.');
  }

  if (!response.ok) {
    const errMsg =
      (typeof data.detail === 'string' && data.detail) ||
      (typeof data.error === 'string' && data.error) ||
      (typeof data.message === 'string' && data.message) ||
      `Request failed (HTTP ${response.status}).`;
    throw new Error(errMsg);
  }

  return data as T;
}

