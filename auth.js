// Authentifizierung: Login, Registrierung, Passwort, E-Mail, Logout, Sitzung (ES-Modul)
import { getToken } from './utils.js';
import { openModal, closeModal, hideSessionToast } from './modals.js';
import { openDashboard } from './navigation.js';
import { loadPersonsFromDB, resetSchuldenState } from './schulden.js';
import { loadFinancesFromDB } from './finanzen.js';
import { API_BASE, setAccessToken, clearAccessToken, refreshAccessToken } from './api.js';

let currentUserId = null;
let rateLimitInterval = null; // Globale Variable für das Rate-Limit-Intervall
let authMode = 'login';
let pendingToken = null; // eingeschränktes Token nach Login mit Einmal-Passwort (nur im Speicher)
let pendingOldPassword = null; // das verwendete Einmal-Passwort

// Gemeinsame Header für geschützte Aufrufe
function authHeaders() {
    return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`,
    };
}

// Token weg, Login-Fenster mit Hinweis öffnen
export function handleSessionExpired() {
    localStorage.removeItem('token');
    sessionStorage.removeItem('token');
    clearUserViews();
    updateCurrentUser();

    const toast = document.getElementById('session-toast');
    toast.textContent = 'Sitzung abgelaufen. Bitte melde dich erneut an.';
    toast.classList.remove('hidden');

    openModal('AuthModal');
}

// Benutzername aus dem JWT lesen (Claim: Name)
export function getUsernameFromToken() {
    const token = getToken();
    if (!token) return null;

    try {
        const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const payload = JSON.parse(atob(base64));
        return (
            payload.unique_name ||
            payload.name ||
            payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] ||
            null
        );
    } catch (e) {
        return null;
    }
}

export function updateCurrentUser() {
    const label = document.getElementById('current-user');
    const name = getUsernameFromToken();

    label.textContent = name ? `Eingeloggt als ${name}` : '';
    label.classList.toggle('hidden', !name);
}

// Alle Daten des aktuellen Users aus der Anzeige entfernen
export function clearUserViews() {
    resetSchuldenState();
    document.getElementById('Schulden-Container').innerHTML = '';
    document.getElementById('Personen-Schulden-Container').innerHTML = '';
    document.getElementById('Finanzen-Container').innerHTML = '';
    openDashboard(); // immer auf die Startseite, egal wo man sich ausgeloggt hat
}

export function showLogoutToast() {
    const toast = document.getElementById('logout-toast');
    toast.classList.remove('hidden', 'fade-out');

    setTimeout(() => {
        toast.classList.add('fade-out');
        setTimeout(() => toast.classList.add('hidden'), 400);
    }, 2000);
}

export function showRateLimitCountdown(seconds) {
    const toast = document.getElementById('rate-limit-toast');
    const submitBtn = document.getElementById('authSubmitBtn');
    let remaining = seconds;

    if (rateLimitInterval) {
        clearInterval(rateLimitInterval);
    }

    const updateText = () => {
        toast.textContent = `Zu viele Anfragen. Bitte warte noch ${remaining} Sekunden.`;
    };

    toast.classList.remove('hidden');
    submitBtn.disabled = true;
    updateText();

    rateLimitInterval = setInterval(() => {
        remaining--;
        if (remaining <= 0) {
            clearInterval(rateLimitInterval);
            toast.classList.add('hidden');
            submitBtn.disabled = false;
        } else {
            updateText();
        }
    }, 1000);
}

export async function login() {
    const username = document.getElementById('authUsername').value;
    const password = document.getElementById('authPassword').value;
    const rememberMe = document.getElementById('authRememberMe').checked;

    try {
        const response = await fetch(`${API_BASE}/api/Auth/login`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password, rememberMe }),
        });

        if (response.ok) {
            const data = await response.json();

            if (data.mustChangePassword) {
                pendingToken = data.token;
                pendingOldPassword = password;
                document.getElementById('authPassword').value = '';
                closeModal('AuthModal');
                openModal('ForcePasswordModal');
                return;
            }

            setAccessToken(data.token);

            clearUserViews();
            updateCurrentUser();

            if (!document.getElementById('SchuldenSection').classList.contains('hidden')) {
                loadPersonsFromDB();
            }

            hideSessionToast();

            closeModal('AuthModal');
            document.getElementById('authUsername').value = '';
            document.getElementById('authPassword').value = '';
        } else if (response.status === 429) {
    const data = await response.json().catch(() => ({}));

    // Kontosperre: Meldung als Hinweis zeigen, kein Sekunden-Countdown
    if (data.locked) {
        alert(data.message);
        return;
    }

    const retryAfter = response.headers.get('Retry-After');
    const seconds = retryAfter ? parseInt(retryAfter, 10) : 60;
    showRateLimitCountdown(seconds);

        } else {
            const errorText = await response.text();
            let errorData;
            try {
                errorData = JSON.parse(errorText);
            } catch (e) {
                errorData = { message: errorText || `HTTP Fehler ${response.status}` };
            }
            const errorMsg =
                errorData.detail || errorData.message || `HTTP Fehler ${response.status}`;
            alert(`Fehler: ${errorMsg}`);
        }
    } catch (error) {
        alert(`Fehler: ${error}`);
    }
}

export async function register() {
    const username = document.getElementById('authUsername').value;
    const password = document.getElementById('authPassword').value;
    const email = document.getElementById('authEmail').value;
    const consentAccepted = document.getElementById('authConsent').checked;
    const rememberMe = document.getElementById('authRememberMe').checked;

    if (!email.trim()) {
        alert('Bitte gib eine E-Mail-Adresse an.');
        return;
    }

    if (!consentAccepted) {
        alert('Bitte stimme der Datenschutzerklärung zu.');
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/api/Auth/register`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password, email, consentAccepted, rememberMe }),
        });

        const responseText = await response.text();
        let data;
        try {
            data = JSON.parse(responseText);
        } catch (e) {
            data = { message: responseText };
        }

        if (!response.ok) {
            const errorMsg =
                data.message || data.detail || data.title || `HTTP Fehler ${response.status}`;
            alert('Fehler: ' + errorMsg);
            return;
        }

        currentUserId = data.id;
        setAccessToken(data.token);

        clearUserViews();
        updateCurrentUser();
        if (!document.getElementById('SchuldenSection').classList.contains('hidden')) {
            loadPersonsFromDB();
        }
        hideSessionToast();
        closeModal('AuthModal');
        document.getElementById('authUsername').value = '';
        document.getElementById('authPassword').value = '';
        document.getElementById('authEmail').value = '';
        document.getElementById('authConsent').checked = false;
    } catch (error) {
        alert('Netzwerk-Fehler: ' + error.message);
    }
}

