// Mobile Navigation Toggle
// The navigation remains visible if this script does not load. Once JavaScript is
// ready, the mobile menu becomes a compact toggle.
const navToggle = document.getElementById('navToggle');
const navLinks = document.getElementById('navLinks');
const MOBILE_NAV_BREAKPOINT = 1280;
const mobileNavMedia = typeof window.matchMedia === 'function'
    ? window.matchMedia(`(max-width: ${MOBILE_NAV_BREAKPOINT}px)`)
    : null;
const mobileNavBackgroundState = new Map();
const supportsNativeInert = typeof HTMLElement !== 'undefined'
    && 'inert' in HTMLElement.prototype;

function isMobileNavOpen() {
    const isMobile = mobileNavMedia
        ? mobileNavMedia.matches
        : window.innerWidth <= MOBILE_NAV_BREAKPOINT;

    return Boolean(navLinks?.classList.contains('open') && isMobile);
}

function getMobileNavFocusableItems() {
    if (!navToggle || !navLinks) return [];

    return [
        navToggle,
        ...navLinks.querySelectorAll('a[href]:not([hidden])')
    ].filter(item => (
        !item.hasAttribute('disabled')
        && item.getAttribute('aria-hidden') !== 'true'
    ));
}

function getMobileNavBackgroundRoots() {
    if (!navToggle || !navLinks || !document.body) return [];

    const interactivePath = new Set([navToggle, navLinks]);
    const pathContainers = new Set();

    [navToggle, navLinks].forEach(item => {
        let parent = item.parentElement;

        while (parent) {
            interactivePath.add(parent);
            pathContainers.add(parent);
            if (parent === document.body) break;
            parent = parent.parentElement;
        }
    });

    const backgroundRoots = new Set();
    pathContainers.forEach(container => {
        Array.from(container.children).forEach(child => {
            if (!interactivePath.has(child)) backgroundRoots.add(child);
        });
    });

    return Array.from(backgroundRoots);
}

function isolateMobileNavBackground(shouldIsolate) {
    if (shouldIsolate) {
        if (mobileNavBackgroundState.size > 0) return;

        getMobileNavBackgroundRoots().forEach(element => {
            mobileNavBackgroundState.set(element, {
                inert: element.getAttribute('inert'),
                ariaHidden: element.getAttribute('aria-hidden')
            });

            if (supportsNativeInert) {
                element.inert = true;
            } else {
                // Older browsers still get an accessibility-tree fallback;
                // the focus and click guards below supply the interaction half.
                element.setAttribute('aria-hidden', 'true');
            }
        });

        return;
    }

    mobileNavBackgroundState.forEach((state, element) => {
        if (supportsNativeInert) {
            if (state.inert === null) {
                element.inert = false;
                element.removeAttribute('inert');
            } else {
                element.setAttribute('inert', state.inert);
            }
        } else if (state.ariaHidden === null) {
            element.removeAttribute('aria-hidden');
        } else {
            element.setAttribute('aria-hidden', state.ariaHidden);
        }
    });
    mobileNavBackgroundState.clear();
}

function setMobileNavOpen(isOpen, options = {}) {
    if (!navToggle || !navLinks) return;

    const { focusFirst = false, returnFocus = false } = options;
    const isMobile = mobileNavMedia
        ? mobileNavMedia.matches
        : window.innerWidth <= MOBILE_NAV_BREAKPOINT;
    const shouldOpen = Boolean(isOpen && isMobile);

    navLinks.classList.toggle('open', shouldOpen);
    navToggle.classList.toggle('active', shouldOpen);
    navToggle.setAttribute('aria-expanded', String(shouldOpen));
    navToggle.setAttribute('aria-label', shouldOpen ? 'Close navigation' : 'Open navigation');
    document.documentElement.classList.toggle('mobile-nav-open', shouldOpen);
    isolateMobileNavBackground(shouldOpen);

    if (shouldOpen && focusFirst) {
        const focusableItems = getMobileNavFocusableItems();
        (focusableItems[1] || focusableItems[0])?.focus();
    } else if (!shouldOpen && returnFocus) {
        navToggle.focus();
    }
}

if (navToggle && navLinks) {
    navToggle.setAttribute('aria-controls', navLinks.id);
    setMobileNavOpen(navLinks.classList.contains('open'));

    navToggle.addEventListener('click', () => {
        const willOpen = !navLinks.classList.contains('open');
        setMobileNavOpen(willOpen, { focusFirst: willOpen });
    });

    // Close mobile navigation after any navigation link is selected.
    navLinks.querySelectorAll('a[href]').forEach(link => {
        link.addEventListener('click', () => {
            const targetId = getInPageTargetId(link);
            const target = targetId ? document.getElementById(targetId) : null;

            setMobileNavOpen(false);

            if (target) {
                window.requestAnimationFrame(() => {
                    const focusTarget = target.querySelector('h1, h2') || target;
                    const hadTabindex = focusTarget.hasAttribute('tabindex');
                    focusTarget.classList.add('in-page-focus-target');
                    focusTarget.setAttribute('tabindex', '-1');
                    focusTarget.focus({ preventScroll: true });

                    if (!hadTabindex) {
                        focusTarget.addEventListener('blur', () => {
                            focusTarget.removeAttribute('tabindex');
                            focusTarget.classList.remove('in-page-focus-target');
                        }, { once: true });
                    }
                });
            }
        });
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && navLinks.classList.contains('open')) {
            event.preventDefault();
            setMobileNavOpen(false, { returnFocus: true });
            return;
        }

        if (
            event.key === 'Tab'
            && isMobileNavOpen()
        ) {
            const focusableNavigationItems = getMobileNavFocusableItems();
            const firstItem = focusableNavigationItems[0];
            const lastItem = focusableNavigationItems[focusableNavigationItems.length - 1];

            if (!firstItem || !lastItem) return;

            if (event.shiftKey && document.activeElement === firstItem) {
                event.preventDefault();
                lastItem.focus();
            } else if (!event.shiftKey && document.activeElement === lastItem) {
                event.preventDefault();
                firstItem.focus();
            }
        }
    });

    document.addEventListener('focusin', event => {
        if (
            !isMobileNavOpen()
            || event.target === navToggle
            || (event.target instanceof Node && navLinks.contains(event.target))
        ) {
            return;
        }

        const focusableItems = getMobileNavFocusableItems();
        (focusableItems[1] || focusableItems[0])?.focus();
    });

    document.addEventListener('click', event => {
        if (
            isMobileNavOpen()
            && event.target instanceof Node
            && !navLinks.contains(event.target)
            && !navToggle.contains(event.target)
        ) {
            // Native inert suppresses this interaction. This capture-phase guard
            // gives browsers without inert the same safe behavior.
            event.preventDefault();
            event.stopPropagation();
            setMobileNavOpen(false, { returnFocus: true });
        }
    }, true);

    const closeNavAboveMobile = event => {
        const isMobile = typeof event.matches === 'boolean'
            ? event.matches
            : window.innerWidth <= MOBILE_NAV_BREAKPOINT;

        if (!isMobile) setMobileNavOpen(false);
    };

    if (mobileNavMedia?.addEventListener) {
        mobileNavMedia.addEventListener('change', closeNavAboveMobile);
    } else if (mobileNavMedia?.addListener) {
        mobileNavMedia.addListener(closeNavAboveMobile);
    } else {
        window.addEventListener('resize', closeNavAboveMobile);
    }

    // Only switch to the collapsed mobile-menu presentation after every
    // navigation handler has been installed successfully.
    document.documentElement.classList.add('nav-ready');
}

