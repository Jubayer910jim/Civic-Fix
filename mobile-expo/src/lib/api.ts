import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";

// In Expo Go / a development build, use the same LAN host serving the JS
// bundle. This avoids keeping a stale DHCP address in .env.local.
const expoHost = Constants.expoConfig?.hostUri?.split(":")[0];
const developmentApiUrl = expoHost ? `http://${expoHost}:3000` : undefined;
export const API_BASE_URL = (
  (__DEV__ && developmentApiUrl) ||
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  "http://10.0.2.2:3000"
).replace(/\/+$/, "");
const TOKEN_KEY = "civic-fix-mobile-token";
let tokenCache: string | null = null;

export async function saveToken(token: string) {
  tokenCache = token;
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function readToken() {
  if (tokenCache) return tokenCache;
  tokenCache = await SecureStore.getItemAsync(TOKEN_KEY);
  return tokenCache;
}

export async function clearToken() {
  tokenCache = null;
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  formData?: FormData;
  registrationToken?: string;
};

export async function api<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = await readToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Civic-Client": "android"
  };
  let body: BodyInit | undefined;

  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.registrationToken) headers["X-Civic-Registration-Token"] = options.registrationToken;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method || (body ? "POST" : "GET"),
      headers,
      body,
      credentials: "include"
    });
  } catch {
    throw new Error(`Can't reach Civic Fix at ${API_BASE_URL}. Check that the server is running and the app URL is correct.`);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    if (response.status === 401) throw new Error(data.message || "Your session expired. Please sign in again.");
    const message = data.message || `Request failed (${response.status}).`;
    const diagnostic = __DEV__ && typeof data.details === "string" ? `\n${data.details}` : "";
    throw new Error(`${message}${diagnostic}`);
  }
  return data as T;
}

export function absoluteUrl(path?: string | null) {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}
