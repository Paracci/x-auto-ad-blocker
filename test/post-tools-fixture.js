'use strict';
var i18n = { init: async () => {}, t: key => key };
const fixtureCounters = { main: 0, quote: 0 };
window.chrome = {
    storage: { local: { get: (keys, callback) => callback({ extensionEnabled: true }) }, onChanged: { addListener: () => {} } },
    runtime: { id: 'fixture', onMessage: { addListener: () => {} }, sendMessage: async message => {
        document.getElementById('result').textContent = JSON.stringify({ message, counters: fixtureCounters });
        return { ok: true };
    } }
};
document.getElementById('primary-more').onclick = event => {
    fixtureCounters.main++;
    // Reproduce the gap between removing X's button and committing the full text.
    event.target.remove();
    setTimeout(() => { document.getElementById('primary-text').textContent = 'Short preview and the complete post text loaded automatically.'; }, 180);
};
document.getElementById('quote-more').onclick = () => { fixtureCounters.quote++; };