// Long guide pages keep their section links visible without JavaScript. Once
// enhancement is ready, the same native disclosure starts collapsed on small
// screens and remains fully expanded on larger screens.
const pageJumpDisclosures = Array.from(document.querySelectorAll('details[data-page-jump]'));
const PAGE_JUMP_BREAKPOINT = 820;
const pageJumpMedia = typeof window.matchMedia === 'function'
    ? window.matchMedia(`(max-width: ${PAGE_JUMP_BREAKPOINT}px)`)
    : null;

function syncPageJumpDisclosures(event = pageJumpMedia) {
    const isCompact = typeof event?.matches === 'boolean'
        ? event.matches
        : window.innerWidth <= PAGE_JUMP_BREAKPOINT;

    pageJumpDisclosures.forEach(disclosure => {
        disclosure.open = !isCompact;
    });
}

if (pageJumpDisclosures.length > 0) {
    syncPageJumpDisclosures();

    if (pageJumpMedia?.addEventListener) {
        pageJumpMedia.addEventListener('change', syncPageJumpDisclosures);
    } else if (pageJumpMedia?.addListener) {
        pageJumpMedia.addListener(syncPageJumpDisclosures);
    } else {
        window.addEventListener('resize', syncPageJumpDisclosures);
    }
}

// Fragment links can target content inside a closed disclosure. Open all of
// its closed ancestors before scrolling, including on older Safari versions
// that do not reveal these targets automatically.
function fragmentIdFromHash(hash) {
    const value = String(hash || '').replace(/^#/, '');
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

function openDetailsForFragment(id, scrollToTarget = false) {
    const target = id ? document.getElementById(id) : null;
    let closedDisclosure = target?.closest('details:not([open])');
    if (!closedDisclosure) return;

    while (closedDisclosure) {
        closedDisclosure.open = true;
        closedDisclosure = closedDisclosure.parentElement?.closest('details:not([open])');
    }

    if (scrollToTarget) target.scrollIntoView();
}

document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link || link.hasAttribute('download')) return;
    const target = link.getAttribute('target');
    if (target && target.toLowerCase() !== '_self') return;

    try {
        const destination = new URL(link.getAttribute('href'), location.href);
        const current = new URL(location.href);
        if (
            destination.origin === current.origin
            && destination.pathname === current.pathname
            && destination.search === current.search
        ) {
            openDetailsForFragment(fragmentIdFromHash(destination.hash));
        }
    } catch {
        // An invalid URL retains the browser's normal link behavior.
    }
});
window.addEventListener('hashchange', () => openDetailsForFragment(fragmentIdFromHash(location.hash), true));
if (location.hash) openDetailsForFragment(fragmentIdFromHash(location.hash), true);
// End fragment disclosure behavior.

// Keep tall desktop sidebars in normal flow so all of their links can be
// reached without scrolling to the very end of a long article.
const landingSidebars = Array.from(document.querySelectorAll('.landing-page .landing-sidebar'));
let landingSidebarFitFrame = 0;

function syncLandingSidebarFit() {
    landingSidebarFitFrame = 0;
    landingSidebars.forEach(sidebar => {
        sidebar.classList.remove('landing-sidebar-unstuck');
        const style = window.getComputedStyle(sidebar);
        if (style.position !== 'sticky') return;
        const stickyTop = Number.parseFloat(style.top) || 0;
        sidebar.classList.toggle('landing-sidebar-unstuck',
            sidebar.offsetHeight + stickyTop + 16 > window.innerHeight);
    });
}

function scheduleLandingSidebarFit() {
    if (!landingSidebarFitFrame) {
        landingSidebarFitFrame = window.requestAnimationFrame(syncLandingSidebarFit);
    }
}

if (landingSidebars.length) {
    syncLandingSidebarFit();
    window.addEventListener('resize', scheduleLandingSidebarFit, { passive: true });
    window.addEventListener('load', scheduleLandingSidebarFit, { once: true });
    if ('ResizeObserver' in window) {
        const sidebarObserver = new ResizeObserver(scheduleLandingSidebarFit);
        landingSidebars.forEach(sidebar => sidebarObserver.observe(sidebar));
    }
}

// On direct visits, late layout changes can move a heading behind the fixed
// header. Leave history restoration and any deliberate user movement alone.
function settleLocationSection() {
    if (!location.hash || !document.body.classList.contains('locations-page')
        || performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return;
    const target = document.getElementById(fragmentIdFromHash(location.hash));
    if (!target?.matches('.content-section')) return;
    const label = target.querySelector('.section-label, h2');
    const header = document.getElementById('navbar');
    if (!label || !header) return;

    const controller = new AbortController();
    const { signal } = controller;
    const stop = () => controller.abort();
    for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'hashchange', 'pagehide']) {
        window.addEventListener(event, stop, { signal, passive: true, capture: true });
    }
    const align = () => {
        if (signal.aborted) return;
        const top = label.getBoundingClientRect().top;
        if (top < header.getBoundingClientRect().bottom || top > window.innerHeight / 2) {
            target.scrollIntoView({ block: 'start', behavior: 'instant' });
        }
    };
    window.addEventListener('pageshow', () => {
        window.requestAnimationFrame(align);
        document.fonts.ready.then(() => window.requestAnimationFrame(align));
        window.addEventListener('scrollend', align, { signal });
        const observer = new ResizeObserver(align);
        observer.observe(document.body);
        signal.addEventListener('abort', () => observer.disconnect(), { once: true });
        window.setTimeout(stop, 1200);
    }, { signal, once: true });
}
settleLocationSection();

// Enable animation only after the initial fragment has landed. Arriving from
// another page should open directly at the requested section.
function enableSmoothInPageScrolling() {
    window.requestAnimationFrame(() => document.documentElement.classList.add('smooth-scroll'));
}
if (document.readyState === 'complete') {
    enableSmoothInPageScrolling();
} else {
    window.addEventListener('load', enableSmoothInPageScrolling, { once: true });
}

// Navbar scroll effect
const navbar = document.getElementById('navbar');

function updateNavbarScrollState() {
    navbar?.classList.toggle('scrolled', window.scrollY > 50);
}

if (navbar) {
    updateNavbarScrollState();
    window.addEventListener('scroll', updateNavbarScrollState, { passive: true });
}

// Active nav link highlighting based on scroll position
const allNavLinkElements = Array.from(document.querySelectorAll('.nav-link'));

function getInPageTargetId(link) {
    const href = link.getAttribute('href');
    if (!href || !href.startsWith('#') || href.length === 1) return null;

    try {
        return decodeURIComponent(href.slice(1));
    } catch {
        return href.slice(1);
    }
}

const inPageNavLinks = allNavLinkElements
    .map(link => ({ link, targetId: getInPageTargetId(link) }))
    .filter(item => item.targetId && document.getElementById(item.targetId));
const inPageTargetIds = new Set(inPageNavLinks.map(item => item.targetId));

// External CTA links do not participate in the current-section state.
allNavLinkElements.forEach(link => {
    if (!inPageNavLinks.some(item => item.link === link)) {
        const currentState = link.getAttribute('aria-current');
        if (currentState !== 'page' && currentState !== 'location') {
            link.classList.remove('active');
            link.removeAttribute('aria-current');
        }
    }
});

function navTargetForSection(sectionId) {
    // Clinical Care spans both the expertise and procedures sections.
    return sectionId === 'procedures' ? 'expertise' : sectionId;
}

