// Finanzen: eigene Schulden und Daueraufträge (ES-Modul)
import { authorizedFetch } from './api.js';
import { openModal, closeModal, showFormError, clearFormError } from './modals.js';
import { escapeHtml, formatCurrency } from './utils.js';

let currentFinanceDeleteId = null;

// Datum von 2027-01-15 nach 15.01.2027
function formatDate(isoDate) {
    const [year, month, day] = isoDate.split('-');
    return `${day}.${month}.${year}`;
}

function renderFinanceCard(entry) {
    const isSchuld = entry.kind === 'Schuld';
    const nextDue = entry.nextDue ? formatDate(entry.nextDue) : 'abgeschlossen';

    const total =
        isSchuld && entry.totalAmount !== null
            ? `<div class="details">Summe: ${formatCurrency(entry.totalAmount)}</div>`
            : '';

    const remaining =
        isSchuld && entry.remainingAmount !== null
            ? `<div class="details">Restsumme: ${formatCurrency(entry.remainingAmount)}</div>`
            : '';

    const note = entry.note ? `<div class="details">${escapeHtml(entry.note)}</div>` : '';

    return `
        <div class="app">
            <h3>${escapeHtml(entry.title)}</h3>
            <div class="person-amount">${formatCurrency(entry.rate)} pro Zahlung</div>
            ${total}
            <div class="details">Nächster Zahltag: ${nextDue}</div>
            ${remaining}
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

    container.innerHTML = entries.map(renderFinanceCard).join('');
}

export async function loadFinancesFromDB() {
    const container = document.getElementById('Finanzen-Container');
    container.innerHTML = '<div class="loading">Lade Finanzen...</div>';

    try {
        const entries = await authorizedFetch('/api/Finance');
        renderFinances(entries);
    } catch (error) {
        console.error('Fehler beim Laden der Finanzen:', error);
        container.innerHTML =
            '<div class="error-state">Fehler beim Laden der Finanzen vom Server.</div>';
    }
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
