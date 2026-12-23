// API-Zugriff: Token, Anfragen, Erneuerung der Sitzung und Fehlerbehandlung (ES-Modul)
import { getToken } from './utils.js';
import { openModal } from './modals.js';
import { handleSessionExpired } from './auth.js';

// Basis-URL der API
export const API_BASE = 'https://api.pottanker.de';

// Access-Token liegt nur in der Browsersitzung und ist 15 Minuten gültig
export function setAccessToken(token) {
    localStorage.removeItem('token');
    sessionStorage.setItem('token', token);
}

export function clearAccessToken() {
    localStorage.removeItem('token');
    sessionStorage.removeItem('token');
}

// Gleichzeitige Erneuerungen werden zu einer einzigen Anfrage zusammengefasst.
// Sonst würde die zweite den bereits verbrauchten Token erneut senden und alle Sitzungen beenden.
let refreshPromise = null;

export function refreshAccessToken() {
    if (!refreshPromise) {
        refreshPromise = doRefresh().finally(() => {
            refreshPromise = null;
        });
    }
    return refreshPromise;
}

async function doRefresh() {
    try {
        const response = await fetch(`${API_BASE}/api/Auth/refresh`, {
            method: 'POST',
            credentials: 'include',
        });

        if (!response.ok) {
            clearAccessToken();
            return false;
        }

        const data = await response.json();
        setAccessToken(data.token);
        return true;
    } catch (error) {
        return false;
    }
}

function buildUrl(endpoint) {
    return endpoint.startsWith('/')
        ? `${API_BASE}${endpoint}`
        : `${API_BASE}/api/Schuldenbuch/${endpoint}`;
}

async function sendRequest(endpoint, method, body) {
    const options = {
        method: method,
        headers: {
            Authorization: `Bearer ${getToken()}`,
        },
    };

    if (body !== null && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
    }

    return fetch(buildUrl(endpoint), options);
}

export async function authorizedFetch(endpoint, method = 'GET', body = null) {
    if (!getToken()) {
        const restored = await refreshAccessToken();
        if (!restored) {
            openModal('AuthModal');
            throw new Error('Nicht authentifiziert');
        }
    }

    try {
        let response = await sendRequest(endpoint, method, body);

        // Access-Token abgelaufen: einmal erneuern und die Anfrage wiederholen
        if (response.status === 401) {
            const restored = await refreshAccessToken();
            if (!restored) {
                handleSessionExpired();
                const sessionError = new Error('Sitzung abgelaufen.');
                sessionError.sessionExpired = true;
                throw sessionError;
            }
            response = await sendRequest(endpoint, method, body);
        }

        if (response.status === 429) {
            const retryAfter = response.headers.get('Retry-After');
            const seconds = retryAfter ? parseInt(retryAfter, 10) : null;

            const message = seconds
                ? `Zu viele Anfragen. Bitte warte noch ${seconds} Sekunden.`
                : 'Zu viele Anfragen. Bitte warte kurz und versuch es erneut.';

            throw new Error(message);
        }

        if (!response.ok) {
            let errorMsg = `Fehler ${response.status}`;
            try {
                const errorData = await response.json();
                errorMsg = errorData.message || errorData.title || errorData.detail || errorMsg;
            } catch (e) {}
            throw new Error(errorMsg);
        }

        if (response.status === 204) return null;

        return await response.json();
    } catch (error) {
        console.error(`API Fehler bei ${method} ${endpoint}:`, error);
        throw error;
    }
}
