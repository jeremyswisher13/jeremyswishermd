// Read shortcuts and logs only when requested. Labels and links always
// come from the maintained library cards, never from browser storage.
const dialog = document.getElementById('saved-programs');
const status = document.getElementById('saved-status');
const list = document.getElementById('saved-list');
const cards = Array.from(document.querySelectorAll('#program-grid .program-card[data-exercise-count]'));
const triggers = document.querySelectorAll('[data-open-saved]');

async function showPrograms() {
    dialog.showModal();
    status.textContent = 'Checking this browser for saved programs…';
    try {
        const { latestSavedSessionTime, programShortcutTime } = await import('../hep-session.js?v=20261226-save1');
        if (!dialog.open) return;
        const programs = [];
        for (const card of cards) {
            const slug = card.getAttribute('href').match(/^\.\.\/([a-z0-9-]+)\/$/)?.[1];
            const shortcut = programShortcutTime(window.localStorage, slug);
            const session = latestSavedSessionTime(window.localStorage, slug, Number(card.dataset.exerciseCount));
            if (shortcut === null && session === null) continue;
            programs.push({ time: Math.max(shortcut ?? -Infinity, session ?? -Infinity), card, shortcut });
        }
        programs.sort((a, b) => b.time - a.time);
        status.textContent = programs.length
            ? 'Most recently saved'
            : 'No saved sessions or shortcuts yet. Open a guide and choose “Save My Program” to add it here before your first session.';
        list.replaceChildren(...programs.map(({ card, shortcut }) => {
            const row = document.createElement('li');
            const link = document.createElement('a');
            link.href = card.getAttribute('href') + (shortcut === null ? '#guided-session' : '');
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
        if (dialog.open && (event.key === null || event.key.startsWith('swishermd:hep-progress:')
            || event.key.startsWith('swishermd:hep-shortcut:'))) dismiss();
    });
}
