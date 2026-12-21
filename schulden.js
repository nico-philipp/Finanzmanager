// Schuldenbuch: Personen und Schulden laden, anzeigen, anlegen, ändern, löschen
// Etappe 2 der Modul-Aufteilung. Wird nach utils.js und vor script.js geladen.
// Funktionen und Zustand sind global, damit onclick in der HTML weiter funktioniert.

import { authorizedFetch, API_BASE } from './api.js';
import { openModal, closeModal, showFormError, clearFormError, clearAllFormErrors } from './modals.js';
import { escapeHtml, formatCurrency } from './utils.js';
import { hideAllSections } from './navigation.js';

let cachedPersons = [];
let currentPersonId = null; // Globale Variable, um die aktuelle Person zu speichern
let currentPersonName = null; // Globale Variable, um den aktuellen Personennamen zu speichern
let currentDebtId = null; // Globale Variable, um die aktuelle Schuld zu speichern
let currentDeletePersonId = null; // Globale Variable, um die aktuelle Person für das Löschen zu speichern
let currentDeleteDebtId = null; // Globale Variable, um die aktuelle Schuld für das Löschen zu speichern

export function initPersonSort() {
    const saved = localStorage.getItem('personSort') || 'name-asc';
    document.getElementById('person-sort').value = saved;
}

export function changePersonSort(value) {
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
                ? `<div class="person-amount">${Number(person.amount).toLocaleString('de-DE', {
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

export async function loadPersonsFromDB() {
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

export async function loadPersonDetails(personId) {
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

export function openDeletePersonModal(event, personId) {
    clearAllFormErrors();
    event.stopPropagation(); // Verhindert das Auslösen des onclick-Events der Kachel
    currentDeletePersonId = personId; // Speichert die aktuelle Person-ID in der globalen Variable
    openModal('ConfirmDeletePersonModal');
}

export function openDeleteDebtModal(debtId) {
    clearAllFormErrors();
    currentDeleteDebtId = debtId; // Speichert die aktuelle Schuld-ID in der globalen Variable
    openModal('ConfirmDeleteDebtModal');
}

export function openUpdateDebtModal(debtId) {
    clearAllFormErrors();
    currentDebtId = debtId; // Speichert die aktuelle Schuld-ID in der globalen Variable
    document.getElementById('update-debt-id').value = debtId; // Setzt die Schuld-ID im versteckten Input-Feld
    openModal('UpdateDebtModal');
}

export async function savePerson(event) {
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

export async function saveEntry(event) {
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

export async function deleteDebt() {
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

export async function deletePerson(event) {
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

export async function updateDebt(event) {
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

export function openDebts() {
    hideAllSections();
    document.getElementById('SchuldenSection').classList.remove('hidden');
    loadPersonsFromDB();
}


// Zugriff für die übrigen Scripts: Personenliste lesen, Zustand zurücksetzen
export function getCachedPersons() {
    return cachedPersons;
}

export function resetSchuldenState() {
    cachedPersons = [];
    currentPersonId = null;
}