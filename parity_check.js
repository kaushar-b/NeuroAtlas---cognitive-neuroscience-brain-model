// Compares the JS engine with the Python reference on every case file.
// Usage: node scripts/parity_check.js   (prints JSON consumed by python/test_brain_model.py)
global.window = global;
require('../js/data.js'); require('../js/model.js');
const out = {};
window.NEURO_DATA.cases.forEach((c) => { if (c.tests.length) out[c.id] = window.NeuroModel.runCase(window.NEURO_DATA, c); });
console.log(JSON.stringify(out));