// Include sections without a matching navigation item so leaving a linked
// section clears its current state instead of carrying it through later content.
const trackedSections = inPageTargetIds.size
    ? Array.from(document.querySelectorAll('main > section[id]'))
    : [];

function highlightNav() {
    if (!inPageNavLinks.length || !trackedSections.length) return;

    const scrollPosition = window.scrollY + 120;
    let activeSection = null;

    trackedSections.forEach(section => {
        if (scrollPosition >= section.offsetTop) activeSection = section;
    });

    const activeTargetId = activeSection ? navTargetForSection(activeSection.id) : null;
    inPageNavLinks.forEach(({ link, targetId }) => {
        const isActive = targetId === activeTargetId;
        link.classList.toggle('active', isActive);

        if (isActive) {
            link.setAttribute('aria-current', 'location');
        } else {
            link.removeAttribute('aria-current');
        }
    });
}

if (inPageNavLinks.length && trackedSections.length) {
    highlightNav();
    window.addEventListener('scroll', highlightNav, { passive: true });
    window.addEventListener('load', highlightNav);
}

// Intersection Observer for fade-in animations (only larger elements, not individual cards)
const fadeElements = Array.from(document.querySelectorAll(
    '.about-text, .about-sidebar, .expertise-card, .treat-card, .procedure-card, .media-card, .coverage-category, .contact-card, .contact-links'
));
const reducedMotionMedia = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
const fadeTimeouts = new Set();
let fadeObserver = null;

function revealFadeElementsImmediately() {
    fadeTimeouts.forEach(timeoutId => window.clearTimeout(timeoutId));
    fadeTimeouts.clear();
    fadeObserver?.disconnect();

    fadeElements.forEach(element => {
        element.classList.remove('fade-in');
        element.classList.add('visible');
    });
}

if (fadeElements.length) {
    if (reducedMotionMedia?.matches || !('IntersectionObserver' in window)) {
        revealFadeElementsImmediately();
    } else {
        fadeObserver = new IntersectionObserver((entries) => {
            let visibleIndex = 0;

            entries.forEach(entry => {
                if (!entry.isIntersecting) return;

                const delay = visibleIndex * 50;
                const timeoutId = window.setTimeout(() => {
                    entry.target.classList.add('visible');
                    fadeTimeouts.delete(timeoutId);
                }, delay);

                fadeTimeouts.add(timeoutId);
                visibleIndex += 1;
                fadeObserver?.unobserve(entry.target);
            });
        }, {
            threshold: 0.05,
            rootMargin: '0px 0px -20px 0px'
        });

        fadeElements.forEach(element => {
            element.classList.add('fade-in');
            fadeObserver?.observe(element);
        });
    }

    const handleReducedMotionChange = event => {
        if (event.matches) revealFadeElementsImmediately();
    };

    if (reducedMotionMedia?.addEventListener) {
        reducedMotionMedia.addEventListener('change', handleReducedMotionChange);
    } else if (reducedMotionMedia?.addListener) {
        reducedMotionMedia.addListener(handleReducedMotionChange);
    }
}

// Publication disclosure toggle
const pubToggleBtn = document.getElementById('pubToggleBtn');
const pubFullList = document.getElementById('pubFullList');
const totalPublications = pubFullList?.querySelectorAll('.pub-card').length || 0;

function syncPublicationDisclosure() {
    if (!pubToggleBtn || !pubFullList) return;

    const isExpanded = !pubFullList.classList.contains('hidden');
    pubToggleBtn.setAttribute('aria-expanded', String(isExpanded));
    pubToggleBtn.textContent = isExpanded
        ? 'Show Less'
        : `Browse All ${totalPublications} Scholarly Works`;
}

if (pubToggleBtn && pubFullList) {
    pubToggleBtn.setAttribute('aria-controls', pubFullList.id);
    syncPublicationDisclosure();

    pubToggleBtn.addEventListener('click', () => {
        pubFullList.classList.toggle('hidden');
        syncPublicationDisclosure();
    });
}

// Publication filter tabs
const filterButtons = Array.from(document.querySelectorAll('.pub-filter'));
const publicationFilters = filterButtons.map(button => {
    const targetId = button.dataset.filter;
    const panel = targetId ? document.getElementById(targetId) : null;

    if (panel) button.setAttribute('aria-controls', panel.id);
    return { button, panel };
});

function selectPublicationFilter(selectedFilter) {
    if (!selectedFilter?.panel) return;

    publicationFilters.forEach(filter => {
        const isSelected = filter === selectedFilter;
        filter.button.classList.toggle('active', isSelected);
        filter.button.setAttribute('aria-pressed', String(isSelected));

        if (filter.panel) {
            filter.panel.classList.toggle('hidden', !isSelected);
        }
    });
}

publicationFilters.forEach(filter => {
    filter.button.setAttribute('aria-pressed', 'false');

    if (filter.panel) {
        filter.button.addEventListener('click', () => selectPublicationFilter(filter));
    }
});

const initialPublicationFilter = publicationFilters.find(filter => (
    filter.panel && filter.button.classList.contains('active')
)) || publicationFilters.find(filter => filter.panel && !filter.panel.classList.contains('hidden'))
    || publicationFilters.find(filter => filter.panel);

if (initialPublicationFilter) selectPublicationFilter(initialPublicationFilter);

// Progressive enhancement: a failed script request must not hide research.
// Enable the disclosure/filter presentation only once all handlers are ready.
if (pubToggleBtn && pubFullList && initialPublicationFilter) {
    pubFullList.closest('#publications')?.classList.add('publications-enhanced');
}

// Open the native print dialog for patient home exercise programs.
const printProgramButtons = Array.from(document.querySelectorAll('[data-print-program]'));
const printProgramStatus = document.getElementById('printStatus');

let printProgramResetTimer = null;

function resetPrintProgramState(announce = false) {
    if (printProgramResetTimer) {
        window.clearTimeout(printProgramResetTimer);
        printProgramResetTimer = null;
    }

    document.body.classList.remove('is-printing');
    printProgramButtons.forEach(button => {
        button.disabled = false;
        button.removeAttribute('aria-busy');
    });

    if (announce && printProgramStatus) {
        printProgramStatus.textContent = 'Print dialog closed. Your program is ready on the page.';
    }
}

function openPrintProgram(button) {
    if (typeof window.print !== 'function') {
        if (printProgramStatus) {
            printProgramStatus.textContent = 'Printing is unavailable in this browser. Use the browser menu and choose Print.';
        }
        return;
    }

    document.body.classList.add('is-printing');
    printProgramButtons.forEach(printButton => {
        printButton.disabled = true;
        printButton.setAttribute('aria-busy', 'true');
    });

    if (printProgramStatus) {
        printProgramStatus.textContent = 'Print dialog opened. Choose a printer or Save as PDF.';
    }

    try {
        const printRequest = new CustomEvent('hep:print-request', { cancelable: true });
        if (!document.dispatchEvent(printRequest)) return;
        window.print();
    } catch {
        if (printProgramStatus) {
            printProgramStatus.textContent = 'The print dialog could not open. Use the browser menu and choose Print.';
        }
    } finally {
        printProgramResetTimer = window.setTimeout(() => resetPrintProgramState(false), 500);
    }
}

printProgramButtons.forEach(button => {
    button.addEventListener('click', () => openPrintProgram(button));
});

// Print the complete page, including disclosures and cards the visitor has
// not scrolled to yet. Restore only disclosures opened for this print session.
const printOpenedDisclosures = new Set();

