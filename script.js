const API_BASE = 'https://api.pottanker.de';
const API_TEST = 'https://dev.pottanker.de';

let currentUserId = null;
let rateLimitInterval = null; // Globale Variable für das Rate-Limit-Intervall

document.addEventListener('DOMContentLoaded', () => {
    const token = getToken(); // Nutzt die neue Hilfsfunktion
    if (!token) {
        openModal('AuthModal');
    } else {
        loadFinancesFromDB();
    }
});

document.getElementById('menuToggle').addEventListener('click', () => {
    document.getElementById('dropdownMenu').classList.toggle('open');
});

document.addEventListener('click', (event) => {
    const menuWrapper = document.querySelector('.menu-wrapper');
    if (!menuWrapper.contains(event.target)) {
        document.getElementById('dropdownMenu').classList.remove('open');
    }
});

//#region Hilfsfunktionen
/* ==========================================================================
   0. HILFSFUNKTIONEN
   ========================================================================== */
// Hilfsfunktion: Blendet alle Sektionen aus
function hideAllSections() {
    document.getElementById('SchuldenSection').classList.add('hidden');
    document.getElementById('SchuldenDetailSection').classList.add('hidden');
    document.getElementById('FinanzSection').classList.add('hidden');

    const mainDashboard = document.querySelector('body > .app-container:not([id])');
    const mainSubtitle = document.querySelector('.subtitle');

    if (mainDashboard) mainDashboard.classList.add('hidden');
    if (mainSubtitle) mainSubtitle.classList.add('hidden');
}

