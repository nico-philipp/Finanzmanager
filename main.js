// Einstiegspunkt der Anwendung (ES-Modul)
// Übergangslösung: Die bisherigen Scripts und onclick-Aufrufe in der HTML
// brauchen die Funktionen noch global. Das fällt in Etappe 3b/3c weg.

import * as utils from './utils.js';

Object.assign(window, utils);