function openDisclosuresForPrint() {
    document.querySelectorAll('details:not([open]):not([data-page-jump])').forEach(disclosure => {
        disclosure.open = true;
        printOpenedDisclosures.add(disclosure);
    });
}

function restoreDisclosuresAfterPrint() {
    printOpenedDisclosures.forEach(disclosure => {
        disclosure.open = false;
    });
    printOpenedDisclosures.clear();
}

window.addEventListener('beforeprint', () => {
    document.body.classList.add('is-printing');
    if (fadeElements.length) revealFadeElementsImmediately();
    openDisclosuresForPrint();
});
window.addEventListener('afterprint', () => {
    restoreDisclosuresAfterPrint();
    resetPrintProgramState(true);
});

// Privacy-conscious video companions for home exercise programs.
//
// YouTube is contacted only after a visitor explicitly loads a player.
const videoResources = Array.from(document.querySelectorAll('[data-video-resource]'));
const youtubeVideoIdPattern = /^[A-Za-z0-9_-]{11}$/;
const videoLoadTimeoutMilliseconds = 15000;
let youtubeIframeApiPromise;

function loadYoutubeIframeApi() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (youtubeIframeApiPromise) return youtubeIframeApiPromise;

    youtubeIframeApiPromise = new Promise((resolve, reject) => {
        const existingScript = document.getElementById('youtube-iframe-api');
        existingScript?.remove();

        const previousReadyHandler = window.onYouTubeIframeAPIReady;
        const script = document.createElement('script');
        script.id = 'youtube-iframe-api';
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;

        window.onYouTubeIframeAPIReady = () => {
            if (typeof previousReadyHandler === 'function') previousReadyHandler();
            resolve(window.YT);
        };

        script.addEventListener('error', () => {
            window.onYouTubeIframeAPIReady = previousReadyHandler;
            youtubeIframeApiPromise = undefined;
            script.remove();
            reject(new Error('The YouTube player API could not load.'));
        }, { once: true });

        document.head.append(script);
    });

    return youtubeIframeApiPromise;
}

function loadVideoResource(resource) {
    const videoId = resource.dataset.videoId;
    const videoTitle = resource.dataset.videoTitle;
    const stage = resource.querySelector('[data-video-stage]');
    const status = resource.closest('.video-section')?.querySelector('[data-video-status]');
    const loadButton = resource.querySelector('[data-load-video]');

    if (!youtubeVideoIdPattern.test(videoId || '') || !videoTitle || !stage) {
        if (status) status.textContent = 'The embedded player is unavailable. Use the Watch on YouTube link below.';
        return;
    }

    if (resource.dataset.videoLoading === 'true') return;

    const facade = stage.firstElementChild?.cloneNode(true);
    let needsFocusRecovery = false;
    let focusRecoveryFrame = 0;

    const cancelFocusRecovery = () => {
        needsFocusRecovery = false;
    };

    const preserveFocusWithin = element => {
        if (!element?.contains(document.activeElement)) return;
        needsFocusRecovery = true;
        document.addEventListener('focusin', cancelFocusRecovery, { capture: true, once: true });
    };

    const recoverFocus = getTarget => {
        window.cancelAnimationFrame(focusRecoveryFrame);
        if (!needsFocusRecovery) return;

        focusRecoveryFrame = window.requestAnimationFrame(() => {
            document.removeEventListener('focusin', cancelFocusRecovery, true);
            if (!needsFocusRecovery) return;
            needsFocusRecovery = false;

            if (document.activeElement !== document.body || !document.hasFocus()) return;
            const target = getTarget();
            if (target?.isConnected) target.focus({ preventScroll: true });
        });
    };

    // Replacing the load button drops its focus. A subsequent focus change ends recovery.
    preserveFocusWithin(loadButton);
    resource.dataset.videoLoading = 'true';
    resource.classList.add('is-loading');
    stage.setAttribute('aria-busy', 'true');

    if (loadButton) {
        loadButton.disabled = true;
        loadButton.setAttribute('aria-disabled', 'true');
    }
    if (status) status.textContent = 'Loading the YouTube video player.';

    const parameters = new URLSearchParams({
        cc_load_policy: '1',
        cc_lang_pref: 'en',
        enablejsapi: '1',
        hl: 'en',
        playsinline: '1',
        rel: '0'
    });
    if (location.protocol === 'http:' || location.protocol === 'https:') {
        parameters.set('origin', location.origin);
    }
    const startSeconds = Number.parseInt(resource.dataset.videoStart || '', 10);
    const endSeconds = Number.parseInt(resource.dataset.videoEnd || '', 10);

    if (
        Number.isInteger(startSeconds)
        && Number.isInteger(endSeconds)
        && startSeconds >= 0
        && endSeconds > startSeconds
    ) {
        parameters.set('start', String(startSeconds));
        parameters.set('end', String(endSeconds));
    }

    const iframe = document.createElement('iframe');
    iframe.className = 'video-frame';
    iframe.width = '560';
    iframe.height = '315';
    iframe.src = `https://www.youtube-nocookie.com/embed/${videoId}?${parameters.toString()}`;
    iframe.title = `${videoTitle} | E3 Rehab`;
    iframe.loading = 'lazy';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    iframe.allow = 'encrypted-media; picture-in-picture; web-share';
    iframe.allowFullscreen = true;

    let loadState = 'loading';
    let loadTimeout;
    let player;

    const finishLoad = () => {
        if (loadState !== 'loading') return;
        loadState = 'ready';
        window.clearTimeout(loadTimeout);
        delete resource.dataset.videoLoading;
        resource.classList.remove('is-loading');
        resource.classList.add('is-loaded');
        stage.removeAttribute('aria-busy');
        if (status) status.textContent = 'YouTube video player loaded.';
        recoverFocus(() => player?.getIframe?.() || iframe);
    };

    const restoreFacade = () => {
        if (loadState === 'failed') return;
        loadState = 'failed';
        window.clearTimeout(loadTimeout);
        preserveFocusWithin(stage);
        try {
            player?.destroy();
        } catch {
            // The iframe may already be unavailable after a failed navigation.
        }
        if (!window.YT?.Player) {
            youtubeIframeApiPromise = undefined;
            document.getElementById('youtube-iframe-api')?.remove();
        }
        delete resource.dataset.videoLoading;
        resource.classList.remove('is-loading', 'is-loaded');
        stage.removeAttribute('aria-busy');

        let retryButton;
        if (facade) {
            stage.replaceChildren(facade);
            retryButton = resource.querySelector('[data-load-video]');
            if (retryButton) {
                const retryLabel = retryButton.querySelector('span:last-child');
                if (retryLabel) retryLabel.textContent = 'Retry video player';
                retryButton.disabled = false;
                retryButton.removeAttribute('aria-disabled');
                retryButton.addEventListener('click', () => loadVideoResource(resource));
            }
        } else {
            stage.replaceChildren();
        }

        if (status) {
            status.textContent = 'The embedded player could not load. Retry or use the Watch on YouTube link below.';
        }
        recoverFocus(() => retryButton);
    };

    stage.replaceChildren(iframe);
    loadTimeout = window.setTimeout(restoreFacade, videoLoadTimeoutMilliseconds);

    loadYoutubeIframeApi()
        .then(YT => {
            if (loadState !== 'loading') return;
            player = new YT.Player(iframe, {
                events: {
                    onReady: finishLoad,
                    onError: restoreFacade
                }
            });
        })
        .catch(restoreFacade);
}