// Hilfsfunktion: Vereinfacht den API Aufruf
async function authorizedFetch(endpoint, method = 'GET', body = null) {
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
        const response = await fetch(`${API_BASE}/api/Schuldenbuch/${endpoint}`, options);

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

//#endregion

//#region Navigation
/* ==========================================================================
   1. NAVIGATION (ANSICHTEN UMSCHALTEN)
   ========================================================================== */

// Ebene 1: Zurück zum Dashboard
function openDashboard() {
    hideAllSections();

    const mainDashboard = document.querySelector('body > .app-container:not([id])');
    const mainSubtitle = document.querySelector('.subtitle');

    if (mainDashboard) mainDashboard.classList.remove('hidden');
    if (mainSubtitle) mainSubtitle.classList.remove('hidden');
}

// Ebene 2a: Schulden-Personenübersicht öffnen
function openDebts() {
    hideAllSections();
    document.getElementById('SchuldenSection').classList.remove('hidden');
    loadPersonsFromDB();
}

// Ebene 2b: Eigene Finanzen / Raten öffnen
function openFinances() {
    hideAllSections();
    document.getElementById('FinanzSection').classList.remove('hidden');
    loadFinancesFromDB();
}

//#endregion

/* ==========================================================================
   2. DYNAMISCHES LADEN & DB-SCHNITTSTELLEN
   ========================================================================== */
//#region Dynamisches Personen laden
// Läuft beim Klick auf "Schuldenbuch"

//#endregion

//#region Dynamisches Laden der Schulden einer Person
// Ebene 3: Läuft beim Klick auf eine Personenkachel

//#endregion

//#region Finanzen
// Läuft beim Klick auf "Finanzen"
function loadFinancesFromDB() {
    console.log('DB-Aufruf: Lade eigene Finanzen & Raten...');
    const container = document.getElementById('Finanzen-Container');

    container.innerHTML = `
        <div class="app">
            <h3>Fitnessstudio</h3>
            <div class="amount">29,90 €</div>
            <div class="details">Monatlich (1. des Monats)</div>
        </div>
    `;
}
//#endregion

//#region MODAL-FUNKTIONEN

// Token weg, Login-Fenster mit Hinweis öffnen
function handleSessionExpired() {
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
function getUsernameFromToken() {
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

function updateCurrentUser() {
    const label = document.getElementById('current-user');
    const name = getUsernameFromToken();

    label.textContent = name ? `Eingeloggt als ${name}` : '';
    label.classList.toggle('hidden', !name);
}

// Alle Daten des aktuellen Users aus der Anzeige entfernen
function clearUserViews() {
    cachedPersons = [];
    currentPersonId = null;
    document.getElementById('Schulden-Container').innerHTML = '';
    document.getElementById('Personen-Schulden-Container').innerHTML = '';
    document.getElementById('Finanzen-Container').innerHTML = '';
}

function hideSessionToast() {
    document.getElementById('session-toast').classList.add('hidden');
}

function showFormError(elementId, error) {
    if (error.sessionExpired) return; // Login-Fenster übernimmt die Meldung

    const el = document.getElementById(elementId);
    el.textContent = error.message;
    el.classList.remove('hidden');
}

function clearFormError(elementId) {
    const el = document.getElementById(elementId);
    el.textContent = '';
    el.classList.add('hidden');
}

function clearAllFormErrors() {
    document.querySelectorAll('.form-error').forEach((el) => {
        el.textContent = '';
        el.classList.add('hidden');
    });
}

function showLogoutToast() {
    const toast = document.getElementById('logout-toast');
    toast.classList.remove('hidden', 'fade-out');

    setTimeout(() => {
        toast.classList.add('fade-out');
        setTimeout(() => toast.classList.add('hidden'), 400);
    }, 2000);
}

function showRateLimitCountdown(seconds) {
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

function openModal(modalId) {
    clearAllFormErrors();
    document.getElementById(modalId).classList.remove('hidden');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.add('hidden');
}

//#endregion

//#region Delete Person Modal öffnen
//#endregion

//#region Delete Debt Modal öffnen
//#endregion

//#region Update Debt Modal öffnen

//#endregion

//#region PERSONEN-HINZUFÜGEN
//#endregion

//#region SCHULD-HINZUFÜGEN
//#endregion

//#region SCHULD LÖSCHEN

//#endregion

//#region PERSON LÖSCHEN

//#endregion

//#region SCHULD AKTUALISIEREN
//#endregion

//#region Authentifizieren
async function login() {
    const username = document.getElementById('authUsername').value;
    const password = document.getElementById('authPassword').value;

    try {
        const response = await fetch(`${API_BASE}/api/Auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
        });

        if (response.ok) {
            const data = await response.json(); // <-- WICHTIG
            const rememberMe = document.getElementById('authRememberMe').checked;
            if (rememberMe) {
                localStorage.setItem('token', data.token);
            } else {
                sessionStorage.setItem('token', data.token);
            }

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
            const retryAfter = response.headers.get('Retry-After');
            const seconds = retryAfter ? parseInt(retryAfter, 10) : 60;
            showRateLimitCountdown(seconds);
        } else {
            // Fehlerbehandlung, falls Server-Antwort nicht OK (z.B. 401 Unauthorized)
            const errorText = await response.text();
            let errorData;
            try {
                errorData = JSON.parse(errorText);
            } catch (e) {
                errorData = { message: errorText || `HTTP Fehler ${response.status}` };
            }
            const errorMsg = errorData.detail || errorData.message || `HTTP Fehler ${response.status}`;
            alert(`Fehler: ${errorMsg}`);
        }
    } catch (error) {
        // Netzwerk- oder sonstige Laufzeitfehler abfangen
        alert(`Fehler: ${error}`);
    }
}

async function register() {
    const username = document.getElementById('authUsername').value;
    const password = document.getElementById('authPassword').value;

    try {
        const response = await fetch(`${API_BASE}/api/Auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
        });

        // 1. Hole den Text ODER das JSON einmalig aus der Antwort
        // Wir lesen den Body hier als Text, damit wir ihn sicher parsen können
        const responseText = await response.text();
        let data;
        try {
            data = JSON.parse(responseText);
        } catch (e) {
            data = { message: responseText };
        }

        if (!response.ok) {
            // Fehlermeldung anzeigen
            const errorMsg =
                data.detail || data.title || data.message || `HTTP Fehler ${response.status}`;
            alert('Fehler: ' + errorMsg);
        } else {
            // Erfolg
            currentUserId = data.id;
            const rememberMe = document.getElementById('authRememberMe').checked;
            if (rememberMe) {
                localStorage.setItem('token', data.token);
            } else {
                sessionStorage.setItem('token', data.token);
            }

            console.log('Token gespeichert');
            clearUserViews();
            updateCurrentUser();
            if (!document.getElementById('SchuldenSection').classList.contains('hidden')) {
                loadPersonsFromDB();
            }
            hideSessionToast();
            closeModal('AuthModal');
            document.getElementById('authUsername').value = '';
            document.getElementById('authPassword').value = '';
        }
    } catch (error) {
        alert('Netzwerk-Fehler: ' + error.message);
    }
}

//#region PASSWORT ÄNDERN
function openSettings() {
    document.getElementById('dropdownMenu').classList.remove('open');

    // Felder leeren, damit kein Browser-Autofill alte Werte hineinschreibt
    document.getElementById('change-password-form').reset();
    document.getElementById('cp-current').value = '';
    document.getElementById('cp-new').value = '';
    document.getElementById('cp-repeat').value = '';

    showSettingsPanel('panel-password', document.querySelector('.settings-nav-item'));
    openModal('SettingsModal');
}

function showSettingsPanel(panelId, navButton) {
    document.querySelectorAll('.settings-panel').forEach((panel) => panel.classList.add('hidden'));
    document.querySelectorAll('.settings-nav-item').forEach((btn) => btn.classList.remove('active'));

    document.getElementById(panelId).classList.remove('hidden');
    if (navButton) navButton.classList.add('active');

    if (panelId === 'panel-export') renderExportOptions();
}

async function changePassword(event) {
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
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${getToken()}`,
            },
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
//#endregion

function logout() {
    document.getElementById('dropdownMenu').classList.remove('open');
    localStorage.removeItem('token');
    sessionStorage.removeItem('token');
    clearUserViews();
    updateCurrentUser();

    start();
    showLogoutToast();
}

function start() {
    updateCurrentUser();
    const token = localStorage.getItem('token');
    if (!token) {
        openModal('AuthModal');
    } else {
        loadFinancesFromDB();
    }
}

let authMode = 'login';

function toggleAuthMode(event) {
    event.preventDefault();
    authMode = authMode === 'login' ? 'register' : 'login';

    document.getElementById('authSubmitBtn').textContent =
        authMode === 'login' ? 'Login' : 'Registrieren';
    document.getElementById('authToggleText').innerHTML =
        authMode === 'login'
            ? 'Noch kein Konto? <a href="#" onclick="toggleAuthMode(event)">Jetzt registrieren</a>'
            : 'Bereits registriert? <a href="#" onclick="toggleAuthMode(event)">Zum Login</a>';
}

function handleAuthSubmit(event) {
    event.preventDefault();
    if (authMode === 'login') {
        login();
    } else {
        register();
    }
}

//#endregion

//#region DARSTELLUNG
function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
}

function initTheme() {
    const saved = localStorage.getItem('theme') || 'dark';
    applyTheme(saved);
    document.getElementById('theme-select').value = saved;
}

initTheme();
//#endregion

//#region EXPORT
// Holt zu jeder Person die Details (inkl. Schulden) und baut eine Liste für die Datei
async function collectExportData(selectedIds) {
    const allPersons = cachedPersons.length > 0 ? cachedPersons : await authorizedFetch('Person');
    const persons = allPersons.filter((p) => selectedIds.includes(p.id));
    const result = [];

    for (const person of persons) {
        const data = await authorizedFetch(`Person/${person.id}`);
        const detail = data.person;

        result.push({
            name: detail.name,
            street: detail.street,
            zipCode: detail.zipCode,
            city: detail.city,
            amount: detail.amount,
            debts: (detail.debts || []).map((d) => ({
                amount: d.amount,
                reason: d.reason,
                date: d.date,
            })),
        });
    }

    return result;
}

// Semikolon als Trenner und BOM am Anfang, damit Excel die Umlaute richtig liest

// Checkboxen für alle Personen anzeigen, standardmäßig angehakt
async function renderExportOptions() {
    clearFormError('export-error');
    const list = document.getElementById('export-persons');
    list.innerHTML = '<div class="loading">Lade Personen...</div>';

    try {
        const persons = cachedPersons.length > 0 ? cachedPersons : await authorizedFetch('Person');

        if (persons.length === 0) {
            list.innerHTML = '<div class="empty-state">Keine Personen vorhanden.</div>';
            return;
        }

        list.innerHTML = persons
            .map(
                (p) => `
                <label class="export-option">
                    <input type="checkbox" value="${p.id}" checked />
                    <span>${escapeHtml(p.name)}</span>
                </label>`
            )
            .join('');
    } catch (error) {
        console.error('Fehler beim Laden der Export-Auswahl:', error);
        list.innerHTML = '';
        showFormError('export-error', error);
    }
}

// Alle anhaken, falls mindestens eine fehlt, sonst alle abwählen
function toggleAllExportPersons() {
    const boxes = [...document.querySelectorAll('#export-persons input[type="checkbox"]')];
    const allChecked = boxes.length > 0 && boxes.every((box) => box.checked);
    boxes.forEach((box) => (box.checked = !allChecked));
}

let pendingExportFormat = null;
let pendingExportIds = [];

// Schritt 1: Auswahl prüfen und Bestätigung anzeigen
function exportData(format) {
    clearFormError('export-error');

    const selectedIds = [...document.querySelectorAll('#export-persons input:checked')].map((box) =>
        Number(box.value)
    );

    if (selectedIds.length === 0) {
        showFormError('export-error', new Error('Bitte mindestens eine Person auswählen.'));
        return;
    }

    pendingExportFormat = format;
    pendingExportIds = selectedIds;

    const formatName = format === 'json' ? 'JSON' : 'CSV';
    const personText = selectedIds.length === 1 ? '1 Person' : `${selectedIds.length} Personen`;
    document.getElementById('export-confirm-text').textContent =
        `${personText} als ${formatName} herunterladen?`;

    document.getElementById('ConfirmExportModal').classList.remove('hidden');
}

// Schritt 2: nach Bestätigung wirklich exportieren
async function confirmExport() {
    const format = pendingExportFormat;
    const ids = pendingExportIds;
    closeModal('ConfirmExportModal');

    try {
        const persons = await collectExportData(ids);
        const stamp = new Date().toISOString().slice(0, 10);

        if (format === 'json') {
            downloadFile(`schuldenbuch-${stamp}.json`, JSON.stringify(persons, null, 2), 'application/json');
        } else {
            downloadFile(`schuldenbuch-${stamp}.csv`, buildCsv(persons), 'text/csv;charset=utf-8');
        }
    } catch (error) {
        console.error('Fehler beim Export:', error);
        showFormError('export-error', error);
    } finally {
        pendingExportFormat = null;
        pendingExportIds = [];
    }
}
//#endregion