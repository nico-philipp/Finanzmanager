// Haushaltsbuch: einmalige Ausgaben pro Monat (ES-Modul)
import { authorizedFetch } from './api.js';
import { openModal, closeModal, showFormError, clearFormError } from './modals.js';
import { hideAllSections, openDashboard } from './navigation.js';
import { escapeHtml, formatCurrency } from './utils.js';

const MONTH_NAMES = [
    'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
    'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];
const LOCATION_LABELS = { 0: 'Online', 1: 'Im Laden' };

const today = new Date();
let currentYear = today.getFullYear();
let currentMonth = today.getMonth() + 1;
let monthExpenses = [];
let detailOpen = false; // false = Monatsübersicht, true = Einzelne Ausgaben

// Datum von 2026-12-28 nach 28.12.2026
function formatDate(isoDate) {
    const [year, month, day] = isoDate.split('-');
    return `${day}.${month}.${year}`;
}

function sumOf(list) {
    return Math.round(list.reduce((sum, e) => sum + e.amount, 0) * 100) / 100;
}

function renderSummary() {
    const total = sumOf(monthExpenses);
    const online = sumOf(monthExpenses.filter((e) => e.location === 0));
    const inStore = sumOf(monthExpenses.filter((e) => e.location === 1));

    document.getElementById('household-summary').innerHTML = `
        <div class="app" onclick="openHouseholdDetail()">
            <h3>Summe ${MONTH_NAMES[currentMonth - 1]}</h3>
            <div class="person-amount">${formatCurrency(total)}</div>
            <div class="details">Online: ${formatCurrency(online)}</div>
            <div class="details">Im Laden: ${formatCurrency(inStore)}</div>
        </div>
    `;
}

function renderList() {
    const container = document.getElementById('Haushalt-Container');

    if (monthExpenses.length === 0) {
        container.innerHTML = '<div class="empty-state">Keine Ausgaben in diesem Monat.</div>';
        return;
    }

    container.innerHTML = monthExpenses
        .map((e) => {
            const note = e.note ? `<div class="details">${escapeHtml(e.note)}</div>` : '';
            return `
                <div class="app">
                    <h3>${formatCurrency(e.amount)}</h3>
                    <div class="details">${formatDate(e.date)} · ${LOCATION_LABELS[e.location]}</div>
                    ${note}
                    <button class="btn btn-danger" onclick="deleteExpense(${e.id})">Löschen</button>
                </div>
            `;
        })
        .join('');
}

// Wechselt zwischen Monatsübersicht und Einzelansicht
function updateView() {
    const summaryEl = document.getElementById('household-summary');
    const listEl = document.getElementById('Haushalt-Container');
    const backBtn = document.getElementById('household-back-btn');

    summaryEl.classList.toggle('hidden', detailOpen);
    backBtn.innerHTML = detailOpen ? '&larr; Zurück' : '&#8962; Home';

    if (detailOpen) {
        renderList();
    } else {
        listEl.innerHTML = '';
    }
}

export async function loadExpensesFromDB() {
    document.getElementById('household-month-label').textContent =
        `${MONTH_NAMES[currentMonth - 1]} ${currentYear}`;

    const listEl = document.getElementById('Haushalt-Container');
    listEl.innerHTML = '<div class="loading">Lade Ausgaben...</div>';

    try {
        monthExpenses = await authorizedFetch(
            `/api/Expense?year=${currentYear}&month=${currentMonth}`
        );
        renderSummary();
        updateView();
    } catch (error) {
        console.error('Fehler beim Laden des Haushaltsbuchs:', error);
        listEl.innerHTML =
            '<div class="error-state">Fehler beim Laden der Ausgaben vom Server.</div>';
    }
}

export function openHousehold() {
    hideAllSections();
    detailOpen = false;
    document.getElementById('HaushaltSection').classList.remove('hidden');
    loadExpensesFromDB();
}

// Tipp auf die Summenkarte: Einzelne Ausgaben anzeigen
export function openHouseholdDetail() {
    detailOpen = true;
    updateView();
}

// Zurück-Button: aus der Einzelansicht zur Monatsübersicht, sonst zum Dashboard
export function handleHouseholdBack() {
    if (detailOpen) {
        detailOpen = false;
        updateView();
    } else {
        openDashboard();
    }
}

// Monat vor oder zurück, delta ist -1 oder 1. Die Ansicht bleibt erhalten.
export function changeHouseholdMonth(delta) {
    currentMonth += delta;
    if (currentMonth < 1) {
        currentMonth = 12;
        currentYear--;
    }
    if (currentMonth > 12) {
        currentMonth = 1;
        currentYear++;
    }
    loadExpensesFromDB();
}

export function openAddExpenseModal() {
    document.getElementById('add-expense-form').reset();
    // Heutiges Datum im Format JJJJ-MM-TT, Ort standardmäßig „Im Laden“
    document.getElementById('expense-date').value = new Date().toLocaleDateString('sv-SE');
    document.getElementById('expense-location').value = '1';
    clearFormError('expense-error');
    openModal('AddExpenseModal');
}

export async function saveExpense(event) {
    event.preventDefault();
    clearFormError('expense-error');

    const date = document.getElementById('expense-date').value;
    const noteRaw = document.getElementById('expense-note').value.trim();

    const body = {
        amount: Number(document.getElementById('expense-amount').value),
        date: date,
        note: noteRaw !== '' ? noteRaw : null,
        location: Number(document.getElementById('expense-location').value),
    };

    try {
        await authorizedFetch('/api/Expense', 'POST', body);
        closeModal('AddExpenseModal');

        // Auf den Monat des gespeicherten Eintrags springen und die Einzelansicht zeigen
        const [year, month] = date.split('-');
        currentYear = Number(year);
        currentMonth = Number(month);
        detailOpen = true;
        await loadExpensesFromDB();
    } catch (error) {
        showFormError('expense-error', error);
    }
}

export async function deleteExpense(id) {
    if (!confirm('Diesen Eintrag wirklich löschen?')) return;

    try {
        await authorizedFetch(`/api/Expense/${id}`, 'DELETE');
        await loadExpensesFromDB();
    } catch (error) {
        alert('Fehler: ' + error.message);
    }
}