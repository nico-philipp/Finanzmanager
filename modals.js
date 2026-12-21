// Modale Fenster und Formular-Fehleranzeige (ES-Modul)

export function openModal(modalId) {
    clearAllFormErrors();
    document.getElementById(modalId).classList.remove('hidden');
}

export function closeModal(modalId) {
    document.getElementById(modalId).classList.add('hidden');
}

export function showFormError(elementId, error) {
    if (error.sessionExpired) return; // Login-Fenster übernimmt die Meldung

    const el = document.getElementById(elementId);
    el.textContent = error.message;
    el.classList.remove('hidden');
}

export function clearFormError(elementId) {
    const el = document.getElementById(elementId);
    el.textContent = '';
    el.classList.add('hidden');
}

export function clearAllFormErrors() {
    document.querySelectorAll('.form-error').forEach((el) => {
        el.textContent = '';
        el.classList.add('hidden');
    });
}

export function hideSessionToast() {
    document.getElementById('session-toast').classList.add('hidden');
}