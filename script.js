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
    document
        .querySelectorAll('.settings-nav-item')
        .forEach((btn) => btn.classList.remove('active'));

    document.getElementById(panelId).classList.remove('hidden');
    if (navButton) navButton.classList.add('active');

    if (panelId === 'panel-export') renderExportOptions();
}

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
    const allPersons =
        getCachedPersons().length > 0 ? getCachedPersons() : await authorizedFetch('Person');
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
        const persons =
            getCachedPersons().length > 0 ? getCachedPersons() : await authorizedFetch('Person');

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
            downloadFile(
                `schuldenbuch-${stamp}.json`,
                JSON.stringify(persons, null, 2),
                'application/json'
            );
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
