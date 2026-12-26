/* Clinic sharing: maintained public program links only; no storage or requests. */
(() => {
    'use strict';
    const workspace = document.querySelector('[data-clinic-workspace]');
    const select = document.getElementById('clinic-program');
    const data = document.getElementById('clinic-program-data');
    if (!workspace || !select || !data) return;

    let programs;
    try {
        programs = JSON.parse(data.textContent);
        if (!Array.isArray(programs) || !programs.length
            || programs.some(program => !program || typeof program.slug !== 'string'
                || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(program.slug)
                || typeof program.title !== 'string' || !program.title.trim())
            || new Set(programs.map(program => program.slug)).size !== programs.length) return;
    } catch {
        return;
    }

    const programBySlug = new Map(programs.map(program => [program.slug, program]));
    const status = workspace.querySelector('[data-clinic-status]');
    const card = workspace.querySelector('[data-clinic-card]');
    const actions = workspace.querySelector('[data-clinic-actions]');
    const empty = workspace.querySelector('[data-clinic-empty]');
    const linkField = document.getElementById('clinic-program-url');
    const openLink = workspace.querySelector('[data-clinic-open]');
    const cardLink = workspace.querySelector('[data-clinic-card-url]');
    const cardTitle = workspace.querySelector('[data-clinic-title]');
    const selectedTitle = workspace.querySelector('[data-clinic-selection]');
    const qrContainer = workspace.querySelector('[data-clinic-qr]');
    const scan = workspace.querySelector('[data-clinic-scan]');
    const qrFallback = workspace.querySelector('[data-clinic-qr-fallback]');
    const copyButton = workspace.querySelector('[data-clinic-copy]');
    const printButton = workspace.querySelector('[data-clinic-print]');
    const quickActions = workspace.querySelector('[data-clinic-quick]');
    const changeButton = workspace.querySelector('[data-clinic-change]');
    const preview = workspace.querySelector('.clinic-preview');
    const libraryLink = document.querySelector('[data-clinic-fallback]');
    const canonicalOrigin = 'https://jeremyswishermd.com';
    const svgNamespace = 'http://www.w3.org/2000/svg';
    let selectedLink = '';
    let selectionVersion = 0;

    function renderQr(url, title) {
        qrContainer.replaceChildren();
        qrFallback.hidden = true;
        scan.hidden = false;
        try {
            const qr = qrcodegen.QrCode.encodeText(url, qrcodegen.QrCode.Ecc.MEDIUM);
            // Four clear modules surround the code; black on white remains clear in print.
            const quietZone = 4;
            const size = qr.size + quietZone * 2;
            const svg = document.createElementNS(svgNamespace, 'svg');
            svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
            svg.setAttribute('width', '240');
            svg.setAttribute('height', '240');
            svg.setAttribute('role', 'img');
            svg.setAttribute('aria-label', `QR code for ${title}. The same program link is below.`);
            svg.setAttribute('shape-rendering', 'crispEdges');
            const background = document.createElementNS(svgNamespace, 'rect');
            background.setAttribute('width', String(size));
            background.setAttribute('height', String(size));
            background.setAttribute('fill', '#fff');
            const modules = document.createElementNS(svgNamespace, 'path');
            const path = [];
            for (let y = 0; y < qr.size; y += 1) {
                for (let x = 0; x < qr.size; x += 1) {
                    if (qr.getModule(x, y)) path.push(`M${x + quietZone},${y + quietZone}h1v1h-1z`);
                }
            }
            modules.setAttribute('d', path.join(''));
            modules.setAttribute('fill', '#000');
            svg.append(background, modules);
            qrContainer.append(svg);
            qrContainer.hidden = false;
            return true;
        } catch {
            qrContainer.hidden = true;
            qrFallback.hidden = false;
            scan.hidden = true;
            return false;
        }
    }

    const programUrl = program => program ? `${canonicalOrigin}/${program.slug}/` : '';

    // A guide already identifies the program. Put its card and copy control
    // first in both reading and tab order, keeping one live region and one URL.
    function showCardFirst(enabled) {
        if (enabled === !quickActions.hidden) return;
        document.body.classList.toggle('clinic-direct', enabled);
        quickActions.hidden = !enabled;
        if (enabled) {
            workspace.prepend(preview);
            workspace.after(libraryLink);
            changeButton.before(copyButton);
        } else {
            workspace.append(preview);
            workspace.before(libraryLink);
            printButton.before(copyButton);
            actions.after(status);
        }
    }

    // On narrow screens, manual copy and print can be far below the QR code.
    function showStatus(message, onCard = false) {
        const besideCard = onCard && !quickActions.hidden;
        if (besideCard !== quickActions.contains(status)) {
            if (besideCard) quickActions.append(status);
            else actions.after(status);
        }
        status.textContent = message;
    }

    changeButton.addEventListener('click', () => {
        showCardFirst(false);
        select.focus({ preventScroll: true });
        select.scrollIntoView({ block: 'center', behavior: 'instant' });
    });

    function updateProgram() {
        selectionVersion += 1;
        const program = programBySlug.get(select.value);
        selectedLink = programUrl(program);
        linkField.value = selectedLink;
        card.hidden = !program;
        actions.hidden = !program;
        empty.hidden = Boolean(program);
        selectedTitle.textContent = program?.title || '';
        selectedTitle.hidden = !program;
        if (!program) {
            showCardFirst(false);
            cardTitle.textContent = '';
            cardLink.textContent = '';
            cardLink.removeAttribute('href');
            openLink.setAttribute('href', '../home-exercise-programs/');
            qrContainer.replaceChildren();
            status.textContent = '';
            return;
        }
        cardTitle.textContent = program.title;
        cardLink.textContent = selectedLink;
        cardLink.href = selectedLink;
        openLink.href = selectedLink;
        const qrReady = renderQr(selectedLink, program.title);
        showStatus(qrReady ? 'Card ready to share.' : 'QR code unavailable. The link and printable card still work.', true);
    }

    select.addEventListener('change', () => {
        updateProgram();
        // Keep reloads in sync without adding a history entry or a query string.
        const fragment = selectedLink ? `#program=${select.value}` : '';
        try {
            history.replaceState(history.state, '', window.location.pathname + fragment);
        } catch {
            status.textContent += ' The address bar could not update.';
            if (selectedLink) status.textContent += ' Share the program link shown on the card.';
        }
    });
    copyButton.addEventListener('click', async () => {
        if (!selectedLink) return;
        const url = selectedLink;
        const version = selectionVersion;
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(url);
            if (version === selectionVersion) showStatus('Program link copied.', true);
        } catch {
            if (version !== selectionVersion) return;
            showStatus('Copy is unavailable here. The program link is selected. Use your device’s copy command.');
            linkField.focus();
            linkField.select();
        }
    });
    printButton.addEventListener('click', () => {
        if (!selectedLink) return;
        showStatus('If the print dialog does not open, choose Print from your browser menu.');
        try {
            window.print();
        } catch {
            status.textContent = 'The print dialog could not open. Choose Print from your browser menu to print this card.';
        }
    });

    // A fragment can preselect a maintained program without sending the choice in a request.
    function applyFragment() {
        const params = new URLSearchParams(window.location.hash.slice(1));
        // Skip links and other section anchors must leave the selected card intact.
        if (!params.has('program')) return;
        const requestedSlug = params.get('program');
        select.value = programBySlug.has(requestedSlug) ? requestedSlug : '';
        showCardFirst(Boolean(select.value));
        updateProgram();
        if (requestedSlug && !programBySlug.has(requestedSlug)) {
            status.textContent = 'That program link is unavailable. Choose a program from the list.';
        }
    }
    if (new URLSearchParams(window.location.hash.slice(1)).has('program')) applyFragment();
    else updateProgram();
    select.disabled = false;
    // The browser can restore the select after the card was first rendered.
    window.addEventListener('pageshow', () => window.setTimeout(() => {
        if (selectedLink !== programUrl(programBySlug.get(select.value))) updateProgram();
    }, 0));
    window.addEventListener('hashchange', applyFragment);
})();
