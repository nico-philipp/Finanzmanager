// API-Zugriff: Token, Anfragen und Fehlerbehandlung (ES-Modul)
import { getToken } from './utils.js';
import { openModal } from './modals.js';
import { handleSessionExpired } from './auth.js';

// Basis-URL der API
export const API_BASE = 'https://api.pottanker.de';

export async function authorizedFetch(endpoint, method = 'GET', body = null) {
    const token = getToken();

    if (!token) {
        console.warn('Kein Token gefunden - Weiterleitung zum Login');
        openModal('AuthModal');
        return Promise.reject(new Error('Nicht authentifiziert'));
    }

    const options = {
        method: method,
        headers: {
            Authorization: `Bearer ${token}`,
        },
    };

    if (body !== null && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
    }

    try {
        const url = endpoint.startsWith('/')
            ? `${API_BASE}${endpoint}`
            : `${API_BASE}/api/Schuldenbuch/${endpoint}`;
        const response = await fetch(url, options);

        if (response.status === 429) {
            const retryAfter = response.headers.get('Retry-After');
            const seconds = retryAfter ? parseInt(retryAfter, 10) : null;

            const message = seconds
                ? `Zu viele Anfragen. Bitte warte noch ${seconds} Sekunden.`
                : 'Zu viele Anfragen. Bitte warte kurz und versuch es erneut.';

            throw new Error(message);
        }

        if (response.status === 401) {
            handleSessionExpired();
            const sessionError = new Error('Sitzung abgelaufen.');
            sessionError.sessionExpired = true;
            throw sessionError;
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