videoResources.forEach(resource => {
    const loadButton = resource.querySelector('[data-load-video]');
    if (!loadButton) return;
    loadButton.addEventListener('click', () => loadVideoResource(resource));
});

// Exercise-library search, athlete focus, and body-region filter
//
// Every program remains visible in the source. The controls appear only after
// the complete search, radio group, and card set have been verified and wired.
// Search terms stay in this page only. They are not stored, added to the URL,
// or included in analytics.
const programFilter = document.querySelector('[data-program-filter]');
const programFilterStatus = programFilter?.querySelector('[data-program-filter-status]');
const programSearchInput = programFilter?.querySelector('[data-program-search]');
const programSearchInputWrap = programSearchInput?.closest('.hep-search-input-wrap');
const programSearchClear = programFilter?.querySelector('[data-program-search-clear]');
const programSearchHint = programFilter?.querySelector('[data-program-search-hint]');
const programSearchBrowse = programFilter?.querySelector('[data-program-search-browse]');
const programSearchSpelling = programFilter?.querySelector('[data-program-search-spelling]');
const programResultsJump = programFilter?.querySelector('[data-program-results-jump]');
const programAudienceFilter = programFilter?.querySelector('[data-program-audience-filter]');
const programAudienceCount = programFilter?.querySelector('[data-program-audience-count]');
const programResetButton = document.querySelector('[data-program-reset]');
const programEmptyState = document.querySelector('[data-program-empty]');
const programFilterInputs = programFilter
    ? Array.from(programFilter.querySelectorAll('input[name="program-region"]'))
    : [];
const programGrid = document.getElementById('program-grid');
const allProgramCards = Array.from(document.querySelectorAll('#program-grid .program-card'));
const programCards = Array.from(document.querySelectorAll('#program-grid .program-card[data-program-region]'));
const athleteProgramCards = new Set(programCards.filter(card => (
    (card.dataset.programAudience || '').split(/\s+/).includes('athlete')
)));
const athleteProgramCount = athleteProgramCards.size;
const programRegionLabels = new Map([
    ['knee-thigh', 'knee and thigh'],
    ['shoulder', 'shoulder'],
    ['elbow', 'elbow'],
    ['hip', 'hip'],
    ['foot-ankle', 'foot and ankle'],
    ['hand-wrist', 'hand and wrist'],
    ['back', 'low back']
]);
const expectedProgramRegions = new Set(programRegionLabels.keys());
const inputRegions = new Set(programFilterInputs.map(input => input.value));
// Exercise-search helpers shared with the static validators.
const programSearchStopWords = new Set([
    'a', 'an', 'and', 'exercise', 'exercises', 'for', 'home', 'in', 'left', 'my', 'of', 'on', 'or', 'plan', 'plans',
    'physical', 'program', 'programs', 'pt', 'rehab', 'rehabilitation', 'right', 'routine', 'routines',
    'the', 'therapy', 'to', 'treatment', 'treatments', 'with'
]);
// Keep this vocabulary explicit: spelling and word-form alternatives help
// visitors find existing programs without inferring a diagnosis from symptoms.
// Qualifiers such as "rupture", "postoperative", and "child" still must match.
const programSearchAlternatives = new Map([
    ['ankles', ['ankle']],
    ['elbows', ['elbow']],
    ['feet', ['foot']],
    ['hands', ['hand']],
    ['hips', ['hip']],
    ['knees', ['knee']],
    ['shoulders', ['shoulder']],
    ['wrists', ['wrist']],
    ['sprained', ['sprain']],
    ['sprains', ['sprain']],
    ['strained', ['strain']],
    ['strains', ['strain']],
    ['torn', ['tear']],
    ['tears', ['tear']],
    ['steps', ['step']],
    ['strengthening', ['strength']],
    ['tendinitis', ['tendonitis']],
    ['tendinosis', ['tendinopathy', 'tendonitis']],
    ['quervains', ['quervain']],
    ['quervan', ['quervain']],
    ['achiles', ['achilles']],
    ['achillies', ['achilles']],
    ['meniscous', ['meniscus']],
    ['miniscus', ['meniscus']],
    ['patellafemoral', ['patellofemoral']],
    ['planter', ['plantar']],
    ['fascitis', ['fasciitis']],
    ['faciitis', ['fasciitis']],
    ['fasciatis', ['fasciitis']],
    ['rotater', ['rotator']]
]);
const normalizeProgramSearch = value => String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']s\b/gi, 's')
    .toLowerCase()
    .replace(/\b(?:o\.\s*a|i\.\s*t)\b/g, abbreviation => abbreviation.replace(/[.\s]/g, ''))
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(athlete|sport)s\b/g, '$1')
    .replace(/\bfor runners\b/g, 'for runner')
    .replace(/\bknee cap\b/g, 'kneecap')
    .replace(/\bmid portion\b/g, 'midportion')
    .replace(/\bham string\b/g, 'hamstring')
    // A history of repeated sprains has its own guide. Keep a new sprain in acute care.
    .replace(/\b(?:recurrent|recurring|repeated) ankle sprains?\b/g, 'chronic ankle instability')
    .replace(/\brotator cup\b/g, 'rotator cuff')
    // Keep this published phrase together so "back pain" cannot match a heel guide.
    .replace(/\bback of (?:the |my )?heel\b/g, 'posteriorheel')
    .replace(/\bnon (operative|specific)\b/g, 'non$1')
    .replace(/\bpost ?op(?:erative)?\b/g, 'postoperative')
    .trim();
const createProgramSearchEntry = value => normalizeProgramSearch(value).split(' ');
const getProgramSearchTokens = value => createProgramSearchEntry(value)
    .filter(token => token && !programSearchStopWords.has(token));
// Match longer terms from the start of a word so clinical qualifiers such as
// "operative" and "nonoperative" remain distinct while visitors type.
const programSearchEntryMatches = (words, searchTokens) => searchTokens.every(token => (
    (token.length <= 2 ? words.includes(token) : words.some(word => word.startsWith(token)))
    || programSearchAlternatives.get(token)?.some(alternative => words.includes(alternative))
));
const createProgramSearchCard = (title, label, aliases, audience) => ({
    title: getProgramSearchTokens(title).join(' '),
    label: getProgramSearchTokens(label).join(' '),
    words: createProgramSearchEntry([title, label, aliases, audience].join(' '))
});
const programSearchRank = (entry, tokens) => {
    if (!tokens.length) return 0;
    const phrase = tokens.join(' ');
    if (phrase === entry.title) return 3;
    if (phrase === entry.label) return 2;
    // Page headings can reorder the title, e.g. "Return to sport after an ankle sprain".
    // Only rank cards that have already passed every query and filter constraint.
    const titleWords = entry.title.split(' ');
    return tokens.length > 1 && tokens.every(token => token === 'after' || titleWords.includes(token)) ? 1 : 0;
};
// End exercise-search helpers.

const programSearchIndex = new Map(programCards.map(card => [card, createProgramSearchCard(
    card.querySelector('h3')?.textContent,
    card.querySelector('.program-card-label')?.textContent,
    card.dataset.programSearch,
    card.dataset.programAudience
)]));
const hasCompleteProgramDiscovery = (
    programFilter instanceof HTMLFieldSetElement
    && programFilterStatus instanceof HTMLElement
    && programSearchInput instanceof HTMLInputElement
    && programSearchInputWrap instanceof HTMLElement
    && programSearchClear instanceof HTMLButtonElement
    && programGrid instanceof HTMLElement
    && programAudienceFilter instanceof HTMLInputElement
    && programAudienceFilter.type === 'checkbox'
    && programResetButton instanceof HTMLButtonElement
    && programEmptyState instanceof HTMLElement
    && programCards.length > 0
    && allProgramCards.length === programCards.length
    && programFilterInputs.length === expectedProgramRegions.size + 1
    && inputRegions.has('all')
    && [...expectedProgramRegions].every(region => inputRegions.has(region))
    && programCards.every(card => expectedProgramRegions.has(card.dataset.programRegion))
    && programCards.every(card => Boolean(card.dataset.programSearch?.trim()))
);

