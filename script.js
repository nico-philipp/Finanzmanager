const API_BASE = 'https://api.pottanker.de';
const API_TEST = 'https://dev.pottanker.de';

let currentUserId = null;
let currentPersonId = null; // Globale Variable, um die aktuelle Person zu speichern
let currentPersonName = null; // Globale Variable, um den aktuellen Personennamen zu speichern
let currentDebtId = null; // Globale Variable, um die aktuelle Schuld zu speichern
let currentDeletePersonId = null; // Globale Variable, um die aktuelle Person für das Löschen zu speichern
let currentDeleteDebtId = null; // Globale Variable, um die aktuelle Schuld für das Löschen zu speichern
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

function escapeHtml(text) {
    if (!text) return '';
    return text
        .toString()
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function formatCurrency(amount) {
    return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(amount);
}

function togglePasswordVisibility(inputId, linkElement) {
    const passwordInput = document.getElementById(inputId);

    if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        linkElement.innerText = 'Passwort ausblenden';
    } else {
        passwordInput.type = 'password';
        linkElement.innerText = 'Passwort anzeigen';
    }
}

function getToken() {
    return localStorage.getItem('token') || sessionStorage.getItem('token');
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
let cachedPersons = [];

function initPersonSort() {
    const saved = localStorage.getItem('personSort') || 'name-asc';
    document.getElementById('person-sort').value = saved;
}

function changePersonSort(value) {
    localStorage.setItem('personSort', value);
    renderPersons();
}

function sortPersons(list) {
    const [key, dir] = document.getElementById('person-sort').value.split('-');
    const factor = dir === 'asc' ? 1 : -1;

    return [...list].sort((a, b) => {
        if (key === 'amount') {
            return ((a.amount ?? 0) - (b.amount ?? 0)) * factor;
        }
        return (a.name || '').localeCompare(b.name || '', 'de', { sensitivity: 'base' }) * factor;
    });
}

function renderPersons() {
    const container = document.getElementById('Schulden-Container');

    if (cachedPersons.length === 0) {
        container.innerHTML = '<div class="empty-state">Keine Personen gefunden.</div>';
        return;
    }

    container.innerHTML = '';

    sortPersons(cachedPersons).forEach((person) => {
        // Betrag erscheint erst, sobald der Server ihn mitschickt
        const amountLine =
            person.amount !== undefined
                ? `<div class="person-amount">Gesamt: ${Number(person.amount).toLocaleString('de-DE', {
                      style: 'currency',
                      currency: 'EUR',
                  })}</div>`
                : '';

        const personCard = `
            <div class="app" onclick="loadPersonDetails(${person.id}, '${escapeHtml(person.name)}')">
                <h3>${escapeHtml(person.name)}</h3>
                ${amountLine}
                <div class="details">${escapeHtml(person.street)}, ${escapeHtml(person.zipCode)} ${escapeHtml(person.city)}</div>
                <button class="btn btn-danger" onclick="openDeletePersonModal(event, ${person.id})">Löschen</button>
            </div>
        `;
        container.insertAdjacentHTML('beforeend', personCard);
    });
}

async function loadPersonsFromDB() {
    console.log('DB-Aufruf: Lade alle Personen...');

    const container = document.getElementById('Schulden-Container');
    container.innerHTML = '<div class="loading">Lade Personen...</div>';

    try {
        initPersonSort();
        cachedPersons = await authorizedFetch('Person');

        // Betrag-Optionen nur anzeigen, wenn der Server Beträge liefert
        const select = document.getElementById('person-sort');
        const hasAmount = cachedPersons.some((p) => p.amount !== undefined);
        select.querySelectorAll('[data-amount]').forEach((option) => {
            option.hidden = !hasAmount;
        });
        if (select.value.startsWith('amount') && !hasAmount) {
            select.value = 'name-asc';
            localStorage.setItem('personSort', 'name-asc');
        }

        renderPersons();
    } catch (error) {
        console.error('Fehler beim Laden der Personen:', error);
        container.innerHTML =
            '<div class="error-state">Fehler beim Laden der Daten vom Server.</div>';
    }
}
//#endregion

//#region Dynamisches Laden der Schulden einer Person
// Ebene 3: Läuft beim Klick auf eine Personenkachel
async function loadPersonDetails(personId) {
    currentPersonId = personId;
    hideAllSections();

    document.getElementById('SchuldenDetailSection').classList.remove('hidden');

    const titelEl = document.getElementById('CurrentPersonName');
    titelEl.innerText = 'Lade Details...'; // Setzt den Titel auf "Lade Details..." während der Datenabfrage
    titelEl.classList.add('pulse-loading'); // Optional: Füge eine Lade-Klasse hinzu, um visuelles Feedback zu geben

    const container = document.getElementById('Personen-Schulden-Container');
    container.innerHTML = '<div class="loading">Lade Schulden...</div>';

    try {
        const data = await authorizedFetch(`Person/${personId}`);

        const personObj = data.person;

        if (personObj) {
            // Namen setzen
            titelEl.innerText = `Schulden von ${personObj.name}`;
            titelEl.classList.remove('pulse-loading'); // Entfernt die Lade-Klasse, wenn die Daten geladen sind

            // Schulden-Array holen
            const debts = personObj.debts || [];

            if (debts.length === 0) {
                container.innerHTML = '<div class="empty-state">Keine Schulden gefunden.</div>';
                return;
            }

            container.innerHTML = '';

            // Kacheln rendern (mit debt.reason aus deinem Swagger)
            debts.forEach((debt) => {
                const personCard = `
                    <div class="app app-schulden">
                        <h3>${formatCurrency(debt.amount)}</h3>
                        <div class="details">${escapeHtml(debt.reason || 'Kein Verwendungszweck')}</div>
                        <button class="btn btn-danger" onclick="openDeleteDebtModal(${debt.id})">Löschen</button>
                        <button class="btn btn-secondary" onclick="openUpdateDebtModal(${debt.id}, ${debt.amount})">Bearbeiten</button>
                    </div>
                `;
                container.insertAdjacentHTML('beforeend', personCard);
            });
        } else {
            throw new Error('Personen-Objekt fehlt in der Server-Antwort');
        }
    } catch (error) {
        console.error('Fehler beim Laden der Schulden:', error);
        titelEl.innerText = 'Fehler beim Laden';
        titelEl.classList.remove('pulse-loading');
        container.innerHTML =
            '<div class="error-state">Fehler beim Laden der Daten vom Server.</div>';
    }
}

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
function openDeletePersonModal(event, personId) {
    clearAllFormErrors();
    event.stopPropagation(); // Verhindert das Auslösen des onclick-Events der Kachel
    currentDeletePersonId = personId; // Speichert die aktuelle Person-ID in der globalen Variable
    openModal('ConfirmDeletePersonModal');
}
//#endregion

//#region Delete Debt Modal öffnen
function openDeleteDebtModal(debtId) {
    clearAllFormErrors();
    currentDeleteDebtId = debtId; // Speichert die aktuelle Schuld-ID in der globalen Variable
    openModal('ConfirmDeleteDebtModal');
}
//#endregion

//#region Update Debt Modal öffnen
function openUpdateDebtModal(debtId) {
    clearAllFormErrors();
    currentDebtId = debtId; // Speichert die aktuelle Schuld-ID in der globalen Variable
    document.getElementById('update-debt-id').value = debtId; // Setzt die Schuld-ID im versteckten Input-Feld
    openModal('UpdateDebtModal');
}

//#endregion

//#region PERSONEN-HINZUFÜGEN
async function savePerson(event) {
    event.preventDefault();

    const personData = {
        name: document.getElementById('person-name').value,
        street: document.getElementById('street').value,
        zipcode: document.getElementById('ZipCode').value,
        city: document.getElementById('city').value,
    };

    clearFormError('person-error');

    try {
        await authorizedFetch('Person', 'POST', personData);
        console.log('Person erfolgreich gespeichert');
        closeModal('AddPersonModal');
        loadPersonsFromDB();
        document.getElementById('add-person-form').reset();
    } catch (error) {
        console.error('Fehler beim Speichern der Person:' + error.message);
        showFormError('person-error', error);
    }
}
//#endregion

//#region SCHULD-HINZUFÜGEN
async function saveEntry(event) {
    event.preventDefault();

    if (currentPersonId === null) {
        console.error('Keine Person ausgewählt.');
        alert('Keine Person ausgewählt.');
        return;
    }

    const entryData = {
        personId: currentPersonId,
        amount: document.getElementById('entry-amount').value,
        description: document.getElementById('entry-purpose').value, // Im HTML heißt die ID 'entry-purpose'
    };

    console.log('Sende Payload an API:', JSON.stringify(entryData));

    clearFormError('entry-error');

    try {
        await authorizedFetch('Debt', 'POST', entryData);
        console.log('Schuld erfolgreich gespeichert');
        closeModal('AddEntryModal');
        document.getElementById('add-entry-form').reset();

        loadPersonDetails(currentPersonId);
    } catch (error) {
        console.error('Fehler beim Speichern der Schuld:' + error.message);
        showFormError('entry-error', error);
    }
}
//#endregion

//#region SCHULD LÖSCHEN
async function deleteDebt() {
    clearFormError('confirm-debt-error');

    try {
        await authorizedFetch(`Debt/${currentDeleteDebtId}`, 'DELETE');
        console.log('Schuld erfolgreich gelöscht');
        closeModal('ConfirmDeleteDebtModal');
        loadPersonDetails(currentPersonId);
    } catch (error) {
        console.error('Fehler beim Löschen:' + error.message);
        showFormError('confirm-debt-error', error);
    } finally {
        currentDeleteDebtId = null;
    }
}

//#endregion

//#region PERSON LÖSCHEN
async function deletePerson(event) {
    event.stopPropagation(); // Verhindert das Auslösen des onclick-Events der Kachel
    clearFormError('confirm-person-error');

    try {
        await authorizedFetch(`Person/${currentDeletePersonId}`, 'DELETE');
        console.log('Person erfolgreich gelöscht');
        closeModal('ConfirmDeletePersonModal');
        loadPersonsFromDB();
    } catch (error) {
        console.error('Fehler beim Löschen:' + error.message);
        showFormError('confirm-person-error', error);
    } finally {
        currentDeletePersonId = null; // Setzt die globale Variable zurück
    }
}

//#endregion

//#region SCHULD AKTUALISIEREN
async function updateDebt(event) {
    event.preventDefault();

    const debtId = currentDebtId; // Verwendet die globale Variable, die beim Öffnen des Modals gesetzt wurde
    const updatedAmount = document.getElementById('update-debt-amount').value;
    clearFormError('update-debt-error');

    try {
        await authorizedFetch(`Debt/${debtId}`, 'PUT', { Amount: updatedAmount });
        console.log('Schuld erfolgreich aktualisiert');
        closeModal('UpdateDebtModal');

        loadPersonDetails(currentPersonId);
        currentDebtId = null;
        document.getElementById('update-debt-amount').value = '';
    } catch (error) {
        console.error('Fehler beim Aktualisieren:' + error.message);
        showFormError('update-debt-error', error);
    }
}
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

function csvCell(value) {
    const text = value === undefined || value === null ? '' : String(value);
    return `"${text.replace(/"/g, '""')}"`;
}

function formatCsvAmount(value) {
    if (value === undefined || value === null) return '';
    return Number(value).toFixed(2).replace('.', ',');
}

// Semikolon als Trenner und BOM am Anfang, damit Excel die Umlaute richtig liest
function buildCsv(persons) {
    const header = ['Name', 'Straße', 'PLZ', 'Ort', 'Gesamtbetrag', 'Betrag', 'Verwendungszweck', 'Datum'];
    const rows = [header.map(csvCell).join(';')];

    persons.forEach((p) => {
        const base = [p.name, p.street, p.zipCode, p.city, formatCsvAmount(p.amount)];

        if (p.debts.length === 0) {
            rows.push([...base, '', '', ''].map(csvCell).join(';'));
        }

        p.debts.forEach((d) => {
            const date = new Date(d.date).toLocaleDateString('de-DE');
            rows.push([...base, formatCsvAmount(d.amount), d.reason, date].map(csvCell).join(';'));
        });
    });

    return '\uFEFF' + rows.join('\r\n');
}

function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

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