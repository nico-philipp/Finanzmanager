// Einstiegspunkt der Anwendung (ES-Modul)
// Übergangslösung: onclick-Aufrufe in index.html brauchen die Funktionen noch global.

import * as utils from './utils.js';
import * as api from './api.js';
import * as modals from './modals.js';
import * as navigation from './navigation.js';
import * as schulden from './schulden.js';
import * as finanzen from './finanzen.js';
import * as auth from './auth.js';

Object.assign(window, utils, api, modals, navigation, schulden, finanzen, auth);

document.addEventListener('DOMContentLoaded', () => {
    if (!utils.getToken()) {
        modals.openModal('AuthModal');
    } else {
        finanzen.loadFinancesFromDB();
    }
});

document.getElementById('menuToggle').addEventListener('click', () => {
    document.getElementById('dropdownMenu').classList.toggle('open');
});

document.addEventListener('click', (event) => {
    const menuWrapper = document.querySelector('.menu-wrapper');
    if (!menuWrapper.contains(event.target)) {
        document.getElementById('dropdownMenu').classList.remove('open');
    }
});