if (hasCompleteProgramDiscovery) {
    const regionBadges = programFilterInputs.map(input => ({
        region: input.value,
        badge: input.labels[0]?.querySelector('span')
    }));
    const updateProgramFilter = () => {
        const selectedInput = programFilterInputs.find(input => input.checked);
        const selectedRegion = selectedInput?.value || 'all';
        const searchTokens = getProgramSearchTokens(programSearchInput.value);
        const searchIsActive = searchTokens.length > 0;
        const athleteOnly = programAudienceFilter.checked;
        const ranks = new Map();
        const regionCounts = Object.fromEntries(programFilterInputs.map(input => [input.value, 0]));
        let matchingAthletes = 0;

        programCards.forEach(card => {
            const entry = programSearchIndex.get(card);
            const region = card.dataset.programRegion;
            const isAthlete = athleteProgramCards.has(card);
            const matchesRegion = selectedRegion === 'all' || region === selectedRegion;
            const matchesAudience = !athleteOnly || isAthlete;
            const matchesSearch = programSearchEntryMatches(entry.words, searchTokens);

            // Each count previews that choice with the other filters still applied.
            if (matchesSearch && matchesAudience) {
                regionCounts.all++;
                regionCounts[region]++;
            }
            if (matchesSearch && matchesRegion && isAthlete) matchingAthletes++;

            const isVisible = matchesRegion && matchesAudience && matchesSearch;
            card.hidden = !isVisible;
            if (isVisible) ranks.set(card, programSearchRank(entry, searchTokens));
        });
        regionBadges.forEach(({ region, badge }) => {
            if (badge) badge.textContent = String(regionCounts[region]);
        });
        if (programAudienceCount) programAudienceCount.textContent = `(${matchingAthletes})`;
        const visibleCount = ranks.size;

        // Use the same order for display, tab navigation and the jump shortcut.
        // Start from source order every time, including when clearing the search.
        const ordered = [...programCards].sort((a, b) => (ranks.get(b) || 0) - (ranks.get(a) || 0));
        ordered.forEach((card, index) => {
            const current = programGrid.children[index];
            if (current !== card) programGrid.insertBefore(card, current);
        });

        if (!athleteOnly && selectedRegion === 'all' && !searchIsActive) {
            programFilterStatus.textContent = `Showing all ${programCards.length} programs.`;
        } else if (athleteOnly && selectedRegion === 'all' && !searchIsActive) {
            programFilterStatus.textContent = `Showing ${visibleCount} of ${athleteProgramCount} athlete programs.`;
        } else if (athleteOnly && selectedRegion === 'all') {
            programFilterStatus.textContent = `Showing ${visibleCount} of ${athleteProgramCount} athlete programs matching your search.`;
        } else if (!athleteOnly && selectedRegion === 'all') {
            programFilterStatus.textContent = `Showing ${visibleCount} of ${programCards.length} programs matching your search.`;
        } else if (athleteOnly && searchIsActive) {
            programFilterStatus.textContent = `Showing ${visibleCount} of ${athleteProgramCount} athlete programs for ${programRegionLabels.get(selectedRegion)} matching your search.`;
        } else if (athleteOnly) {
            programFilterStatus.textContent = `Showing ${visibleCount} of ${athleteProgramCount} athlete programs for ${programRegionLabels.get(selectedRegion)}.`;
        } else if (searchIsActive) {
            programFilterStatus.textContent = `Showing ${visibleCount} of ${programCards.length} programs for ${programRegionLabels.get(selectedRegion)} matching your search.`;
        } else {
            programFilterStatus.textContent = `Showing ${visibleCount} of ${programCards.length} programs for ${programRegionLabels.get(selectedRegion)}.`;
        }

        programSearchClear.hidden = programSearchInput.value.length === 0;
        programSearchInputWrap.classList.toggle('has-search-value', programSearchInput.value.length > 0);
        programResetButton.hidden = !athleteOnly && selectedRegion === 'all' && !searchIsActive;
        programEmptyState.hidden = visibleCount !== 0;
        if (programSearchHint) programSearchHint.hidden = visibleCount !== 0;
        // Offer an explicit area choice only for these unqualified phrases.
        // Never drop extra words from an unmatched injury or patient description.
        const phrase = normalizeProgramSearch(programSearchInput.value);
        if (programSearchBrowse) {
            programSearchBrowse.hidden = visibleCount !== 0 || !/^(?:my knee hurts|sore knee|aching knee)$/.test(phrase);
        }
        if (programSearchSpelling) {
            programSearchSpelling.hidden = visibleCount === 0 || !/^plantar (?:fascitis|faciitis|fasciatis)$/.test(phrase);
        }
        if (programResultsJump) {
            programResultsJump.parentElement.hidden = !searchIsActive || visibleCount === 0;
            programResultsJump.textContent = `View ${visibleCount} matching program${visibleCount === 1 ? '' : 's'}`;
        }
    };

    const focusFirstProgramResult = () => {
        const firstResult = programGrid.querySelector('.program-card:not([hidden])');
        if (!firstResult) return;
        firstResult.focus({ preventScroll: true });
        firstResult.scrollIntoView({ block: 'center' });
    };

    programResultsJump?.addEventListener('click', focusFirstProgramResult);
    programSearchBrowse?.addEventListener('click', () => {
        programFilterInputs.find(input => input.value === 'knee-thigh').checked = true;
        programSearchInput.value = '';
        updateProgramFilter();
        focusFirstProgramResult();
    });
    programSearchSpelling?.addEventListener('click', () => {
        programSearchInput.value = 'plantar fasciitis';
        updateProgramFilter();
        programSearchInput.focus();
    });
    programFilterInputs.forEach(input => {
        input.addEventListener('change', updateProgramFilter);
        input.addEventListener('focus', () => {
            // Keyboard focus lands on a visually hidden radio. Keep its label in view.
            if (input.matches(':focus-visible')) {
                input.labels[0]?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            }
        });
    });
    const updateProgramAudience = () => {
        // Drop the incoming preset on opt-out so a reload won't reapply it.
        if (!programAudienceFilter.checked && location.hash === '#athlete-programs') {
            try {
                history.replaceState(history.state, '', location.pathname + location.search);
            } catch {
                // Keep filtering even when the browser prevents address changes.
            }
        }
        updateProgramFilter();
    };
    programAudienceFilter.addEventListener('change', updateProgramAudience);
    programSearchInput.addEventListener('input', updateProgramFilter);
    programSearchInput.addEventListener('search', updateProgramFilter);
    programSearchInput.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.isComposing && programSearchHint && !programSearchHint.hidden) {
            event.preventDefault();
            programSearchHint.focus();
            return;
        }
        if (event.key === 'Enter' && !event.isComposing && programResultsJump && !programResultsJump.parentElement.hidden) {
            event.preventDefault();
            focusFirstProgramResult();
            return;
        }
        if (event.key !== 'Escape' || !programSearchInput.value) return;
        event.preventDefault();
        programSearchInput.value = '';
        updateProgramFilter();
    });
    programSearchClear.addEventListener('click', () => {
        programSearchInput.value = '';
        updateProgramFilter();
        programSearchInput.focus();
    });
    programResetButton.addEventListener('click', () => {
        const hadMatches = programEmptyState.hidden;
        const allProgramsInput = programFilterInputs.find(input => input.value === 'all');
        if (allProgramsInput) allProgramsInput.checked = true;
        programAudienceFilter.checked = false;
        programSearchInput.value = '';
        updateProgramAudience();
        if (hadMatches) focusFirstProgramResult();
        else programSearchInput.focus();
    });

    // Apply a sports guide's preset on arrival. On Back/Forward the browser
    // restores the visitor's own choices, sometimes after this script runs.
    const navigation = performance.getEntriesByType('navigation')[0];
    if (location.hash === '#athlete-programs' && navigation?.type !== 'back_forward') {
        programAudienceFilter.checked = true;
    }
    window.addEventListener('hashchange', () => {
        if (location.hash !== '#athlete-programs') return;
        programAudienceFilter.checked = true;
        updateProgramFilter();
    });
    window.addEventListener('pageshow', () => window.setTimeout(updateProgramFilter, 0));
    updateProgramFilter();
    programFilter.hidden = false;
    // Keep inbound sports links usable even when the controls never initialize.
    const athleteFallback = document.querySelector('[data-athlete-fallback]');
    const athleteToggle = programAudienceFilter.closest('.hep-athlete-toggle');
    if (athleteFallback && athleteToggle) {
        athleteFallback.remove();
        athleteToggle.id = 'athlete-programs';
    }
}

