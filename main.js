// Einstiegspunkt der Anwendung (ES-Modul)
// Übergangslösung: script.js und onclick-Aufrufe brauchen die Funktionen noch global.

import * as utils from './utils.js';
import * as api from './api.js';
import * as modals from './modals.js';
import * as navigation from './navigation.js';
import * as schulden from './schulden.js';
import * as finanzen from './finanzen.js';

Object.assign(window, utils, api, modals, navigation, schulden, finanzen);
