// Finanzen: eigene Schulden und Daueraufträge (ES-Modul)
import { authorizedFetch } from './api.js';
import { openModal, closeModal, showFormError, clearFormError } from './modals.js';
import { escapeHtml, formatCurrency } from './utils.js';

let currentFinanceDeleteId = null;
let financeEntries = [];
let financeSort = localStorage.getItem('financeSort') || 'nextDue';
let financeView = localStorage.getItem('financeView') || 'all';

// Datum von 2027-01-15 nach 15.01.2027
function formatDate(isoDate) {
    const [year, month, day] = isoDate.split('-');
    return `${day}.${month}.${year}`;
}

function sortFinances(list) {
    const copy = [...list];

    if (financeSort === 'name') {
        return copy.sort((a, b) => a.title.localeCompare(b.title, 'de', { sensitivity: 'base' }));
    }

    if (financeSort === 'rate') {
        return copy.sort((a, b) => b.rate - a.rate);
    }

    // Standard: nächster Zahltag, Einträge ohne Termin ans Ende
    return copy.sort((a, b) => {
        if (!a.nextDue) return 1;
        if (!b.nextDue) return -1;
        return a.nextDue.localeCompare(b.nextDue);
    });
}

function renderFinanceCard(entry) {
    const isSchuld = entry.kind === 'Schuld';

    const total =
        isSchuld && entry.totalAmount != null
            ? `<div class="details">Summe: ${formatCurrency(entry.totalAmount)}</div>`
            : '';

    const remaining =
        isSchuld && entry.remainingAmount != null
            ? `<div class="details">Restsumme: ${formatCurrency(entry.remainingAmount)}</div>`
            : '';

    const payments =
        isSchuld && entry.remainingPayments != null
            ? `<div class="details">Noch ${entry.remainingPayments} Raten</div>`
            : '';

    let lastDue = '';
    if (entry.lastDue != null) {
        lastDue = `<div class="details">Letzte Zahlung: ${formatDate(entry.lastDue)}</div>`;
    } else if (!isSchuld) {
        lastDue = '<div class="details">Läuft unbefristet</div>';
    }

    const nextDue = entry.nextDue ? formatDate(entry.nextDue) : 'keiner mehr';

    const note = entry.note ? `<div class="details">${escapeHtml(entry.note)}</div>` : '';

    return `
        <div class="app">
            <h3>${escapeHtml(entry.title)}</h3>
            <div class="person-amount">${formatCurrency(entry.rate)} pro Zahlung</div>
            ${total}
            <div class="details">Nächster Zahltag: ${nextDue}</div>
            ${remaining}
            ${lastDue}
            ${note}
            <button class="btn btn-danger" onclick="openDeleteFinanceModal(${entry.id})">Löschen</button>
        </div>
    `;
}

function renderFinances(entries) {
    const container = document.getElementById('Finanzen-Container');

    if (entries.length === 0) {
        container.innerHTML = '<div class="empty-state">Noch keine Einträge.</div>';
        return;
    }

    const visible = financeView === 'all' ? entries : entries.filter((e) => e.kind === financeView);

    if (visible.length === 0) {
        container.innerHTML = '<div class="empty-state">Keine Einträge in dieser Ansicht.</div>';
        return;
    }

    container.innerHTML = sortFinances(visible).map(renderFinanceCard).join('');
}

export async function loadFinancesFromDB() {
    const container = document.getElementById('Finanzen-Container');
    container.innerHTML = '<div class="loading">Lade Finanzen...</div>';
    document.getElementById('finance-sort').value = financeSort;
    document.getElementById('finance-view').value = financeView;

    try {
        financeEntries = await authorizedFetch('/api/Finance');
        renderFinances(financeEntries);
    } catch (error) {
        console.error('Fehler beim Laden der Finanzen:', error);
        container.innerHTML =
            '<div class="error-state">Fehler beim Laden der Finanzen vom Server.</div>';
    }
}

// Sortierung wechseln, ohne neu vom Server zu laden
export function changeFinanceSort(value) {
    financeSort = value;
    localStorage.setItem('financeSort', value);
    renderFinances(financeEntries);
}

// Ansicht wechseln (Alle, Daueraufträge, Lastschrift), ohne neu vom Server zu laden
export function changeFinanceView(value) {
    financeView = value;
    localStorage.setItem('financeView', value);
    renderFinances(financeEntries);
}

// Formular immer leer öffnen
export function openAddFinanceModal() {
    document.getElementById('add-finance-form').reset();
    toggleFinanceTotal();
    openModal('AddFinanceModal');
}

// Summe nur bei einer Schuld anzeigen
export function toggleFinanceTotal() {
    const isSchuld = document.getElementById('finance-kind').value === 'Schuld';
    document.getElementById('finance-total-group').classList.toggle('hidden', !isSchuld);
}

export async function saveFinance(event) {
    event.preventDefault();
    clearFormError('finance-error');

    const kind = document.getElementById('finance-kind').value;
    const totalRaw = document.getElementById('finance-total').value;
    const endRaw = document.getElementById('finance-end').value;
    const noteRaw = document.getElementById('finance-note').value.trim();

    const body = {
        title: document.getElementById('finance-title').value.trim(),
        kind: kind,
        totalAmount: kind === 'Schuld' && totalRaw !== '' ? Number(totalRaw) : null,
        rate: Number(document.getElementById('finance-rate').value),
        startDate: document.getElementById('finance-start').value,
        intervalMonths: Number(document.getElementById('finance-interval').value),
        paymentDay: Number(document.getElementById('finance-day').value),
        endDate: endRaw !== '' ? endRaw : null,
        note: noteRaw !== '' ? noteRaw : null,
    };

    try {
        await authorizedFetch('/api/Finance', 'POST', body);
        closeModal('AddFinanceModal');
        await loadFinancesFromDB();
    } catch (error) {
        showFormError('finance-error', error);
    }
}

export function openDeleteFinanceModal(id) {
    clearFormError('confirm-finance-error');
    currentFinanceDeleteId = id;
    document.getElementById('ConfirmDeleteFinanceModal').classList.remove('hidden');
}

export async function deleteFinance() {
    clearFormError('confirm-finance-error');

    try {
        await authorizedFetch(`/api/Finance/${currentFinanceDeleteId}`, 'DELETE');
        closeModal('ConfirmDeleteFinanceModal');
        currentFinanceDeleteId = null;
        await loadFinancesFromDB();
    } catch (error) {
        showFormError('confirm-finance-error', error);
    }
}
