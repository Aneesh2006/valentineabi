/* ============================================
   Valentine's Day Interactive Website
   script.js — All JavaScript functionality
   ============================================ */

(function () {
    'use strict';

    // ── Configuration ──────────────────────────────────
    const CONFIG = {
        petalInterval: 800,            // Normal petal spawn rate (ms)
        petalBurstInterval: 100,       // Burst petal spawn rate (ms)
        petalBurstDuration: 3000,      // Burst duration (ms)
        curtainFadeIn: 700,            // Time for curtain to fully cover screen (ms)
        curtainHold: 600,              // Time curtain stays fully opaque (ms)
        curtainFadeOut: 800,           // Time for curtain to fade away (ms)
        transitionDuration: 800,       // Section transition (ms)
        cardTransitionDuration: 1000,  // Card slide duration (ms)
        stuckOverlayDuration: 2500,    // "Stuck with me" display time (ms)
        confettiDuration: 3000,        // Confetti celebration length (ms)
    };

    // ── DOM References ─────────────────────────────────
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);

    const els = {
        body: document.body,
        petalsContainer: $('#petals-container'),
        petalBurstOverlay: $('#petal-burst-overlay'),

        // Sections
        heroSection: $('#hero-section'),
        cardsSection: $('#cards-section'),
        proposalSection: $('#proposal-section'),
        successSection: $('#success-section'),

        // Hero
        heroContinueBtn: $('#hero-continue-btn'),

        // Cards
        cardDeck: $('#card-deck'),
        cardNextBtn: $('#card-next-btn'),
        cardCounter: $('#card-counter'),

        // Proposal
        yesBtn: $('#yes-btn'),
        noBtn: $('#no-btn'),

        // Stuck overlay
        stuckOverlay: $('#stuck-overlay'),

        // Success (referenced for transition)
        successTitle: $('#success-title'),
    };

    // ── State ──────────────────────────────────────────
    let cardsData = [];
    let currentCardIndex = 0;
    let petalIntervalId = null;
    let petalBurstTimeoutId = null;
    let prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ── Initialization ─────────────────────────────────
    window.addEventListener('load', init);

    async function init() {
        // Load card data
        await loadCardData();

        // Start petals
        startPetals();

        // Bind events
        bindEvents();

        // Trigger hero entrance
        setTimeout(() => {
            els.body.classList.add('loaded');
        }, 100);
    }

    // ── Data Loading ───────────────────────────────────
    async function loadCardData() {
        try {
            const response = await fetch('part2display.json');
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            cardsData = data.cards || [];
        } catch (err) {
            console.warn('Could not load part2display.json, using fallback data.', err);
            // Fallback data so the site still works
            cardsData = [
                { id: 1, gif: '1.gif', text: 'Every moment with you is a gift.' },
                { id: 2, gif: '2.gif', text: 'You make my world brighter.' },
                { id: 3, gif: '3.gif', text: 'So here\'s my question...' },
            ];
        }
    }

    // ── Event Binding ──────────────────────────────────
    function bindEvents() {
        // Hero → Cards
        els.heroContinueBtn.addEventListener('click', transitionHeroToCards);

        // Card next
        els.cardNextBtn.addEventListener('click', handleCardNext);

        // Proposal buttons
        els.yesBtn.addEventListener('click', handleYes);

        // NO button — keyboard only (visually hidden)
        els.noBtn.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleNo();
            }
        });
        els.noBtn.addEventListener('click', (e) => {
            e.preventDefault();
            handleNo();
        });

        // Global keyboard shortcuts in proposal view
        document.addEventListener('keydown', (e) => {
            if (!els.proposalSection.classList.contains('visible-section')) return;
            if (e.key.toLowerCase() === 'y') handleYes();
            if (e.key.toLowerCase() === 'n') handleNo();
        });
    }

    // ── Section Transitions ────────────────────────────

    /**
     * Smoothly transitions between sections with a petal burst.
     * @param {HTMLElement} from   Section to hide
     * @param {HTMLElement} to     Section to show
     * @param {Function}    onDone Optional callback when transition completes
     * @param {boolean}     heavy  If true, use a heavy petal burst
     */
    function transitionSection(from, to, onDone, heavy = false) {
        // Trigger petal burst (fills the screen)
        triggerPetalBurst(heavy);

        // Phase 1: Curtain fades in, covering everything
        // After curtain is fully opaque, swap the sections behind it
        setTimeout(() => {
            // Hide old section
            from.classList.remove('visible-section');
            from.classList.add('hidden-section');
            from.style.display = 'none';

            // Prepare new section (still hidden behind curtain)
            to.style.display = '';
            void to.offsetHeight;
            to.classList.remove('hidden-section');
            to.classList.add('visible-section');

            if (onDone) onDone();
        }, CONFIG.curtainFadeIn + CONFIG.curtainHold / 2);

        // Phase 2: Curtain fades out is handled by triggerPetalBurst timing
    }

    // Hero → Cards
    function transitionHeroToCards() {
        transitionSection(els.heroSection, els.cardsSection, () => {
            buildCards();
            showCard(0);
        }, true);
    }

    // Cards → Proposal
    function transitionCardsToProposal() {
        transitionSection(els.cardsSection, els.proposalSection, () => {
            els.yesBtn.focus();
        }, true);
    }

    // Proposal → Success
    function transitionProposalToSuccess() {
        transitionSection(els.proposalSection, els.successSection, null, false);
    }

    // ── Part 2: Card System ────────────────────────────

    /** Build card DOM elements from data */
    function buildCards() {
        els.cardDeck.innerHTML = '';

        cardsData.forEach((card, index) => {
            const cardEl = document.createElement('div');
            cardEl.className = 'card card-waiting';
            cardEl.setAttribute('role', 'group');
            cardEl.setAttribute('aria-label', `Card ${index + 1} of ${cardsData.length}`);
            cardEl.dataset.index = index;

            // GIF image
            const img = document.createElement('img');
            img.className = 'card-gif';
            img.src = card.gif;
            img.alt = card.text;
            img.loading = 'lazy';
            img.draggable = false;

            // Error handling for missing GIFs
            img.onerror = function () {
                const placeholder = document.createElement('div');
                placeholder.className = 'card-gif-error';
                placeholder.innerHTML = '💕';
                placeholder.setAttribute('aria-label', 'Image placeholder');
                this.replaceWith(placeholder);
            };

            // Text
            const textEl = document.createElement('p');
            textEl.className = 'card-text';
            textEl.textContent = card.text;

            cardEl.appendChild(img);
            cardEl.appendChild(textEl);
            els.cardDeck.appendChild(cardEl);
        });

        updateCounter();
    }

    /** Show a specific card by index */
    function showCard(index) {
        const cards = $$('.card');
        if (!cards.length) return;

        cards.forEach((card, i) => {
            card.classList.remove('card-active', 'card-enter', 'card-exit', 'card-waiting');

            if (i === index) {
                // Incoming card: start from enter position, then animate to active
                card.classList.add('card-enter');
                // Force reflow
                void card.offsetHeight;
                requestAnimationFrame(() => {
                    card.classList.remove('card-enter');
                    card.classList.add('card-active');
                });
            } else if (i < index) {
                card.classList.add('card-exit');
            } else {
                card.classList.add('card-waiting');
            }
        });

        currentCardIndex = index;
        updateCounter();
        updateCardNextButton();
    }

    /** Advance to next card or transition to proposal */
    function handleCardNext() {
        if (currentCardIndex < cardsData.length - 1) {
            // No petal burst between cards — only on part transitions

            // Exit current card
            const cards = $$('.card');
            const currentCard = cards[currentCardIndex];
            if (currentCard) {
                currentCard.classList.remove('card-active');
                currentCard.classList.add('card-exit');
            }

            // Brief pause then show next
            setTimeout(() => {
                showCard(currentCardIndex + 1);
            }, 250);
        } else {
            // Last card → Proposal
            transitionCardsToProposal();
        }
    }

    /** Update the card counter display */
    function updateCounter() {
        if (els.cardCounter) {
            els.cardCounter.textContent = `${currentCardIndex + 1} / ${cardsData.length}`;
        }
    }

    /** Update card next button text for last card */
    function updateCardNextButton() {
        if (currentCardIndex === cardsData.length - 1) {
            els.cardNextBtn.innerHTML = `
                CONTINUE
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
                </svg>
            `;
        } else {
            els.cardNextBtn.innerHTML = `
                NEXT
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="9 18 15 12 9 6"></polyline>
                </svg>
            `;
        }
    }

    // ── Part 3: Proposal Interactions ──────────────────

    function handleYes() {
        // Prevent double-firing
        els.yesBtn.disabled = true;

        // Fire confetti celebration
        fireConfetti();

        // Transition to success
        transitionProposalToSuccess();
    }

    function handleNo() {
        // Show the "stuck with me" overlay
        els.stuckOverlay.classList.add('active');

        // Auto-dismiss and stay on the same page
        setTimeout(() => {
            els.stuckOverlay.classList.remove('active');
        }, CONFIG.stuckOverlayDuration);
    }

    // ── Confetti System ────────────────────────────────
    function fireConfetti() {
        if (typeof confetti === 'undefined') return;

        const duration = CONFIG.confettiDuration;
        const animationEnd = Date.now() + duration;
        const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 200 };
        const colors = ['#7B3B46', '#E6C7A8', '#FFCDD6', '#FFF9F7'];

        const randomInRange = (min, max) => Math.random() * (max - min) + min;

        const interval = setInterval(() => {
            const timeLeft = animationEnd - Date.now();
            if (timeLeft <= 0) return clearInterval(interval);

            const particleCount = 50 * (timeLeft / duration);

            confetti(Object.assign({}, defaults, {
                particleCount,
                origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 },
                colors,
            }));
            confetti(Object.assign({}, defaults, {
                particleCount,
                origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 },
                colors,
            }));
        }, 250);

        // Also intensify petals during celebration
        triggerPetalBurst(true);
    }

    // ── Petal Animation System ─────────────────────────

    function startPetals() {
        if (prefersReducedMotion) return;

        petalIntervalId = setInterval(() => {
            createPetal();
        }, CONFIG.petalInterval);
    }

    function createPetal(burst = false) {
        if (prefersReducedMotion) return;

        const petal = document.createElement('div');
        petal.classList.add('petal');

        const size = Math.random() * 12 + 8;  // 8–20px
        const left = Math.random() * 100;
        const duration = burst ? (Math.random() * 3 + 2) : (Math.random() * 5 + 5);
        const delay = burst ? (Math.random() * 0.3) : (Math.random() * 2);
        const hueShift = Math.random() > 0.7; // Occasionally use dustgold

        petal.style.width = `${size}px`;
        petal.style.height = `${size}px`;
        petal.style.left = `${left}vw`;
        petal.style.animationDuration = `${duration}s`;
        petal.style.animationDelay = `${delay}s`;

        if (hueShift) {
            petal.style.backgroundColor = 'var(--dustgold)';
            petal.style.opacity = '0.4';
        }

        els.petalsContainer.appendChild(petal);

        // Cleanup after animation completes
        setTimeout(() => {
            petal.remove();
        }, (duration + delay) * 1000 + 200);
    }

    /**
     * Trigger a burst of petals for transitions.
     * @param {boolean} heavy If true, spawn more petals and show overlay
     */
    function triggerPetalBurst(heavy = false) {
        if (prefersReducedMotion) return;

        const totalCurtainTime = CONFIG.curtainFadeIn + CONFIG.curtainHold + CONFIG.curtainFadeOut;

        // ── Full-screen petal curtain ──
        // Activate the opaque overlay (covers the entire screen)
        if (els.petalBurstOverlay) {
            els.petalBurstOverlay.classList.add('active');

            // Hold the curtain, then fade it out
            setTimeout(() => {
                els.petalBurstOverlay.classList.remove('active');
            }, CONFIG.curtainFadeIn + CONFIG.curtainHold);
        }

        // Spawn a massive wave of petals that fill the viewport
        const count = heavy ? 120 : 60;
        const staggerDelay = heavy ? 15 : 30;

        for (let i = 0; i < count; i++) {
            setTimeout(() => {
                createPetal(true);
            }, i * staggerDelay);
        }

        // Also temporarily increase petal spawn rate
        if (petalIntervalId) clearInterval(petalIntervalId);

        const burstInterval = setInterval(() => {
            createPetal(true);
        }, CONFIG.petalBurstInterval);

        // Clear burst timeout if one is already active
        if (petalBurstTimeoutId) clearTimeout(petalBurstTimeoutId);

        petalBurstTimeoutId = setTimeout(() => {
            clearInterval(burstInterval);
            // Restore normal rate
            petalIntervalId = setInterval(() => {
                createPetal();
            }, CONFIG.petalInterval);
        }, totalCurtainTime);
    }

    // ── Reduced Motion Listener ────────────────────────
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
        prefersReducedMotion = e.matches;
        if (prefersReducedMotion) {
            // Stop petals
            if (petalIntervalId) clearInterval(petalIntervalId);
            els.petalsContainer.innerHTML = '';
        } else {
            startPetals();
        }
    });

})();