// Beim Start: Sitzung über das Refresh-Cookie wiederherstellen, sonst Login-Fenster
export async function start() {
    const restored = await refreshAccessToken();
    updateCurrentUser();

    if (!restored) {
        openModal('AuthModal');
        return;
    }

    loadFinancesFromDB();
}

export async function logout() {
    document.getElementById('dropdownMenu').classList.remove('open');

    try {
        await fetch(`${API_BASE}/api/Auth/logout`, {
            method: 'POST',
            credentials: 'include',
        });
    } catch (error) {
        // Netzwerkfehler: lokal trotzdem abmelden
    }

    clearAccessToken();
    clearUserViews();
    updateCurrentUser();
    openModal('AuthModal');
    showLogoutToast();
}

export async function changePassword(event) {
    event.preventDefault();

    const currentPassword = document.getElementById('cp-current').value;
    const newPassword = document.getElementById('cp-new').value;
    const repeatPassword = document.getElementById('cp-repeat').value;

    if (newPassword !== repeatPassword) {
        alert('Die neuen Passwörter stimmen nicht überein.');
        return;
    }

    if (newPassword === currentPassword) {
        alert('Das neue Passwort muss sich vom alten unterscheiden.');
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/api/Auth/change-password`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ currentPassword, newPassword }),
        });

        const responseText = await response.text();
        let data;
        try {
            data = JSON.parse(responseText);
        } catch (e) {
            data = { message: responseText };
        }

        if (!response.ok) {
            const errorMsg = data.message || data.title || `HTTP Fehler ${response.status}`;
            alert('Fehler: ' + errorMsg);
            return;
        }

        closeModal('SettingsModal');
        document.getElementById('change-password-form').reset();
        alert('Passwort wurde geändert. Bitte melde dich mit dem neuen Passwort erneut an.');
        logout();
    } catch (error) {
        alert('Netzwerk-Fehler: ' + error.message);
    }
}

// Aktuell hinterlegte E-Mail im Konto-Tab anzeigen
export async function loadAccountEmail() {
    const label = document.getElementById('account-email-current');
    label.textContent = 'Lade...';

    try {
        const response = await fetch(`${API_BASE}/api/Auth/email`, { headers: authHeaders() });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();
        label.textContent = data.email
            ? `Hinterlegt: ${data.email}`
            : 'Noch keine E-Mail-Adresse hinterlegt. Bitte eintragen, damit ein Passwort-Reset möglich ist.';
    } catch (error) {
        label.textContent = 'E-Mail konnte nicht geladen werden.';
    }
}

// E-Mail ändern (verlangt das aktuelle Passwort)
export async function changeEmail(event) {
    event.preventDefault();

    const newEmail = document.getElementById('ce-new').value;
    const currentPassword = document.getElementById('ce-password').value;
    const errorEl = document.getElementById('account-error');
    errorEl.classList.add('hidden');

    try {
        const response = await fetch(`${API_BASE}/api/Auth/change-email`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ currentPassword, newEmail }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            errorEl.textContent = data.message || `HTTP Fehler ${response.status}`;
            errorEl.classList.remove('hidden');
            return;
        }

        document.getElementById('change-email-form').reset();
        alert(data.message);
        loadAccountEmail();
    } catch (error) {
        errorEl.textContent = 'Netzwerk-Fehler: ' + error.message;
        errorEl.classList.remove('hidden');
    }
}

export function toggleAuthMode(event) {
    event.preventDefault();
    authMode = authMode === 'login' ? 'register' : 'login';

    document.getElementById('authSubmitBtn').textContent =
        authMode === 'login' ? 'Login' : 'Registrieren';
    document.getElementById('authToggleText').innerHTML =
        authMode === 'login'
            ? 'Noch kein Konto? <a href="#" onclick="toggleAuthMode(event)">Jetzt registrieren</a>'
            : 'Bereits registriert? <a href="#" onclick="toggleAuthMode(event)">Zum Login</a>';

    document.getElementById('emailRow').classList.toggle('hidden', authMode === 'login');
    document.getElementById('consentRow').classList.toggle('hidden', authMode === 'login');
    document.getElementById('forgotRow').classList.toggle('hidden', authMode === 'register');
}

export function handleAuthSubmit(event) {
    event.preventDefault();
    if (authMode === 'login') {
        login();
    } else {
        register();
    }
}

// Passwort-vergessen-Dialog öffnen
export function openForgotPassword(event) {
    event.preventDefault();
    closeModal('AuthModal');
    document.getElementById('forgot-message').classList.add('hidden');
    openModal('ForgotPasswordModal');
}

export function closeForgotPassword() {
    closeModal('ForgotPasswordModal');
    openModal('AuthModal');
}

// Anfrage an das Backend. Danach zurück zur Login-Maske, Button bleibt während der Anfrage gesperrt.
export async function sendForgotPassword(event) {
    event.preventDefault();

    const form = event.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    const username = document.getElementById('forgot-username').value;
    const email = document.getElementById('forgot-email').value;

    submitBtn.disabled = true;

    try {
        const response = await fetch(`${API_BASE}/api/Auth/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email }),
        });

        const data = await response.json().catch(() => ({}));
        alert(
            response.status === 429
                ? 'Zu viele Anfragen. Bitte warte einen Moment.'
                : data.message || 'Anfrage gesendet.'
        );

        form.reset();
        closeModal('ForgotPasswordModal');
        openModal('AuthModal');
    } catch (error) {
        alert('Netzwerk-Fehler: ' + error.message);
    } finally {
        submitBtn.disabled = false;
    }
}

