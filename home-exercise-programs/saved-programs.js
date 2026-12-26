// Browsing or filtering never creates a history. Read the existing opt-in
// logs only when requested, and never build labels or URLs from saved data.
const dialog = document.getElementById('saved-programs');
const status = document.getElementById('saved-status');
const list = document.getElementById('saved-list');
const cards = Array.from(document.querySelectorAll('#program-grid .program-card[data-exercise-count]'));
const triggers = document.querySelectorAll('[data-open-saved]');

async function showPrograms() {
    dialog.showModal();
    status.textContent = 'Checking this browser for saved sessions…';
    try {
        const { latestSavedSessionTime } = await import('../hep-session.js?v=20261225-return1');
        if (!dialog.open) return;
        const programs = [];
        for (const card of cards) {
            const slug = card.getAttribute('href').match(/^\.\.\/([a-z0-9-]+)\/$/)?.[1];
            const time = latestSavedSessionTime(window.localStorage, slug, Number(card.dataset.exerciseCount));
            if (time !== null) programs.push({ time, card });
        }
        programs.sort((a, b) => b.time - a.time);
        status.textContent = programs.length
            ? 'Most recently saved'
            : 'No saved sessions found. Choose a program and select “Save session” when you finish a guided session.';
        list.replaceChildren(...programs.map(({ card }) => {
            const row = document.createElement('li');
            const link = document.createElement('a');
            link.href = card.getAttribute('href') + '#guided-session';
            link.textContent = card.querySelector('h3').textContent;
            row.append(link);
            return row;
        }));
        dialog.scrollTop = 0;
    } catch {
        status.textContent = 'Saved programs are unavailable. You can still find a program in the library and use its exercises.';
    }
}

if (typeof dialog?.showModal === 'function' && cards.length) {
    triggers.forEach(button => {
        button.addEventListener('click', showPrograms);
        button.hidden = false;
    });
    function clearList() {
        list.replaceChildren();
        status.textContent = '';
    }
    function dismiss() {
        if (dialog.open) dialog.close();
        clearList();
    }
    dialog.addEventListener('close', () => { if (!dialog.open) clearList(); });
    // Neither Back navigation nor a clear in another tab should reveal a stale list.
    window.addEventListener('pagehide', dismiss);
    window.addEventListener('beforeprint', dismiss);
    window.addEventListener('storage', event => {
        if (dialog.open && (event.key === null || event.key.startsWith('swishermd:hep-progress:'))) dismiss();
    });
}
