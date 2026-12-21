// Einstiegspunkt der Anwendung (ES-Modul)
// Übergangslösung: Schulden- und Auth-Scripts sowie onclick-Aufrufe brauchen die Funktionen global.

import * as utils from './utils.js';
import * as api from './api.js';
import * as modals from './modals.js';

Object.assign(window, utils, api, modals);