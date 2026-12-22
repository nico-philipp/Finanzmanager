// Modale Fenster und Formular-Fehleranzeige (ES-Modul)

const openModalIds = new Set();

function syncBodyScrollLock() {
    const locked = openModalIds.size > 0;
    document.documentElement.classList.toggle('modal-open', locked);
    document.body.classList.toggle('modal-open', locked);
}

export function openModal(modalId) {
    clearAllFormErrors();
    const modal = document.getElementById(modalId);
    if (!modal) return;

    modal.classList.remove('hidden');
    openModalIds.add(modalId);
    syncBodyScrollLock();
}

export function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('hidden');
    }
    openModalIds.delete(modalId);
    syncBodyScrollLock();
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