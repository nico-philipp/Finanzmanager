// Hilfsfunktionen, die ohne Zustand auskommen (Etappe 1 der Modul-Aufteilung)
// Wird vor script.js geladen. Funktionen sind global, damit onclick in der HTML weiter funktioniert.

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

function csvCell(value) {
    const text = value === undefined || value === null ? '' : String(value);
    return `"${text.replace(/"/g, '""')}"`;
}

function formatCsvAmount(value) {
    if (value === undefined || value === null) return '';
    return Number(value).toFixed(2).replace('.', ',');
}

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