// Pflicht-Passwortänderung nach Login mit Einmal-Passwort
export async function forcePasswordChange(event) {
    event.preventDefault();

    const newPassword = document.getElementById('fp-new').value;
    const repeatPassword = document.getElementById('fp-repeat').value;
    const errorEl = document.getElementById('force-password-error');
    errorEl.classList.add('hidden');

    const showError = (text) => {
        errorEl.textContent = text;
        errorEl.classList.remove('hidden');
    };

    if (newPassword !== repeatPassword) return showError('Die Passwörter stimmen nicht überein.');
    if (newPassword.length < 12)
        return showError('Das Passwort muss mindestens 12 Zeichen lang sein.');
    if (newPassword === pendingOldPassword)
        return showError('Das neue Passwort muss sich vom Einmal-Passwort unterscheiden.');

    if (!pendingToken) {
        alert('Sitzung abgelaufen. Bitte melde dich erneut an.');
        closeModal('ForcePasswordModal');
        openModal('AuthModal');
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/api/Auth/change-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${pendingToken}`,
            },
            body: JSON.stringify({ currentPassword: pendingOldPassword, newPassword }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            return showError(data.message || `HTTP Fehler ${response.status}`);
        }

        pendingToken = null;
        pendingOldPassword = null;
        document.getElementById('force-password-form').reset();
        closeModal('ForcePasswordModal');
        alert('Neues Passwort gesetzt. Bitte melde dich jetzt mit dem neuen Passwort an.');
        openModal('AuthModal');
    } catch (error) {
        showError('Netzwerk-Fehler: ' + error.message);
    }
}

// Bestätigungsdialog öffnen, Passwortfeld leeren
export function openDeleteAccount() {
    document.getElementById('delete-account-password').value = '';
    document.getElementById('delete-account-error').classList.add('hidden');
    openModal('ConfirmDeleteAccountModal');
}

// Konto löschen. Bei Erfolg wird ausgeloggt und das Login-Fenster erscheint.
export async function deleteAccount(event) {
    event.preventDefault();

    const currentPassword = document.getElementById('delete-account-password').value;
    const errorEl = document.getElementById('delete-account-error');
    errorEl.classList.add('hidden');

    try {
        const response = await fetch(`${API_BASE}/api/Auth/delete-account`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({ currentPassword }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            errorEl.textContent = data.message || `HTTP Fehler ${response.status}`;
            errorEl.classList.remove('hidden');
            return;
        }

        closeModal('ConfirmDeleteAccountModal');
        closeModal('SettingsModal');
        alert(data.message);
        logout();
    } catch (error) {
        errorEl.textContent = 'Netzwerk-Fehler: ' + error.message;
        errorEl.classList.remove('hidden');
    }
}
