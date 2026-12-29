// Navigation zwischen Dashboard, Schuldenbuch und Finanzen (ES-Modul)

export function hideAllSections() {
    document.getElementById('SchuldenSection').classList.add('hidden');
    document.getElementById('SchuldenDetailSection').classList.add('hidden');
    document.getElementById('FinanzSection').classList.add('hidden');
    
document.getElementById('HaushaltSection').classList.add('hidden');

    const mainDashboard = document.querySelector('body > .app-container:not([id])');
    const mainSubtitle = document.querySelector('.subtitle');

    if (mainDashboard) mainDashboard.classList.add('hidden');
    if (mainSubtitle) mainSubtitle.classList.add('hidden');
}

export function openDashboard() {
    hideAllSections();

    const mainDashboard = document.querySelector('body > .app-container:not([id])');
    const mainSubtitle = document.querySelector('.subtitle');

    if (mainDashboard) mainDashboard.classList.remove('hidden');
    if (mainSubtitle) mainSubtitle.classList.remove('hidden');
}

export function openFinances() {
    hideAllSections();
    document.getElementById('FinanzSection').classList.remove('hidden');
    loadFinancesFromDB();
}