// Keep scheduling available as the page moves from the opening action to
// the appointment section. Staff tools and the error page have no opener.
const callBarOpening = document.querySelector('.hero, .landing-hero, .court-cover, .pt-cover, .research-lead');
const callBarClosing = document.querySelector('.conversion-band, #contact, .court-visit, .pt-page #visit')
    || document.querySelector('footer');

if (callBarOpening && callBarClosing && 'IntersectionObserver' in window) {
    const openingPhone = callBarOpening.querySelector('a[href^="tel:"]');
    const openingTarget = openingPhone || callBarOpening.querySelector('h1') || callBarOpening;
    const closingPhone = callBarClosing.querySelector('a[href^="tel:"]');
    const phoneIcon = '<span class="material-symbols-outlined" data-icon="call" aria-hidden="true"></span>';

    // Keep a shortcut outside the collapsed menu on tablets and on pages
    // that open with exercise or reading tools instead of a call button.
    const navPhone = navLinks?.querySelector('a.nav-appointment');
    if (navPhone && navToggle) {
        const shortcut = navPhone.cloneNode(false);
        shortcut.className = 'nav-call';
        // On short phones the opening action can be below the fold.
        if (openingPhone) {
            new IntersectionObserver(entries => {
                shortcut.classList.toggle('nav-call-intro', !entries[entries.length - 1].isIntersecting);
            }, { rootMargin: '1000000px 0px -36px 0px' }).observe(openingPhone);
        } else {
            shortcut.classList.add('nav-call-intro');
        }
        shortcut.innerHTML = phoneIcon + '<span>Call 310-319-1234</span>';
        navToggle.before(shortcut);
    }

    const callBar = document.createElement('div');
    callBar.className = 'mobile-call-bar';
    callBar.setAttribute('role', 'region');
    callBar.setAttribute('aria-label', 'Call to schedule');
    callBar.innerHTML = '<div class="mobile-scheduling">'
        + '<a href="tel:+13103191234" data-analytics-location="mobile_sticky" aria-label="Call 310-319-1234 to schedule with Dr. Swisher">'
        + phoneIcon + '<strong>Call<span> 310-319-1234</span></strong></a>'
        + '<a href="https://cloud.h.uclahealth.org/appointment-request?utm_campaign=enterprise_aq_request-appointment&amp;utm_content=make-an-appointment&amp;utm_medium=landing-page&amp;utm_source=uclah_organic"'
        + ' data-analytics-location="mobile_sticky" target="_blank" rel="noopener noreferrer" aria-label="Request online with UCLA Health (opens in a new tab)">Request online</a>'
        + '</div>';
    document.body.append(callBar);

    let isOpeningPassed = false;
    let isClosingReached = false;
    const updateCallBar = () => {
        const isVisible = isOpeningPassed && !isClosingReached;
        callBar.classList.toggle('is-visible', isVisible);
        document.documentElement.classList.toggle('call-bar-visible', isVisible);
    };

    // Include the space below the screen so a phone button that is initially
    // below the fold never counts as having scrolled behind the fixed header.
    new IntersectionObserver(entries => {
        isOpeningPassed = !entries[entries.length - 1].isIntersecting;
        updateCallBar();
    }, { rootMargin: '-78px 0px 1000000px 0px' }).observe(openingTarget);

    // Retire the bar once the closing phone action has room on screen.
    // Extending the observed area upward also handles jumps to the footer.
    new IntersectionObserver(entries => {
        isClosingReached = entries[entries.length - 1].isIntersecting;
        updateCallBar();
    }, { rootMargin: closingPhone ? '1000000px 0px -72px 0px' : '1000000px 0px 0px 0px' }).observe(closingPhone || callBarClosing);
}

// Privacy-safe action measurement
//
// This site records one minimal path-only page-load event plus selected actions:
// choosing a phone link, UCLA Health appointment request, clinic location,
// directions, official profile, exercise-program print, referral instructions,
// optional exercise video, HERO store link or HERO QR link.
// Events never include a phone number, destination
// URL, link text, query string, referrer, video ID, or page contents.
const ANALYTICS_PRODUCTION_HOSTS = new Set([
    'jeremyswishermd.com',
    'www.jeremyswishermd.com'
]);
const ANALYTICS_EXPLICIT_EVENTS = new Set([
    'exercise_program_print',
    'exercise_video_load',
    'referral_instructions_click'
]);
const ANALYTICS_LOCATIONS = new Set([
    'page',
    'navigation',
    'hero',
    'patient',
    'final_cta',
    'sidebar',
    'contact',
    'referral',
    'footer',
    'content',
    'mobile_sticky'
]);
const ANALYTICS_IGNORED_METRICS = [
    'referrer',
    'utm',
    'country',
    'session',
    'timeonpage',
    'scrolled',
    'useragent',
    'screensize',
    'viewportsize',
    'language'
].join(',');

function hasAnalyticsPrivacySignal() {
    if (navigator.globalPrivacyControl === true) return true;

    const doNotTrackSignals = [
        navigator.doNotTrack,
        window.doNotTrack,
        navigator.msDoNotTrack
    ];

    return doNotTrackSignals.some(value => (
        value === '1' || value === 1 || value === 'yes'
    ));
}

function analyticsPagePath() {
    if (document.body?.classList.contains('not-found-page')) return '/404/';

    const path = window.location.pathname.replace(/\/{2,}/g, '/');
    return path.startsWith('/') ? path : '/';
}

function analyticsLocationForElement(element) {
    const explicitLocation = element.dataset.analyticsLocation;
    if (ANALYTICS_LOCATIONS.has(explicitLocation)) return explicitLocation;

    if (element.closest('#navbar')) return 'navigation';
    if (element.closest('.landing-hero, .hero')) return 'hero';
    if (element.closest('.patient-card')) return 'patient';
    if (element.closest('.conversion-band')) return 'final_cta';
    if (element.closest('.landing-sidebar, aside')) return 'sidebar';
    if (element.closest('.referral-card, section#referrals .clinician-panel')) return 'referral';
    if (element.closest('.contact-card, #contact')) return 'contact';
    if (element.closest('footer')) return 'footer';
    return 'content';
}

