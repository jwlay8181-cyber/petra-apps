import { render } from 'preact';
import { App } from './ui/App.jsx';
import { registerSW } from './platform.js';

window.__boot = 'start';
addEventListener('error', (e) => console.error('[err]', e.message, e.filename, e.lineno));
render(<App />, document.getElementById('app'));
window.__boot = 'ready';
registerSW();
if (__SELFTEST__) import('./selftest.js').then((m) => m.runSelftest());
