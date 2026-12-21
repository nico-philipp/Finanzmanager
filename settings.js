export function openSettings() {
    document.getElementById('dropdownMenu').classList.remove('open');

    // Felder leeren, damit kein Browser-Autofill alte Werte hineinschreibt
    document.getElementById('change-password-form').reset();
    document.getElementById('cp-current').value = '';
    document.getElementById('cp-new').value = '';
    document.getElementById('cp-repeat').value = '';

    showSettingsPanel('panel-password', document.querySelector('.settings-nav-item'));
    openModal('SettingsModal');
}

export function showSettingsPanel(panelId, navButton) {
    document.querySelectorAll('.settings-panel').forEach((panel) => panel.classList.add('hidden'));
    document
        .querySelectorAll('.settings-nav-item')
        .forEach((btn) => btn.classList.remove('active'));

    document.getElementById(panelId).classList.remove('hidden');
    if (navButton) navButton.classList.add('active');

    if (panelId === 'panel-export') renderExportOptions();
}

//#region DARSTELLUNG
export function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
}

export function initTheme() {
    const saved = localStorage.getItem('theme') || 'dark';
    applyTheme(saved);
    document.getElementById('theme-select').value = saved;
}

initTheme();