const HERO_APP_STORE = 'https://apps.apple.com/us/app/hero-recovery-performance/id6826496101';
const HERO_QR_PAGES = new Map([
    ['#home', '/'],
    ['#research', '/research/'],
    ['#travel', '/athlete-travel/']
]);
const HERO_LINK_PAGES = new Set([...HERO_QR_PAGES.values(), '/basketball-medicine/', '/pickleball-medicine/']);

function heroSourcePath() {
    const path = analyticsPagePath().replace(/\/index\.html$/, '/');
    const canonical = path.endsWith('/') ? path : path + '/';
    return HERO_LINK_PAGES.has(canonical) ? canonical : null;
}

function siteActionEventName(element) {
    const explicitEvent = element.dataset.analyticsEvent;
    if (ANALYTICS_EXPLICIT_EVENTS.has(explicitEvent)) return explicitEvent;

    if (!(element instanceof HTMLAnchorElement)) return null;

    const rawHref = element.getAttribute('href')?.trim();
    if (!rawHref) return null;
    if (rawHref.toLowerCase().startsWith('tel:')) return 'call_click';

    try {
        const destination = new URL(rawHref, window.location.href);
        if (destination.href === HERO_APP_STORE && heroSourcePath()) return 'hero_app_store_click';
        const isUclaAppointmentRequest = destination.hostname === 'cloud.h.uclahealth.org'
            && destination.pathname === '/appointment-request';
        if (isUclaAppointmentRequest) return 'appointment_request_click';

        const currentPath = analyticsPagePath().replace(/\/+$/, '') || '/';
        const destinationPath = destination.pathname.replace(/\/+$/, '') || '/';
        const isInternalLocationPage = destination.origin === window.location.origin
            && destinationPath === '/locations'
            && currentPath !== '/locations';
        if (isInternalLocationPage) return 'location_page_click';

        const isGoogleMapsHost = destination.hostname === 'www.google.com'
            || destination.hostname === 'google.com'
            || destination.hostname === 'maps.google.com';
        const isGoogleMapsDirections = isGoogleMapsHost
            && (destinationPath === '/maps' || destinationPath.startsWith('/maps/'));
        if (isGoogleMapsDirections) return 'directions_click';

        const isUclaHealth = destination.hostname === 'www.uclahealth.org'
            || destination.hostname === 'uclahealth.org';
        if (!isUclaHealth) return null;

        if (destinationPath === '/providers/jeremy-swisher') return 'official_profile_click';
        if (destinationPath.startsWith('/locations/')) return 'directions_click';
        return null;
    } catch {
        return null;
    }
}

function measurePageView() {
    if (typeof window.sa_event !== 'function') return;

    try {
        window.sa_event('page_view', {
            page: analyticsPagePath(),
            cta_location: 'page'
        });
    } catch {
        // Measurement must never interrupt the page experience.
    }
}

function loadSiteAnalytics() {
    if (!ANALYTICS_PRODUCTION_HOSTS.has(window.location.hostname)) return false;
    if (hasAnalyticsPrivacySignal()) return false;
    if (document.body?.classList.contains('not-found-page')) return false;
    if (document.querySelector('script[data-site-analytics]')) return true;

    window.sa_event = window.sa_event || function queueSimpleAnalyticsEvent(...args) {
        window.sa_event.q = window.sa_event.q || [];
        window.sa_event.q.push(args);
    };

    const analyticsScript = document.createElement('script');
    analyticsScript.async = true;
    analyticsScript.src = 'https://scripts.simpleanalyticscdn.com/sri/v11.js';
    analyticsScript.integrity = 'sha384-rfv15RJy1bBYZ1Mf4xizO26jorXb2myipCvHXy4rkG0SuEET96S+m0sTzu5vfbSI';
    analyticsScript.crossOrigin = 'anonymous';
    analyticsScript.referrerPolicy = 'no-referrer';
    analyticsScript.dataset.siteAnalytics = 'true';
    analyticsScript.dataset.autoCollect = 'false';
    analyticsScript.dataset.hostname = 'jeremyswishermd.com';
    analyticsScript.dataset.ignoreMetrics = ANALYTICS_IGNORED_METRICS;
    document.head.appendChild(analyticsScript);
    return true;
}

function measureSiteAction(event) {
    if (!(event.target instanceof Element)) return;
    if (event.type === 'auxclick' && event.button !== 1) return;

    const actionElement = event.target.closest('[data-analytics-event], a[href]');
    if (!actionElement) return;

    const eventName = siteActionEventName(actionElement);
    if (!eventName || typeof window.sa_event !== 'function') return;

    const metadata = eventName === 'hero_app_store_click' ? {
        page: heroSourcePath(),
        cta_location: actionElement.classList.contains('hero-store') ? 'badge' : 'inline'
    } : {
        page: analyticsPagePath(),
        cta_location: analyticsLocationForElement(actionElement)
    };
    const canWaitForMeasurement = event.type === 'click'
        && event.button === 0
        && !event.defaultPrevented
        && !event.metaKey
        && !event.ctrlKey
        && !event.shiftKey
        && !event.altKey
        && actionElement instanceof HTMLAnchorElement
        && (actionElement.protocol === 'http:' || actionElement.protocol === 'https:')
        && (!actionElement.target || actionElement.target.toLowerCase() === '_self')
        && window.sa_loaded === true;

    try {
        if (canWaitForMeasurement) {
            let navigationStarted = false;
            const continueNavigation = () => {
                if (navigationStarted) return;
                navigationStarted = true;
                // Respect the store link's noreferrer policy. A detached copy
                // avoids firing the document-level measurement handler twice.
                if (eventName === 'hero_app_store_click') actionElement.cloneNode(false).click();
                else window.location.href = actionElement.href;
            };
            // Arm navigation before measurement can throw or fail to call back.
            window.setTimeout(continueNavigation, 350);
            event.preventDefault();
            window.sa_event(eventName, metadata, continueNavigation);
            return;
        }

        window.sa_event(eventName, metadata);
    } catch {
        // Measurement must never interrupt the visitor's requested action.
    }
}

// The QR source is a short, fixed identifier. Never send a fragment, a
// destination supplied by the visitor, or a second page-view event.
function openHeroQr() {
    if (!ANALYTICS_PRODUCTION_HOSTS.has(window.location.hostname)) return;
    const page = HERO_QR_PAGES.get(window.location.hash);
    const forward = window.forwardHeroToStore;
    if (!page || hasAnalyticsPrivacySignal()) return forward();
    try {
        // Remove the entire query and fragment before loading the provider.
        window.history.replaceState(null, '', '/hero-download.html');
        if (!loadSiteAnalytics()) return forward();
        window.setTimeout(forward, 600);
        window.sa_event('hero_qr_open', { page, cta_location: 'qr' }, forward);
    } catch {
        forward();
    }
}

if (document.getElementById('hero-store-redirect') && window.location.pathname === '/hero-download.html') {
    openHeroQr();
} else if (loadSiteAnalytics()) {
    measurePageView();
    document.addEventListener('click', measureSiteAction, { capture: true });
    document.addEventListener('auxclick', measureSiteAction, { capture: true });
}
