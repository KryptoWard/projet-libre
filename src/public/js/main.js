// Le suivi d’utilisabilité ne s’active que dans une session de test locale explicitement lancée.
(() => {
    const cleActivation = "fd_usability_test_enabled";
    const cleParticipant = "fd_usability_participant_code";

    try {
        const parametres = new URLSearchParams(window.location.search);
        if (parametres.get("usabilityTest") === "1") {
            sessionStorage.setItem(cleActivation, "1");
            const codeParticipant = parametres.get("participantId") || "";
            if (/^[A-Za-z0-9_-]{1,12}$/.test(codeParticipant)) {
                sessionStorage.setItem(cleParticipant, codeParticipant.toUpperCase());
            }
        }
        if (sessionStorage.getItem(cleActivation) !== "1") return;
    } catch (_error) {
        return;
    }

    fetch("/api/config", { cache: "no-store" })
        .then((response) => response.ok ? response.json() : null)
        .then((config) => {
            if (!config?.usabilityTestToolsEnabled) {
                sessionStorage.removeItem(cleActivation);
                sessionStorage.removeItem(cleParticipant);
                return;
            }
            if (document.querySelector("script[data-usability-tracker]")) return;

            const script = document.createElement("script");
            script.src = "/public/js/usability-tracker.js";
            script.dataset.usabilityTracker = "true";
            script.async = true;
            document.head.append(script);
        })
        .catch(() => {});
})();

try {
    const savedPrefs = JSON.parse(localStorage.getItem("fd_preferences") || "{}");
    if (savedPrefs && savedPrefs.theme === "light") {
        document.documentElement.dataset.theme = "light";
    }
} catch (_error) {}

const navToggle = document.querySelector(".nav-toggle");
const topbarMenus = document.querySelector("#topbar-menus");

if (navToggle && topbarMenus) {
    if (!navToggle.querySelector(".burger-icon")) {
        const labelText = navToggle.textContent.trim() || "Menu";
        navToggle.textContent = "";
        const iconSpan = document.createElement("span");
        iconSpan.className = "burger-icon";
        iconSpan.setAttribute("aria-hidden", "true");
        const labelSpan = document.createElement("span");
        labelSpan.className = "nav-toggle-label";
        labelSpan.textContent = labelText;
        navToggle.append(iconSpan, labelSpan);
    }

    function setMenuOpen(isOpen) {
        topbarMenus.classList.toggle("is-open", isOpen);
        navToggle.setAttribute("aria-expanded", String(isOpen));
        navToggle.setAttribute("aria-label", isOpen ? "Fermer le menu" : "Ouvrir le menu");
    }

    navToggle.addEventListener("click", (event) => {
        event.stopPropagation();
        const isOpen = !topbarMenus.classList.contains("is-open");
        setMenuOpen(isOpen);
    });

    topbarMenus.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => {
            setMenuOpen(false);
        });
    });

    document.addEventListener("click", (event) => {
        if (!topbarMenus.classList.contains("is-open")) return;
        if (!topbarMenus.contains(event.target) && !navToggle.contains(event.target)) {
            setMenuOpen(false);
        }
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && topbarMenus.classList.contains("is-open")) {
            setMenuOpen(false);
            navToggle.focus();
        }
    });

    window.addEventListener("resize", () => {
        if (window.innerWidth > 1060 && !navToggle.classList.contains("burger-always")) {
            setMenuOpen(false);
        }
    });
}

const currentFile = window.location.pathname.split("/").pop() || "index.html";
document.querySelectorAll(".site-topbar nav a, .topbar nav a").forEach((link) => {
    const href = link.getAttribute("href");
    if (href === currentFile) {
        link.classList.add("is-active");
        link.setAttribute("aria-current", "page");
    }
});

const authReady = fetch("/api/auth/me", { credentials: "same-origin" })
    .then((reponse) => reponse.ok ? reponse.json() : null)
    .then((resultat) => resultat?.user || null)
    .catch(() => null);

window.fdAuthReady = authReady;

const GRADE_LABELS = {
    staff: "Staff",
    clan_leader: "Chef de clan",
    clan_member: "Membre de clan",
    builder: "Bâtisseur",
    collector: "Collectionneur",
    member: "Membre"
};

if (typeof ACHIEVEMENT_TITLES !== "undefined") {
    ACHIEVEMENT_TITLES.forEach((title) => {
        GRADE_LABELS[title.id] = title.label;
    });
}

const progressionReady = authReady.then((user) => {
    if (!user) return null;
    return fetch("/api/progression/me", { credentials: "same-origin" })
        .then((reponse) => reponse.ok ? reponse.json() : null)
        .catch(() => null);
});

window.fdProgressionReady = progressionReady;

const lienCompte = document.querySelector(".user-nav .nav-cta");
const homeCurrencyAmount = document.querySelector(".currency-box .amount");
const homePlayerStrip = document.querySelector(".player-strip");

function appliquerLienCompte(pseudo) {
    if (!lienCompte) return;
    if (pseudo) {
        lienCompte.textContent = pseudo;
        lienCompte.href = "inventory.html";
        lienCompte.setAttribute("aria-label", `Profil de ${pseudo}`);
    } else {
        lienCompte.textContent = "Se connecter";
        lienCompte.href = "connection.html";
        lienCompte.removeAttribute("aria-label");
    }
}

try {
    const pseudoEnCache = sessionStorage.getItem("fd_session_username");
    if (pseudoEnCache) {
        appliquerLienCompte(pseudoEnCache);
    }
} catch (_error) {}

function getCatalogThemeHex(list, itemId) {
    if (!itemId || typeof list === "undefined") return "";
    const found = list.find((entry) => entry.id === itemId);
    if (!found) return "";
    return document.documentElement.dataset.theme === "light" ? found.lightHex : found.darkHex;
}

authReady.then((user) => {
    const pseudo = user?.username || "";

    try {
        if (pseudo) {
            sessionStorage.setItem("fd_session_username", pseudo);
        } else {
            sessionStorage.removeItem("fd_session_username");
        }
    } catch (_error) {}

    appliquerLienCompte(pseudo);

    if (!user && homeCurrencyAmount) {
        homeCurrencyAmount.textContent = "?";
    }
});

progressionReady.then((data) => {
    const user = data?.user;
    const progression = data?.progression;
    const pseudo = user?.username;

    // Mise à jour des pièces et du pseudo sur accueil.html
    if (homeCurrencyAmount) {
        homeCurrencyAmount.textContent = progression ? String(progression.coins) : "?";
    }

    if (homePlayerStrip && pseudo && progression) {
        const profile = progression.profile || {};
        const tagText = profile.tag ? String(profile.tag).toUpperCase().slice(0, 4) : "JOUE";
        const clanText = profile.clan ? String(profile.clan).trim() : "Aucun";
        const gradeText = GRADE_LABELS[profile.grade] || "Membre";

        const identitySpan = document.querySelector("#home-player-identity") || homePlayerStrip.querySelector("span:first-child");
        const clanSpan = document.querySelector("#home-player-clan");
        const gradeSpan = document.querySelector("#home-player-grade");

        if (identitySpan) {
            identitySpan.textContent = "";
            const strongTag = document.createElement("strong");
            strongTag.className = "player-tag";
            strongTag.textContent = `[${tagText}]`;
            const tagHex = typeof TAG_COLORS !== "undefined" ? getCatalogThemeHex(TAG_COLORS, profile.tagColor) : "";
            if (tagHex) strongTag.style.color = tagHex;

            const nameNode = document.createElement("span");
            nameNode.textContent = ` ${pseudo}`;
            const nameHex = typeof NAME_COLORS !== "undefined" ? getCatalogThemeHex(NAME_COLORS, profile.nameColor) : "";
            if (nameHex) nameNode.style.color = nameHex;

            identitySpan.append(strongTag, nameNode);
        }
        if (clanSpan) clanSpan.textContent = clanText || "Aucun";
        if (gradeSpan) gradeSpan.textContent = gradeText;
    }
});

let colors = typeof BASE_COLORS !== "undefined" ? [...BASE_COLORS] : ["#ffffff", "#222222"];

const openingCountdowns = [...document.querySelectorAll("[data-opening-countdown]")];
const openingTimers = new WeakMap();

function afficherCompteARebours(mural, actualiser) {
    // le temps de référence vient du serveur, pas de l'horloge du téléphone ou de l'ordinateur.
    const compteurs = openingCountdowns.filter((element) => element.dataset.mural === mural.slug);
    compteurs.forEach((compteur) => {
        const label = compteur.querySelector("[data-opening-label]");
        const restantEl = compteur.querySelector("[data-opening-remaining]");
        clearTimeout(openingTimers.get(compteur));
        if (!label || !restantEl) return;

        const ouvreA = Date.parse(mural.opensAt);
        const fermeA = Date.parse(mural.closesAt);
        const cible = mural.isScheduled ? ouvreA : mural.isOpen ? fermeA : NaN;
        if (!Number.isFinite(cible) || !Number.isFinite(mural.serverNow)) {
            restantEl.hidden = true;
            label.textContent = mural.isEnded
                ? "Événement terminé · fresque en archive"
                : mural.isOpen ? "Événement ouvert" : "Fresque en lecture seule";
            return;
        }

        const ouverture = mural.isScheduled;
        const date = new Intl.DateTimeFormat("fr-CA", {
            timeZone: "America/New_York",
            day: "numeric",
            month: "long",
            hour: "numeric",
            minute: "2-digit",
        }).format(cible);
        label.textContent = `${ouverture ? "Ouverture" : "Fermeture"} le ${date} (heure de l’Est)`;
        restantEl.hidden = false;
        const debut = performance.now();
        const duree = cible - mural.serverNow;

        async function actualiserEtat() {
            if (await actualiser()) return;
            restantEl.textContent = "Vérification de l’horaire…";
            openingTimers.set(compteur, setTimeout(actualiserEtat, 5000));
        }

        function decompter() {
            const restant = duree - (performance.now() - debut);
            if (restant <= 0) {
                restantEl.textContent = "Vérification de l’horaire…";
                openingTimers.set(compteur, setTimeout(actualiserEtat, 250));
                return;
            }

            const total = Math.ceil(restant / 1000);
            const jours = Math.floor(total / 86400);
            const heures = Math.floor(total / 3600) % 24;
            const minutes = Math.floor(total / 60) % 60;
            const secondes = total % 60;
            restantEl.textContent = `${jours ? jours + " j " : ""}${heures} h ${minutes} min ${secondes} s`;
            openingTimers.set(compteur, setTimeout(decompter, restant - (total - 1) * 1000));
        }

        decompter();
    });
}

const canvas = document.querySelector("#pixel-board");
const ctx = canvas?.getContext("2d");
const viewport = document.querySelector(".canvas-viewport");
const palette = document.querySelector("#palette");
const placeButton = document.querySelector("#place-pixel");
const selectionMessageEl = document.querySelector("#selection-message");
const controlsPanel = document.querySelector("#controls-panel");
const controlsDragHandle = document.querySelector("#controls-drag-handle");
const togglePaletteOrientationBtn = document.querySelector("#toggle-palette-orientation");
const resetPalettePositionBtn = document.querySelector("#reset-palette-position");
const toggleControlsBtn = document.querySelector("#toggle-controls-btn");
const closeControlsBtn = document.querySelector("#close-controls-btn");
const mobileColorButton = document.querySelector("#mobile-color-button");
const mobileColorSwatch = mobileColorButton?.querySelector(".mobile-color-swatch");
const authLockNotice = document.querySelector("#auth-lock-notice");
const guideToggleButton = document.querySelector("#toggle-guide");
const claimBombButton = document.querySelector("#claim-bomb");
const muralBombMarker = document.querySelector("#mural-bomb-marker");
const muralBombReward = document.querySelector("#mural-bomb-reward");
const bombStatus = document.querySelector("#bomb-status");
const bombLoginLink = document.querySelector("#bomb-login");

const zoomInBtn = document.querySelector("#zoom-in");
const zoomOutBtn = document.querySelector("#zoom-out");
const zoomResetBtn = document.querySelector("#zoom-reset");
const zoomLevelLabel = document.querySelector("#zoom-level");
const confirmationDialog = document.querySelector("#pixel-confirmation");
const confirmationDescription = document.querySelector("#pixel-confirmation-description");
const confirmationColorPreview = document.querySelector("#confirmation-color-preview");
const confirmationColorLabel = document.querySelector("#confirmation-color-label");
const reinforceLabel = document.querySelector("#reinforce-label");
const reinforceOptions = document.querySelector("#reinforce-options");
const reinforceDefaultBox = document.querySelector("#reinforce-default-box");
const reinforceDefaultOptions = document.querySelector("#reinforce-default-options");
const areaPaintControls = document.querySelector("#area-paint-controls");
const areaPaintToggle = document.querySelector("#area-paint-toggle");
const areaPaintShape = document.querySelector("#area-paint-shape");
const areaPaintStyle = document.querySelector("#area-paint-style");
const areaPaintStatus = document.querySelector("#area-paint-status");
const areaPaintApply = document.querySelector("#area-paint-apply");
const areaPaintCancel = document.querySelector("#area-paint-cancel");
const autoRecenterCanvasCheckbox = document.querySelector("#pref-auto-recenter-canvas");
const recenterZoomInput = document.querySelector("#pref-recenter-zoom");
const recenterZoomOutput = document.querySelector("#pref-recenter-zoom-value");
const canvasMoveSpeedInput = document.querySelector("#pref-canvas-move-speed");
const canvasMoveSpeedOutput = document.querySelector("#pref-canvas-move-speed-value");
const skipPlacementConfirmationCheckbox = document.querySelector("#pref-skip-placement-confirmation");
const highlightOwnPixelsCheckbox = document.querySelector("#pref-highlight-own-pixels");
const placementCostSummary = document.querySelector("#placement-cost-summary");
const cancelPlacementButton = document.querySelector("#cancel-pixel-placement");
const confirmPlacementButton = document.querySelector("#confirm-pixel-placement");
const liveStatus = document.querySelector("#live-status");

function lirePreferencesLocales() {
    try {
        const parsed = JSON.parse(localStorage.getItem("fd_preferences") || "{}");
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch (_error) {}
    return {};
}

function sauvegarderPreferenceLocale(cle, valeur) {
    try {
        const prefs = lirePreferencesLocales();
        prefs[cle] = valeur;
        localStorage.setItem("fd_preferences", JSON.stringify(prefs));
    } catch (_error) {}
}

// bouton pour masquer / réafficher la palette, orientation horizontale et déplacement libre
if (toggleControlsBtn && controlsPanel) {
    // un zoom au pavé tactile sur la palette ne doit pas agrandir toute la page.
    controlsPanel.addEventListener("wheel", (event) => {
        if (event.ctrlKey) event.preventDefault();
    }, { passive: false });

    let customPosition = null;
    let dragState = null;

    function getBoardContainer() {
        return controlsPanel.offsetParent || controlsPanel.parentElement;
    }

    function clampPalettePosition(x, y) {
        const board = getBoardContainer();
        if (!board) return { x: Math.round(x), y: Math.round(y) };
        const boardRect = board.getBoundingClientRect();
        const panelWidth = controlsPanel.offsetWidth;
        const panelHeight = controlsPanel.offsetHeight;
        if (boardRect.width <= 0 || boardRect.height <= 0 || panelWidth <= 0 || panelHeight <= 0) {
            return { x: Math.round(x), y: Math.round(y) };
        }
        const margin = 8;
        const maxLeft = Math.max(margin, boardRect.width - panelWidth - margin);
        const maxTop = Math.max(margin, boardRect.height - panelHeight - margin);
        return {
            x: Math.round(Math.min(Math.max(margin, x), maxLeft)),
            y: Math.round(Math.min(Math.max(margin, y), maxTop)),
        };
    }

    function applyPalettePosition(pos, { save = false } = {}) {
        if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
            controlsPanel.classList.add("has-custom-position");
            const clamped = clampPalettePosition(pos.x, pos.y);
            controlsPanel.style.left = `${clamped.x}px`;
            controlsPanel.style.top = `${clamped.y}px`;
            customPosition = clamped;
            if (resetPalettePositionBtn) resetPalettePositionBtn.hidden = false;
            if (save) sauvegarderPreferenceLocale("palettePosition", clamped);
            return;
        }
        controlsPanel.classList.remove("has-custom-position");
        controlsPanel.style.left = "";
        controlsPanel.style.top = "";
        customPosition = null;
        if (resetPalettePositionBtn) resetPalettePositionBtn.hidden = true;
        if (save) sauvegarderPreferenceLocale("palettePosition", null);
    }

    function reclampCurrentPosition() {
        if (!customPosition || controlsPanel.classList.contains("is-hidden")) return;
        applyPalettePosition(customPosition, { save: false });
    }

    function setPaletteHorizontal(isHorizontal, { save = true } = {}) {
        const active = Boolean(isHorizontal);
        controlsPanel.classList.toggle("is-horizontal", active);
        if (togglePaletteOrientationBtn) {
            togglePaletteOrientationBtn.setAttribute("aria-pressed", String(active));
            const label = active
                ? "Passer la palette au format vertical"
                : "Passer la palette au format horizontal";
            togglePaletteOrientationBtn.title = label;
            togglePaletteOrientationBtn.setAttribute("aria-label", label);
        }
        if (save) sauvegarderPreferenceLocale("paletteLayout", active ? "horizontal" : "vertical");
        if (customPosition) requestAnimationFrame(reclampCurrentPosition);
    }

    function mettreAJourLibellesCommandes(isOpen, paletteOpen = false) {
        const compact = window.innerWidth <= 700;
        toggleControlsBtn.textContent = compact ? "Plus" : (isOpen ? "Masquer la palette" : "Afficher la palette");
        mobileColorButton?.setAttribute("aria-expanded", String(paletteOpen));
    }

    function mettreAJourLibelleBoutonPalette(isOpen) {
        mettreAJourLibellesCommandes(isOpen, !palette.classList.contains("is-mobile-hidden"));
    }

    function setControlsOpen(isOpen) {
        controlsPanel.classList.toggle("is-hidden", !isOpen);
        controlsPanel.setAttribute("aria-hidden", String(!isOpen));
        mettreAJourLibelleBoutonPalette(isOpen);
        toggleControlsBtn.setAttribute("aria-expanded", String(isOpen));
        if (isOpen && customPosition) requestAnimationFrame(reclampCurrentPosition);
    }

    const savedLayoutPrefs = lirePreferencesLocales();
    setPaletteHorizontal(savedLayoutPrefs.paletteLayout === "horizontal", { save: false });
    if (
        savedLayoutPrefs.palettePosition
        && Number.isFinite(savedLayoutPrefs.palettePosition.x)
        && Number.isFinite(savedLayoutPrefs.palettePosition.y)
    ) {
        applyPalettePosition(savedLayoutPrefs.palettePosition, { save: false });
        requestAnimationFrame(reclampCurrentPosition);
    }

    togglePaletteOrientationBtn?.addEventListener("click", (event) => {
        event.stopPropagation();
        setPaletteHorizontal(!controlsPanel.classList.contains("is-horizontal"), { save: true });
    });

    resetPalettePositionBtn?.addEventListener("click", (event) => {
        event.stopPropagation();
        applyPalettePosition(null, { save: true });
    });

    controlsDragHandle?.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        const board = getBoardContainer();
        if (!board) return;
        event.preventDefault();
        event.stopPropagation();

        const boardRect = board.getBoundingClientRect();
        const panelRect = controlsPanel.getBoundingClientRect();
        const startLeft = panelRect.left - boardRect.left;
        const startTop = panelRect.top - boardRect.top;

        controlsPanel.classList.add("is-dragging");
        applyPalettePosition({ x: startLeft, y: startTop }, { save: false });
        dragState = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            startLeft: customPosition ? customPosition.x : startLeft,
            startTop: customPosition ? customPosition.y : startTop,
        };
        try {
            controlsDragHandle.setPointerCapture(event.pointerId);
        } catch (_error) {}
    });

    controlsDragHandle?.addEventListener("pointermove", (event) => {
        if (!dragState || event.pointerId !== dragState.pointerId) return;
        event.preventDefault();
        const nextX = dragState.startLeft + (event.clientX - dragState.startX);
        const nextY = dragState.startTop + (event.clientY - dragState.startY);
        applyPalettePosition({ x: nextX, y: nextY }, { save: false });
    });

    function terminerDeplacementPalette(event) {
        if (!dragState || event.pointerId !== dragState.pointerId) return;
        try {
            if (controlsDragHandle.hasPointerCapture(event.pointerId)) {
                controlsDragHandle.releasePointerCapture(event.pointerId);
            }
        } catch (_error) {}
        controlsPanel.classList.remove("is-dragging");
        const finalPosition = customPosition;
        dragState = null;
        if (finalPosition) sauvegarderPreferenceLocale("palettePosition", finalPosition);
    }

    controlsDragHandle?.addEventListener("pointerup", terminerDeplacementPalette);
    controlsDragHandle?.addEventListener("pointercancel", terminerDeplacementPalette);

    mettreAJourLibelleBoutonPalette(!controlsPanel.classList.contains("is-hidden"));
    window.addEventListener("resize", () => {
        mettreAJourLibelleBoutonPalette(!controlsPanel.classList.contains("is-hidden"));
        reclampCurrentPosition();
    });

    toggleControlsBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        if (window.innerWidth <= 700) {
            const isCurrentlyHidden = controlsPanel.classList.contains("is-hidden");
            setControlsOpen(isCurrentlyHidden);
            return;
        }
        const isCurrentlyHidden = controlsPanel.classList.contains("is-hidden");
        setControlsOpen(isCurrentlyHidden);
    });

    closeControlsBtn?.addEventListener("click", (event) => {
        event.stopPropagation();
        setControlsOpen(false);
    });

    mobileColorButton?.addEventListener("click", (event) => {
        event.stopPropagation();
        if (controlsPanel.classList.contains("is-hidden")) {
            controlsPanel.classList.remove("is-hidden");
            controlsPanel.setAttribute("aria-hidden", "false");
            toggleControlsBtn.setAttribute("aria-expanded", "true");
            if (customPosition) requestAnimationFrame(reclampCurrentPosition);
        }
        palette.classList.remove("is-mobile-hidden");
        mettreAJourLibellesCommandes(!controlsPanel.classList.contains("is-hidden"), true);
        palette.querySelector(".color-choice.is-selected")?.focus({ preventScroll: true });
    });

    if (window.innerWidth <= 700) {
        controlsPanel.classList.add("is-hidden");
        palette.classList.add("is-mobile-hidden");
        controlsPanel.setAttribute("aria-hidden", "true");
        mettreAJourLibellesCommandes(false, false);
        toggleControlsBtn.setAttribute("aria-expanded", "false");
    }
}

if (canvas && ctx && viewport && palette && placeButton && selectionMessageEl) {
    const muralSlug = canvas.dataset.mural || "main";
    const unlimitedPixelsAllowed = ["main", "forest", "traversee-aventureuse"].includes(muralSlug);
    try {
        if (/^[a-z0-9-]{1,64}$/.test(muralSlug) && !muralSlug.startsWith("prive-")) {
            localStorage.setItem("fd_last_mural", muralSlug);
        }
    } catch (_error) {}
    const muralColorStorageKey = /^[a-z0-9-]{1,64}$/.test(muralSlug)
        ? `fd_last_color:${muralSlug}`
        : "fd_last_color";
    const muralUrl = `/api/murals/${encodeURIComponent(muralSlug)}/pixels`;
    let boardWidth = Number(canvas.dataset.width) || 500;
    let boardHeight = Number(canvas.dataset.height) || 240;
    const muralStatus = document.querySelectorAll("[data-mural-status]");
    const eventViewport = viewport.classList.contains("event-viewport");
    const fitViewport = eventViewport || viewport.hasAttribute("data-fit-board");
    const fitInset = eventViewport ? 8 : 0;
    const message = selectionMessageEl;
    let cellSize = boardWidth * boardHeight > 60000 ? 2 : 4;
    const canvasStyle = getComputedStyle(canvas);
    const canvasBorderWidth = parseFloat(canvasStyle.borderLeftWidth)
        + parseFloat(canvasStyle.borderRightWidth);
    const canvasBorderHeight = parseFloat(canvasStyle.borderTopWidth)
        + parseFloat(canvasStyle.borderBottomWidth);
    canvas.width = boardWidth * cellSize;
    canvas.height = boardHeight * cellSize;

    const stockBox = document.querySelector("#pixel-stock-box");
    const stockCountEl = document.querySelector("#pixel-stock");
    const stockMaxEl = document.querySelector("#pixel-stock-max");
    const stockTimerEl = document.querySelector("#stock-timer");
    const stockRegularEl = document.querySelector("#pixel-stock-regular");
    const stockUnlimitedEl = document.querySelector("#pixel-stock-unlimited");

    let pixelStock = 5;
    let maxPixelStock = typeof MAX_PIXEL_STOCK !== "undefined" ? MAX_PIXEL_STOCK : 50;
    let regenIntervalMs = 10000;
    let pixelsPerMinute = 6;
    let nextPixelAt = Date.now() + regenIntervalMs;
    let unlimitedPixels = false;
    let unlimitedPixelsUntil = null;
    let reserveRefreshInProgress = false;
    let maxReinforce = 0;
    let selectedReinforce = 0;
    // la préférence reste sur cet appareil et revient au mode normal si elle est absente.
    const savedDefaultReinforce = Number(localStorage.getItem("fd_default_reinforce") || 0);
    let defaultReinforce = Number.isInteger(savedDefaultReinforce) && savedDefaultReinforce >= 0
        ? savedDefaultReinforce
        : 0;
    let rechargeInterval = null;

    let grid = Array.from({ length: boardHeight }, () => Array(boardWidth).fill("#ffffff"));
    let cellMeta = Array.from({ length: boardHeight }, () => Array(boardWidth).fill(null));
    // le calque conserve les cases colorées, sans repeindre les 120 000 cases à chaque mise à jour.
    const pixelLayer = document.createElement("canvas");
    pixelLayer.width = boardWidth;
    pixelLayer.height = boardHeight;
    const pixelLayerCtx = pixelLayer.getContext("2d");
    const svgNamespace = "http://www.w3.org/2000/svg";
    const gridOverlay = document.createElementNS(svgNamespace, "svg");
    gridOverlay.classList.add("pixel-grid-overlay");
    gridOverlay.setAttribute("preserveAspectRatio", "none");
    gridOverlay.setAttribute("aria-hidden", "true");

    const gridPath = document.createElementNS(svgNamespace, "path");
    gridPath.setAttribute("fill", "none");
    gridPath.setAttribute("stroke", "#26313d");
    gridPath.setAttribute("stroke-opacity", "0.28");
    gridPath.setAttribute("stroke-width", "1");
    gridPath.setAttribute("vector-effect", "non-scaling-stroke");
    gridPath.setAttribute("shape-rendering", "crispEdges");
    gridOverlay.append(gridPath);
    viewport.append(gridOverlay);

    const selectionReticle = document.createElement("div");
    selectionReticle.className = "pixel-selection-reticle";
    selectionReticle.setAttribute("aria-hidden", "true");
    selectionReticle.hidden = true;
    const selectionFill = document.createElement("span");
    selectionFill.className = "pixel-selection-fill";
    const selectionFrame = document.createElement("span");
    selectionFrame.className = "pixel-selection-frame";
    ["is-tl", "is-tr", "is-bl", "is-br"].forEach((cornerClass) => {
        const corner = document.createElement("span");
        corner.className = `reticle-corner ${cornerClass}`;
        selectionFrame.append(corner);
    });
    selectionReticle.append(selectionFill, selectionFrame);
    viewport.append(selectionReticle);

    let lastGridWidth = 1;
    let lastGridHeight = 1;
    let recenterTransitionTimer = null;

    if (autoRecenterCanvasCheckbox) {
        autoRecenterCanvasCheckbox.checked = Boolean(lirePreferencesLocales().autoRecenter);
        autoRecenterCanvasCheckbox.addEventListener("change", () => {
            sauvegarderPreferenceLocale("autoRecenter", autoRecenterCanvasCheckbox.checked);
        });
    }
    if (skipPlacementConfirmationCheckbox) {
        skipPlacementConfirmationCheckbox.checked = Boolean(lirePreferencesLocales().skipPlacementConfirmation);
        skipPlacementConfirmationCheckbox.addEventListener("change", () => {
            sauvegarderPreferenceLocale("skipPlacementConfirmation", skipPlacementConfirmationCheckbox.checked);
        });
    }
    if (highlightOwnPixelsCheckbox) {
    highlightOwnPixelsCheckbox.checked = Boolean(lirePreferencesLocales().highlightOwnPixels);
    highlightOwnPixelsCheckbox.addEventListener("change", () => {
        sauvegarderPreferenceLocale("highlightOwnPixels", highlightOwnPixelsCheckbox.checked);
        drawBoard();
    });
    }

    function reconstruireGrilleSvg() {
        gridOverlay.setAttribute("viewBox", `0 0 ${boardWidth} ${boardHeight}`);
        const gridLines = [];
        for (let x = 1; x < boardWidth; x++) {
            gridLines.push(`M ${x} 0 V ${boardHeight}`);
        }
        for (let y = 1; y < boardHeight; y++) {
            gridLines.push(`M 0 ${y} H ${boardWidth}`);
        }
        gridPath.setAttribute("d", gridLines.join(" "));
    }

    function redimensionnerPlateau(nouvelleLargeur, nouvelleHauteur) {
        if (!Number.isInteger(nouvelleLargeur) || !Number.isInteger(nouvelleHauteur)) return;
        if (nouvelleLargeur <= 0 || nouvelleHauteur <= 0) return;
        boardWidth = nouvelleLargeur;
        boardHeight = nouvelleHauteur;
        cellSize = boardWidth * boardHeight > 60000 ? 2 : 4;
        canvas.width = boardWidth * cellSize;
        canvas.height = boardHeight * cellSize;
        pixelLayer.width = boardWidth;
        pixelLayer.height = boardHeight;
        grid = Array.from({ length: boardHeight }, () => Array(boardWidth).fill("#ffffff"));
        cellMeta = Array.from({ length: boardHeight }, () => Array(boardWidth).fill(null));
        selectedCoords = null;
        reconstruireGrilleSvg();
        updateTransform();
    }

    reconstruireGrilleSvg();

    let selectedCoords = null;
    let preferredColor = "";
    try {
        const savedMuralColor = localStorage.getItem(muralColorStorageKey);
        const savedGlobalColor = localStorage.getItem("fd_last_color");
        preferredColor = String(savedMuralColor || savedGlobalColor || "").trim().toLowerCase();
        // Au premier passage, fige l'ancienne préférence globale pour cette fresque.
        if (!savedMuralColor && preferredColor && muralColorStorageKey !== "fd_last_color") {
            localStorage.setItem(muralColorStorageKey, preferredColor);
        }
    } catch (_error) {}
    let restoredSavedColor = false;
    let selectedColor = colors[0];
    let placementPreviewActive = false;
    let areaPaintUnlocked = false;
    let areaPaintMode = false;
    let areaPaintPointerId = null;
    let areaPaintLastClient = null;
    let areaPaintStart = null;
    let areaPaintEnd = null;
    let areaPaintCells = [];
    let areaPaintTooLarge = false;
    let utilisateurConnecte = null;
    let fresqueChargee = false;
    let fresqueOuverte = true;
    let fresqueProgrammee = false;
    let erreurChargementFresque = false;
    let enregistrementEnCours = false;
    let socketFresque = null;
    let dernierCurseurLocal = null;
    const curseursDistants = new Map();
    let dernierEnvoiCurseur = 0;
    let minuteurEnvoiCurseur = null;
    let positionCurseurEnAttente = null;
    let redessinCurseurProgramme = false;
    let synchronisationEnCours = false;
    let pixelsRecusPendantSynchronisation = [];
    let activeBomb = null;
    let bombPollTimer = null;
    let bombUiTimer = null;
    let bombObservedAt = 0;
    let claimingBomb = false;
    let showGuide = false;
    let guideImage = null;

    // Variables de Zoom & Déplacement
    let scale = 1;
    let panX = 0;
    let panY = 0;
    let isDragging = false;
    let dragMoved = false;
    let startX = 0;
    let startY = 0;
    let dragOriginPanX = 0;
    let dragOriginPanY = 0;
    let lastCanvasPointer = null;
    const activePointers = new Map();
    const pointerTapStarts = new Map();
    let lastTouchTap = null;
    let pinchStartDistance = 0;
    let pinchStartScale = 1;
    let pinchStartPanX = 0;
    let pinchStartPanY = 0;
    let pinchStartMidX = 0;
    let pinchStartMidY = 0;
    let suppressClickUntil = 0;
    let recenterZoomScale = null;
    let canvasMoveSpeed = 1;
    const expandedFamilies = new Set();

    const colorFamilies = [
        ["Verts", "#91c94d #4caf50 #4d6c27 #b8e0d2 #2d4c1e #6b8e23 #39ff14 #568203 #bfd78a"],
        ["Marrons", "#8d5a3b #4e342e #ffe0bd #ffcd94 #eac086 #c68642 #5c3818 #d2b48c #a0522d #7b3f00 #583d2c"],
        ["Jaunes", "#fff380 #f5d328 #c29b0c #f9c80e #fff01f #e1ad01 #ffe167"],
        ["Neutres", "#ffffff #222222 #d9d9d9 #b3b3b3 #8c8c8c #666666 #404040 #36454f #f3f4e8"],
        ["Rouges", "#ff6b6b #e51400 #dc143c #ff073a"],
        ["Oranges", "#ffb347 #ff8c00 #cc5500 #ffd6a5"],
        ["Bleus", "#80deea #56c6c6 #00838f #64b5f6 #1976d2 #0d47a1 #a2d2ff #00f5d4 #00f3ff #40e0d0 #0b2545 #126782 #2c9cb5 #83d5e1"],
        ["Violets", "#6610f2 #7138a8 #4a148c #cdb4db #1b003a #7b2cbf"],
        ["Roses", "#ff7ab6 #e91e63 #880e4f #ffb5c2 #ff2a85 #fe019a"],
        ["Effets", "special:gold special:silver special:bronze special:sunset special:ocean special:galaxy"]
    ];

    function mettreAJourOptionsRenforcementParDefaut() {
        if (!reinforceDefaultBox || !reinforceDefaultOptions) return;

        // les niveaux proposés suivent les améliorations achetées par le joueur.
        reinforceDefaultOptions.replaceChildren();
        reinforceDefaultBox.hidden = maxReinforce <= 0;
        if (maxReinforce <= 0) {
            selectedReinforce = 0;
            return;
        }

        const niveauMaximum = Math.floor(maxReinforce);
        if (defaultReinforce > niveauMaximum) {
            defaultReinforce = niveauMaximum;
            localStorage.setItem("fd_default_reinforce", String(defaultReinforce));
        }
        selectedReinforce = defaultReinforce;

        for (let level = 0; level <= niveauMaximum; level++) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "reinforce-choice";
            button.classList.toggle("is-selected", level === defaultReinforce);
            button.setAttribute("aria-pressed", String(level === defaultReinforce));
            button.textContent = level === 0 ? "0" : `+${level}`;
            button.title = level === 0 ? "Normal (+0 px)" : `Renforcement +${level} (+${level} px)`;
            button.setAttribute("aria-label", level === 0
                ? "Normal, sans renforcement supplémentaire"
                : `Renforcement +${level}, coût supplémentaire : ${level} pixel${level > 1 ? "s" : ""}`);
            button.addEventListener("click", () => {
                defaultReinforce = level;
                selectedReinforce = level;
                localStorage.setItem("fd_default_reinforce", String(level));
                reinforceDefaultOptions.querySelectorAll(".reinforce-choice").forEach((choice) => {
                    const isSelected = choice === button;
                    choice.classList.toggle("is-selected", isSelected);
                    choice.setAttribute("aria-pressed", String(isSelected));
                });
                updateAreaPaintUI();
            });
            reinforceDefaultOptions.append(button);
        }
    }

    function distancePointSegment(px, py, ax, ay, bx, by) {
        const dx = bx - ax;
        const dy = by - ay;
        const longueur = dx * dx + dy * dy;
        const position = longueur ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / longueur)) : 0;
        return Math.hypot(px - (ax + position * dx), py - (ay + position * dy));
    }

    function construireCasesZone(depart, arrivee) {
        const gauche = Math.min(depart.x, arrivee.x);
        const droite = Math.max(depart.x, arrivee.x);
        const haut = Math.min(depart.y, arrivee.y);
        const bas = Math.max(depart.y, arrivee.y);
        const forme = areaPaintShape?.value || "rectangle";
        const contour = areaPaintStyle?.value === "outline";
        const largeur = droite - gauche + 1;
        const hauteur = bas - haut + 1;
        const cases = [];
        areaPaintTooLarge = false;

        for (let y = haut; y <= bas; y++) {
            for (let x = gauche; x <= droite; x++) {
                const centreX = x + 0.5;
                const centreY = y + 0.5;
                let incluse = false;

                if (forme === "rectangle") {
                    incluse = !contour || x === gauche || x === droite || y === haut || y === bas;
                } else if (forme === "ellipse") {
                    const rayonX = largeur / 2;
                    const rayonY = hauteur / 2;
                    const distance = ((centreX - (gauche + rayonX)) / rayonX) ** 2
                        + ((centreY - (haut + rayonY)) / rayonY) ** 2;
                    incluse = contour
                        ? distance <= 1 && distance >= 1 - 2 / Math.max(1, Math.min(largeur, hauteur))
                        : distance <= 1;
                } else {
                    const a = { x: gauche + largeur / 2, y: haut };
                    const b = { x: droite + 1, y: bas + 1 };
                    const c = { x: gauche, y: bas + 1 };
                    const cote1 = (centreX - b.x) * (a.y - b.y) - (a.x - b.x) * (centreY - b.y);
                    const cote2 = (centreX - c.x) * (b.y - c.y) - (b.x - c.x) * (centreY - c.y);
                    const cote3 = (centreX - a.x) * (c.y - a.y) - (c.x - a.x) * (centreY - a.y);
                    const dansTriangle = (cote1 >= 0 && cote2 >= 0 && cote3 >= 0)
                        || (cote1 <= 0 && cote2 <= 0 && cote3 <= 0);
                    if (contour) {
                        const distanceBord = Math.min(
                            distancePointSegment(centreX, centreY, a.x, a.y, b.x, b.y),
                            distancePointSegment(centreX, centreY, b.x, b.y, c.x, c.y),
                            distancePointSegment(centreX, centreY, c.x, c.y, a.x, a.y),
                        );
                        incluse = dansTriangle && distanceBord <= 0.75;
                    } else {
                        incluse = dansTriangle;
                    }
                }

                if (!incluse) continue;
                cases.push({ x, y });
                if (cases.length > 300) {
                    areaPaintTooLarge = true;
                    return [];
                }
            }
        }
        return cases;
    }

    function calculerCoutZone(cases) {
        const renfort = maxReinforce > 0 ? Math.min(selectedReinforce, Math.floor(maxReinforce)) : 0;
        return cases.reduce((total, coordonnee) => {
            const caseActuelle = cellMeta[coordonnee.y]?.[coordonnee.x];
            const couleurActuelle = String(grid[coordonnee.y]?.[coordonnee.x] || "#ffffff").toLowerCase();
            const appartientAutreJoueur = caseActuelle?.username
                && caseActuelle.username !== utilisateurConnecte?.username
                && couleurActuelle !== "#ffffff";
            const coutBase = appartientAutreJoueur ? Math.max(1, Number(caseActuelle.strength || 1)) : 1;
            return total + coutBase + renfort;
        }, 0);
    }

    function actualiserApercuZone() {
        if (areaPaintStart && areaPaintEnd) {
            areaPaintCells = construireCasesZone(areaPaintStart, areaPaintEnd);
        } else {
            areaPaintCells = [];
            areaPaintTooLarge = false;
        }
        updateAreaPaintUI();
        drawBoard();
    }

    function updateAreaPaintUI() {
        if (!areaPaintControls) return;
        areaPaintControls.hidden = !areaPaintUnlocked;
        if (!areaPaintUnlocked) return;

        const active = areaPaintMode && Boolean(utilisateurConnecte) && fresqueOuverte && fresqueChargee;
        areaPaintToggle.disabled = !utilisateurConnecte || !fresqueOuverte || !fresqueChargee || enregistrementEnCours;
        areaPaintToggle.setAttribute("aria-pressed", String(areaPaintMode));
        areaPaintToggle.textContent = areaPaintMode ? "Quitter la sélection" : "Activer la sélection";
        areaPaintControls.classList.toggle("is-selecting", active);
        viewport.classList.toggle("is-area-selecting", active);
        areaPaintCancel.hidden = areaPaintCells.length === 0 && !areaPaintTooLarge;

        if (areaPaintTooLarge) {
            areaPaintStatus.textContent = "La sélection dépasse 300 cases. Réduis-la avant de peindre.";
            areaPaintApply.disabled = true;
            return;
        }
        if (!areaPaintCells.length) {
            areaPaintStatus.textContent = areaPaintMode
                ? "Fais glisser sur la fresque pour choisir la zone."
                : "Choisis une forme, puis active la sélection.";
            areaPaintApply.disabled = true;
            return;
        }

        const cout = calculerCoutZone(areaPaintCells);
        areaPaintStatus.textContent = unlimitedPixels
            ? `${areaPaintCells.length} case(s) · réserve illimitée.`
            : `${areaPaintCells.length} case(s) · coût estimé : ${cout} pixel(s) · réserve : ${pixelStock}.`;
        areaPaintApply.disabled = !active || enregistrementEnCours || (!unlimitedPixels && cout > pixelStock);
    }

    let sonPosePixel = new Audio("public/assets/pixel-pop.wav");
    sonPosePixel.volume = 0.5;

    // le serveur reste la référence, y compris quand un script externe pose les pixels.
    function synchroniserEtatReserve(progression) {
        if (!progression) return;
        maxPixelStock = Number(progression.maxPixelStock || maxPixelStock);
        unlimitedPixels = unlimitedPixelsAllowed && progression.unlimitedPixels === true;
        unlimitedPixelsUntil = progression.unlimitedPixelsUntil || null;
        pixelStock = unlimitedPixels
            ? maxPixelStock
            : Math.min(maxPixelStock, Number(progression.pixelStock ?? pixelStock));
        regenIntervalMs = Number(progression.regenIntervalMs || 10000);
        pixelsPerMinute = Number(progression.pixelsPerMinute || 6);
        nextPixelAt = pixelStock >= maxPixelStock
            ? Date.now() + regenIntervalMs
            : Date.now() + Number(progression.nextPixelMs ?? regenIntervalMs);
        updateStockUI();
    }

    async function actualiserReserveDepuisServeur() {
        if (!utilisateurConnecte || reserveRefreshInProgress) return;
        reserveRefreshInProgress = true;
        try {
            const reponse = await fetch("/api/progression/me", { credentials: "same-origin" });
            if (!reponse.ok) return;
            const resultat = await reponse.json();
            if (resultat?.progression) synchroniserEtatReserve(resultat.progression);
        } catch (_erreur) {
            // Le prochain cycle réessaie sans modifier le stock affiché localement.
        } finally {
            reserveRefreshInProgress = false;
        }
    }

    function syncProgressionState(progression) {
        if (!progression) return;
        synchroniserEtatReserve(progression);
        maxReinforce = Number(progression.maxReinforce || 0);
        mettreAJourOptionsRenforcementParDefaut();

        const purchases = Array.isArray(progression.purchases) ? progression.purchases : [];
        areaPaintUnlocked = purchases.includes("tool_area_paint");
        if (!areaPaintUnlocked) {
            areaPaintMode = false;
            areaPaintCells = [];
            areaPaintStart = null;
            areaPaintEnd = null;
        }
        colors = typeof BASE_COLORS !== "undefined" ? [...BASE_COLORS] : ["#ffffff", "#222222"];
        if (typeof STORE_PACKS !== "undefined") {
            STORE_PACKS.forEach((pack) => {
                if (purchases.includes(pack.id)) {
                    colors.push(...pack.colors);
                }
            });
        }
        rebuildPalette();

        const cursorId = progression.profile?.cursor || "";
        if (cursorId && typeof getCursorCssValue === "function") {
            const cssCursor = getCursorCssValue(cursorId);
            canvas.style.cursor = cssCursor || "";
        } else {
            canvas.style.cursor = "";
        }

        const soundId = progression.profile?.sound || "";
        const soundObj = typeof CLICK_SOUNDS !== "undefined" ? CLICK_SOUNDS.find((s) => s.id === soundId) : null;
        const targetAudioPath = soundObj ? soundObj.file : "public/assets/pixel-pop.wav";
        if (!sonPosePixel.src.endsWith(targetAudioPath)) {
            sonPosePixel = new Audio(targetAudioPath);
            sonPosePixel.volume = 0.5;
        }

        updateStockUI();
        updateAreaPaintUI();
    }

    function updateStockUI() {
        if (!stockBox || !stockCountEl || !stockTimerEl) return;

        stockCountEl.textContent = String(pixelStock);
        if (stockMaxEl) stockMaxEl.textContent = String(maxPixelStock);
        if (stockRegularEl) stockRegularEl.hidden = unlimitedPixels;
        if (stockUnlimitedEl) stockUnlimitedEl.hidden = !unlimitedPixels;

        const finAccesIllimite = Date.parse(unlimitedPixelsUntil || "");
        if (unlimitedPixels && Number.isFinite(finAccesIllimite) && Date.now() >= finAccesIllimite) {
            unlimitedPixels = false;
            stockRegularEl && (stockRegularEl.hidden = false);
            stockUnlimitedEl && (stockUnlimitedEl.hidden = true);
            stockTimerEl.textContent = "Vérification de la réserve…";
            void actualiserReserveDepuisServeur();
        } else if (unlimitedPixels) {
            stockTimerEl.textContent = "Accès illimité jusqu'à minuit (heure de l'Est)";
        } else if (reserveRefreshInProgress && pixelStock < maxPixelStock) {
            stockTimerEl.textContent = "Mise à jour de la réserve…";
        } else if (pixelStock >= maxPixelStock) {
            stockTimerEl.textContent = `Réserve pleine (${maxPixelStock} max)`;
        } else {
            const remainingSeconds = Math.max(1, Math.ceil((nextPixelAt - Date.now()) / 1000));
            stockTimerEl.textContent = `Prochain pixel dans ${remainingSeconds} s (${pixelsPerMinute} px/min)`;
        }

        // Met à jour l'état du bouton Poser le pixel
        if (utilisateurConnecte) {
            if (!fresqueOuverte) {
                placeButton.disabled = true;
                placeButton.textContent = fresqueProgrammee ? "Bientôt ouverte" : "Lecture seule";
            } else if (pixelStock <= 0) {
                placeButton.disabled = true;
                placeButton.textContent = "Aucun pixel en réserve";
            } else {
                placeButton.textContent = "Poser le pixel";
                placeButton.disabled = !selectedCoords || !fresqueChargee || enregistrementEnCours;
            }
        }
        mettreAJourBoutonBombe();
        updateAreaPaintUI();
    }

    // ce minuteur actualise l'affichage et relit le serveur, sans créer de pixels dans le navigateur.
    function startPixelRecharge() {
        if (rechargeInterval) return; // évite de lancer deux timers en même temps

        rechargeInterval = setInterval(() => {
            if (!utilisateurConnecte) return;

            const now = Date.now();
            if (unlimitedPixels && Number.isFinite(Date.parse(unlimitedPixelsUntil || "")) && now >= Date.parse(unlimitedPixelsUntil)) {
                void actualiserReserveDepuisServeur();
            } else if (!unlimitedPixels && pixelStock < maxPixelStock && now >= nextPixelAt) {
                stockTimerEl.textContent = "Mise à jour de la réserve…";
                void actualiserReserveDepuisServeur();
            }

            updateStockUI();
        }, 250);
    }

    function getBaseDimensions() {
        const baseWidth = fitViewport
            ? Math.max(1, Math.min(viewport.clientWidth - fitInset, (viewport.clientHeight - fitInset) * boardWidth / boardHeight))
            : 900;
        const baseHeight = baseWidth * (boardHeight / boardWidth);
        return { baseWidth, baseHeight };
    }

    function updateSelectionReticle() {
        if (!selectedCoords || !fresqueChargee) {
            selectionReticle.hidden = true;
            selectionReticle.classList.remove("is-preview");
            return;
        }
        const cellW = lastGridWidth / boardWidth;
        const cellH = lastGridHeight / boardHeight;
        const rx = panX - lastGridWidth / 2 + selectedCoords.x * cellW;
        const ry = panY - lastGridHeight / 2 + selectedCoords.y * cellH;

        selectionReticle.hidden = false;
        selectionReticle.style.width = `${cellW}px`;
        selectionReticle.style.height = `${cellH}px`;
        selectionReticle.style.transform = `translate(${rx}px, ${ry}px)`;
        selectionReticle.classList.toggle("is-preview", placementPreviewActive);
        if (placementPreviewActive) {
            const specialStyle = typeof SPECIAL_STYLES !== "undefined" ? SPECIAL_STYLES[selectedColor] : null;
            selectionFill.style.background = specialStyle ? specialStyle.css : selectedColor;
        }
    }

    function mettreAJourPositionBombe() {
        if (!muralBombMarker) return;
        if (!activeBomb) {
            muralBombMarker.hidden = true;
            return;
        }

        muralBombMarker.hidden = false;
        const taille = window.innerWidth <= 700 ? 44 : 48;
        const cellW = lastGridWidth / boardWidth;
        const cellH = lastGridHeight / boardHeight;
        const x = panX - lastGridWidth / 2 + (activeBomb.x + 0.5) * cellW - taille / 2;
        const y = panY - lastGridHeight / 2 + (activeBomb.y + 0.5) * cellH - taille / 2;
        const recompense = Math.max(1, Number(activeBomb.rewardPixels || 5));

        muralBombMarker.style.transform = `translate(${x}px, ${y}px)`;
        muralBombMarker.setAttribute("aria-label", `Récupérer ${recompense} pixels sur la bombe, case ${activeBomb.x}, ${activeBomb.y}`);
        muralBombMarker.title = `Récupérer +${recompense} pixels`;
        if (muralBombReward) muralBombReward.textContent = `+${recompense}`;
    }

    function updateTransform() {
        // On redimensionne réellement le canvas au lieu de l'étirer avec scale()
        const { baseWidth, baseHeight } = getBaseDimensions();
        const displayWidth = baseWidth * scale;
        const displayHeight = baseHeight * scale;

        canvas.style.width = `${displayWidth}px`;
        canvas.style.height = `${displayHeight}px`;
        canvas.style.transform = `translate(${panX}px, ${panY}px)`;
        const gridWidth = Math.max(1, displayWidth - canvasBorderWidth);
        const gridHeight = Math.max(1, displayHeight - canvasBorderHeight);
        lastGridWidth = gridWidth;
        lastGridHeight = gridHeight;
        mettreAJourPositionBombe();
        gridOverlay.style.width = `${gridWidth}px`;
        gridOverlay.style.height = `${gridHeight}px`;
        gridOverlay.style.transform = `translate(${panX - gridWidth / 2}px, ${panY - gridHeight / 2}px)`;
        const savedPrefs = lirePreferencesLocales();
        gridOverlay.toggleAttribute("hidden", savedPrefs.grid === false || gridWidth / boardWidth < 2);
        updateSelectionReticle();

        if (zoomLevelLabel) {
            zoomLevelLabel.textContent = `${Math.round(scale * 100)}%`;
        }
    }

    if (fitViewport) new ResizeObserver(updateTransform).observe(viewport);

    function getMaxZoom() {
        return Math.max(8, Math.ceil(boardWidth / 30));
    }

    function getAutoRecenterScale(baseWidth) {
        if (recenterZoomScale !== null) {
            return Math.min(getMaxZoom(), recenterZoomScale);
        }

        const isDesktop = window.innerWidth > 900 && !window.matchMedia("(pointer: coarse)").matches;
        if (isDesktop) {
            return Math.min(getMaxZoom(), 4);
        }
        const computed = Math.round((8 * boardWidth) / Math.max(1, baseWidth));
        return Math.min(getMaxZoom(), Math.max(3, Math.min(8, computed)));
    }

    function configurerReglagesDeVue() {
        const { baseWidth } = getBaseDimensions();
        const storedZoom = Number(localStorage.getItem("fd_recenter_zoom_percent"));
        const storedSpeed = Number(localStorage.getItem("fd_canvas_move_speed"));
        const afficherPourcentage = (input, output) => {
            const valeur = `${input.value} %`;
            if (output) {
                output.value = valeur;
                output.textContent = valeur;
            }
            input.setAttribute("aria-valuetext", valeur);
        };

        // le zoom conserve son réglage automatique tant qu'aucune valeur n'est choisie.
        if (recenterZoomInput) {
            if (storedZoom >= 100 && storedZoom <= 800) {
                recenterZoomScale = storedZoom / 100;
            }
            const initialZoom = recenterZoomScale ?? getAutoRecenterScale(baseWidth);
            recenterZoomInput.value = String(Math.max(100, Math.min(800, Math.round(initialZoom * 100 / 25) * 25)));
            afficherPourcentage(recenterZoomInput, recenterZoomOutput);

            const mettreAJourZoomDeRecentrage = () => {
                recenterZoomScale = Number(recenterZoomInput.value) / 100;
                localStorage.setItem("fd_recenter_zoom_percent", recenterZoomInput.value);
                afficherPourcentage(recenterZoomInput, recenterZoomOutput);

                // le zoom suit le curseur du réglage pour montrer son effet immédiatement.
                setZoom(Math.min(getMaxZoom(), recenterZoomScale));
            };
            recenterZoomInput.addEventListener("input", mettreAJourZoomDeRecentrage);
            recenterZoomInput.addEventListener("change", mettreAJourZoomDeRecentrage);
        }

        if (storedSpeed >= 50 && storedSpeed <= 200) {
            canvasMoveSpeed = storedSpeed / 100;
        }
        if (canvasMoveSpeedInput) {
            canvasMoveSpeedInput.value = String(Math.round(canvasMoveSpeed * 100));
            afficherPourcentage(canvasMoveSpeedInput, canvasMoveSpeedOutput);

            // la vitesse agit sur le déplacement par glissement et par pincement.
            const mettreAJourVitesseDeplacement = () => {
                canvasMoveSpeed = Number(canvasMoveSpeedInput.value) / 100;
                localStorage.setItem("fd_canvas_move_speed", canvasMoveSpeedInput.value);
                afficherPourcentage(canvasMoveSpeedInput, canvasMoveSpeedOutput);
            };
            canvasMoveSpeedInput.addEventListener("input", mettreAJourVitesseDeplacement);
            canvasMoveSpeedInput.addEventListener("change", mettreAJourVitesseDeplacement);
        }
    }

    configurerReglagesDeVue();

    function recentrerSurCase(x, y) {
        const { baseWidth, baseHeight } = getBaseDimensions();
        const targetScale = getAutoRecenterScale(baseWidth);
        scale = recenterZoomScale === null
            ? Math.min(getMaxZoom(), Math.max(scale, targetScale))
            : targetScale;

        const gridWidth = Math.max(1, baseWidth * scale - canvasBorderWidth);
        const gridHeight = Math.max(1, baseHeight * scale - canvasBorderHeight);
        panX = -((x + 0.5) / boardWidth - 0.5) * gridWidth;
        panY = -((y + 0.5) / boardHeight - 0.5) * gridHeight;

        if (
            window.innerWidth <= 700
            && controlsPanel
            && !controlsPanel.classList.contains("is-hidden")
            && !controlsPanel.classList.contains("has-custom-position")
        ) {
            panY -= controlsPanel.offsetHeight * 0.35;
        }

        clearTimeout(recenterTransitionTimer);
        viewport.classList.add("is-recentering");
        updateTransform();
        recenterTransitionTimer = setTimeout(() => {
            viewport.classList.remove("is-recentering");
        }, 240);
    }

    function setZoom(newScale, anchorClientX = null, anchorClientY = null) {
        viewport.classList.remove("is-recentering");
        const nextScale = Math.min(Math.max(newScale, 0.5), getMaxZoom());
        const zoomRatio = nextScale / scale;
        const viewportBounds = viewport.getBoundingClientRect();
        const canvasBounds = canvas.getBoundingClientRect();
        const anchorX = anchorClientX ?? viewportBounds.left + viewportBounds.width / 2;
        const anchorY = anchorClientY ?? viewportBounds.top + viewportBounds.height / 2;
        const offsetX = anchorX - (canvasBounds.left + canvasBounds.width / 2);
        const offsetY = anchorY - (canvasBounds.top + canvasBounds.height / 2);

        // le point situé sous le pointeur est mesuré sur le canvas déjà affiché.
        panX += offsetX * (1 - zoomRatio);
        panY += offsetY * (1 - zoomRatio);
        scale = nextScale;
        updateTransform();
    }

    // le pavé tactile envoie de petits deltas, alors le zoom suit la distance parcourue.
    // les boutons de zoom réutilisent aussi le dernier point visé sur la fresque.
    viewport.addEventListener("pointermove", (event) => {
        if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
        lastCanvasPointer = { x: event.clientX, y: event.clientY };
    });

    function zoomerDepuisLePointeur(newScale) {
        if (!lastCanvasPointer) {
            setZoom(newScale);
            return;
        }
        setZoom(newScale, lastCanvasPointer.x, lastCanvasPointer.y);
    }

    viewport.addEventListener("wheel", (event) => {
        event.preventDefault();
        lastCanvasPointer = { x: event.clientX, y: event.clientY };
        // les molettes classiques peuvent exprimer le mouvement en lignes ou en pages.
        const uniteDelta = event.deltaMode === 1
            ? 48
            : (event.deltaMode === 2 ? viewport.clientHeight : 1);
        const deltaLimite = Math.max(-180, Math.min(180, event.deltaY * uniteDelta));
        const factor = Math.exp(-deltaLimite * 0.00065);
        setZoom(scale * factor, event.clientX, event.clientY);
    }, { passive: false });

    zoomInBtn?.addEventListener("click", () => zoomerDepuisLePointeur(scale * 1.25));
    zoomOutBtn?.addEventListener("click", () => zoomerDepuisLePointeur(scale * 0.8));
    zoomResetBtn?.addEventListener("click", () => {
        scale = 1;
        panX = 0;
        panY = 0;
        updateTransform();
    });

    // Déplacement de la fresque par glisser-déposer
    viewport.addEventListener("pointerdown", (event) => {
        viewport.classList.remove("is-recentering");

        // un second doigt annule la zone et garde le déplacement à deux doigts.
        if (areaPaintPointerId !== null && event.pointerId !== areaPaintPointerId) {
            if (areaPaintLastClient) activePointers.set(areaPaintPointerId, areaPaintLastClient);
            areaPaintPointerId = null;
            areaPaintLastClient = null;
            areaPaintStart = null;
            areaPaintEnd = null;
            actualiserApercuZone();
        }

        if (
            areaPaintMode
            && areaPaintUnlocked
            && utilisateurConnecte
            && fresqueOuverte
            && fresqueChargee
            && event.target === canvas
            && event.button === 0
            && activePointers.size === 0
        ) {
            const coordonnee = getCellCoordinates(event);
            if (!coordonnee) return;
            event.preventDefault();
            areaPaintPointerId = event.pointerId;
            areaPaintLastClient = { x: event.clientX, y: event.clientY };
            areaPaintStart = coordonnee;
            areaPaintEnd = coordonnee;
            actualiserApercuZone();
            return;
        }

        activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (event.pointerType === "touch") {
            pointerTapStarts.set(event.pointerId, {
                x: event.clientX,
                y: event.clientY,
                moved: false,
            });
        }
        if (activePointers.size > 1) lastTouchTap = null;

        if (activePointers.size === 1) {
            isDragging = true;
            dragMoved = false;
            startX = event.clientX;
            startY = event.clientY;
            dragOriginPanX = panX;
            dragOriginPanY = panY;
        } else if (activePointers.size === 2) {
            isDragging = false;
            dragMoved = true;
            const pts = Array.from(activePointers.values());
            pinchStartDistance = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
            pinchStartScale = scale;
            pinchStartPanX = panX;
            pinchStartPanY = panY;
            pinchStartMidX = (pts[0].x + pts[1].x) / 2;
            pinchStartMidY = (pts[0].y + pts[1].y) / 2;
        }
    });

    window.addEventListener("pointermove", (event) => {
        if (areaPaintPointerId === event.pointerId) {
            areaPaintLastClient = { x: event.clientX, y: event.clientY };
            areaPaintEnd = getCellCoordinates(event) || areaPaintEnd;
            actualiserApercuZone();
            return;
        }
        if (!activePointers.has(event.pointerId)) return;
        activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

        const tapStart = pointerTapStarts.get(event.pointerId);
        if (tapStart && Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) > 8) {
            tapStart.moved = true;
        }

        if (activePointers.size === 2) {
            const pts = Array.from(activePointers.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            const midX = (pts[0].x + pts[1].x) / 2;
            const midY = (pts[0].y + pts[1].y) / 2;
            const rect = viewport.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            const newScale = Math.min(Math.max(pinchStartScale * (dist / pinchStartDistance), 0.5), getMaxZoom());
            const ratio = newScale / pinchStartScale;
            const relX = pinchStartMidX - centerX;
            const relY = pinchStartMidY - centerY;

            panX = pinchStartPanX + (midX - pinchStartMidX) * canvasMoveSpeed + (pinchStartPanX - relX) * (ratio - 1);
            panY = pinchStartPanY + (midY - pinchStartMidY) * canvasMoveSpeed + (pinchStartPanY - relY) * (ratio - 1);
            scale = newScale;
            dragMoved = true;
            suppressClickUntil = Date.now() + 300;
            updateTransform();
            return;
        }

        if (!isDragging || activePointers.size !== 1) return;
        const dx = dragOriginPanX + (event.clientX - startX) * canvasMoveSpeed;
        const dy = dragOriginPanY + (event.clientY - startY) * canvasMoveSpeed;
        if (Math.abs(dx - panX) > 4 || Math.abs(dy - panY) > 4) {
            dragMoved = true;
        }
        panX = dx;
        panY = dy;
        updateTransform();
    });

    function handlePointerEnd(event) {
        if (areaPaintPointerId === event.pointerId) {
            if (event.type === "pointerup") {
                areaPaintEnd = getCellCoordinates(event) || areaPaintEnd;
            } else {
                areaPaintStart = null;
                areaPaintEnd = null;
            }
            areaPaintPointerId = null;
            areaPaintLastClient = null;
            suppressClickUntil = Date.now() + 300;
            actualiserApercuZone();
            return;
        }
        if (!activePointers.has(event.pointerId)) return;
        const wasPinching = activePointers.size >= 2;
        if (event.type === "pointercancel") lastTouchTap = null;

        if (event.type === "pointerup" && event.pointerType === "touch") {
            const tapStart = pointerTapStarts.get(event.pointerId);
            const tapCoordinates = getCellCoordinates(event);
            const isTap = tapStart
                && !tapStart.moved
                && !wasPinching
                && !dragMoved
                && activePointers.size === 1
                && event.target === canvas;

            if (isTap && tapCoordinates) {
                const now = Date.now();
                const isDoubleTap = lastTouchTap
                    && now - lastTouchTap.time <= 350
                    && lastTouchTap.x === tapCoordinates.x
                    && lastTouchTap.y === tapCoordinates.y;

                if (isDoubleTap) {
                    lastTouchTap = null;
                    traiterSelectionCase(tapCoordinates.x, tapCoordinates.y, true);
                    suppressClickUntil = Date.now() + 300;
                } else {
                    lastTouchTap = { ...tapCoordinates, time: now };
                }
            } else {
                lastTouchTap = null;
            }
        }

        pointerTapStarts.delete(event.pointerId);
        activePointers.delete(event.pointerId);

        if (wasPinching) {
            suppressClickUntil = Date.now() + 300;
            dragMoved = true;
        }

        if (activePointers.size === 1) {
            const remaining = Array.from(activePointers.values())[0];
            startX = remaining.x;
            startY = remaining.y;
            dragOriginPanX = panX;
            dragOriginPanY = panY;
            isDragging = true;
        } else if (activePointers.size === 0) {
            isDragging = false;
        }
    }

    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);

    function fillPixelCell(x, y, colorValue) {
        const px = x * cellSize;
        const py = y * cellSize;

        if (colorValue.startsWith("special:") && typeof SPECIAL_STYLES !== "undefined" && SPECIAL_STYLES[colorValue]) {
            const stops = SPECIAL_STYLES[colorValue].stops;
            const gradient = ctx.createLinearGradient(px, py, px + cellSize, py + cellSize);
            stops.forEach((stopColor, i) => {
                gradient.addColorStop(i / (stops.length - 1), stopColor);
            });
            ctx.fillStyle = gradient;
        } else {
            ctx.fillStyle = colorValue;
        }

        ctx.fillRect(px, py, cellSize, cellSize);
    }

    function dessinerPixelDansCalque(x, y, colorValue) {
        if (!pixelLayerCtx || x < 0 || x >= boardWidth || y < 0 || y >= boardHeight) return;
        if (colorValue.toLowerCase() === "#ffffff") {
            pixelLayerCtx.clearRect(x, y, 1, 1);
            return;
        }

        if (colorValue.startsWith("special:") && typeof SPECIAL_STYLES !== "undefined" && SPECIAL_STYLES[colorValue]) {
            const stops = SPECIAL_STYLES[colorValue].stops;
            const gradient = pixelLayerCtx.createLinearGradient(x, y, x + 1, y + 1);
            stops.forEach((stopColor, index) => {
                gradient.addColorStop(index / (stops.length - 1), stopColor);
            });
            pixelLayerCtx.fillStyle = gradient;
        } else {
            pixelLayerCtx.fillStyle = colorValue;
        }

        pixelLayerCtx.fillRect(x, y, 1, 1);
    }

    function dessinerCurseursDistants() {
        if (!curseursDistants.size) return;

        const echelleAffichee = Math.max(0.01, lastGridWidth / canvas.width);
        const marge = 3 / echelleAffichee;
        const largeurTrait = 2 / echelleAffichee;
        const tailleTexte = 12 / echelleAffichee;
        const espacement = 4 / echelleAffichee;
        const casesOccupees = new Map();

        ctx.save();
        ctx.font = `600 ${tailleTexte}px system-ui, sans-serif`;
        ctx.textBaseline = "middle";

        curseursDistants.forEach((presence) => {
            const cleCase = `${presence.x},${presence.y}`;
            const rang = casesOccupees.get(cleCase) || 0;
            casesOccupees.set(cleCase, rang + 1);

            const x = presence.x * cellSize;
            const y = presence.y * cellSize;
            const teinte = [...String(presence.socketId)].reduce((total, caractere) => total + caractere.charCodeAt(0), 0) % 360;
            const couleur = `hsl(${teinte} 88% 58%)`;
            ctx.strokeStyle = couleur;
            ctx.lineWidth = largeurTrait;
            ctx.strokeRect(x - largeurTrait / 2, y - largeurTrait / 2, cellSize + largeurTrait, cellSize + largeurTrait);

            const nom = String(presence.username || "Joueur").slice(0, 24);
            const largeurNom = Math.min(ctx.measureText(nom).width, 180 / echelleAffichee);
            const largeurEtiquette = largeurNom + marge * 2;
            const hauteurEtiquette = tailleTexte + espacement;
            const xEtiquette = x + cellSize + espacement + largeurEtiquette <= canvas.width
                ? x + cellSize + espacement
                : Math.max(0, x - largeurEtiquette - espacement);
            const auDessus = y - espacement - rang * (hauteurEtiquette + espacement) >= hauteurEtiquette;
            const yEtiquette = auDessus
                ? y - espacement - rang * (hauteurEtiquette + espacement)
                : y + cellSize + espacement + hauteurEtiquette + rang * (hauteurEtiquette + espacement);

            ctx.fillStyle = "rgba(16, 22, 29, 0.94)";
            ctx.fillRect(xEtiquette, yEtiquette - hauteurEtiquette / 2, largeurEtiquette, hauteurEtiquette);
            ctx.strokeStyle = couleur;
            ctx.lineWidth = largeurTrait;
            ctx.strokeRect(xEtiquette, yEtiquette - hauteurEtiquette / 2, largeurEtiquette, hauteurEtiquette);
            ctx.fillStyle = "#ffffff";
            ctx.fillText(nom, xEtiquette + marge, yEtiquette, 180 / echelleAffichee);
        });

        ctx.restore();
    }

    function drawBoard() {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        // chaque case vient d'un seul pixel du calque. on garde ses bords nets en l'agrandissant.
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(pixelLayer, 0, 0, boardWidth, boardHeight, 0, 0, canvas.width, canvas.height);

        // Mode "Mes pixels" : assombrit tout le plateau puis redessine uniquement les cases du joueur connecté
        if (utilisateurConnecte && highlightOwnPixelsCheckbox?.checked) {
            ctx.fillStyle = "rgba(10, 15, 22, 0.72)";
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            const monPseudo = utilisateurConnecte.username;
            for (let y = 0; y < boardHeight; y++) {
                for (let x = 0; x < boardWidth; x++) {
                    if (cellMeta[y]?.[x]?.username === monPseudo && String(grid[y][x] || "").toLowerCase() !== "#ffffff") {
                        fillPixelCell(x, y, grid[y][x]);
                    }
                }
            }
        }

        // le repère suit le zoom comme une couche de pixels, mais ne part jamais au serveur.
        if (showGuide && guideImage?.complete) {
            ctx.drawImage(guideImage, 0, 0, canvas.width, canvas.height);
        }

        if (areaPaintCells.length > 0) {
            ctx.save();
            ctx.globalAlpha = 0.58;
            areaPaintCells.forEach(({ x, y }) => fillPixelCell(x, y, selectedColor));
            ctx.restore();
        }

        dessinerCurseursDistants();
        updateSelectionReticle();
    }

    function programmerRedessinCurseur() {
        if (redessinCurseurProgramme) return;
        redessinCurseurProgramme = true;
        requestAnimationFrame(() => {
            redessinCurseurProgramme = false;
            drawBoard();
        });
    }

    // le compte à rebours local utilise l'heure fournie par l'api pour rester juste.
    function mettreAJourBoutonBombe() {
        if (!activeBomb) {
            if (bombStatus) bombStatus.hidden = true;
            if (claimBombButton) claimBombButton.hidden = true;
            if (bombLoginLink) bombLoginLink.hidden = true;
            return;
        }

        const expiration = Date.parse(activeBomb.expiresAt);
        const secondesRestantes = Number.isFinite(expiration)
            ? Math.max(0, Math.ceil((expiration - Number(activeBomb.serverNow) - (performance.now() - bombObservedAt)) / 1000))
            : 0;
        if (secondesRestantes === 0) {
            definirBombe(null);
            void chargerBombe();
            return;
        }

        if (bombStatus) {
            bombStatus.hidden = false;
            bombStatus.textContent = utilisateurConnecte
                ? `Une bombe est tombée. Elle disparaît dans ${secondesRestantes} s.`
                : `Une bombe est tombée. Connecte-toi pour tenter de récupérer les pixels (${secondesRestantes} s).`;
        }
        if (claimBombButton) {
            claimBombButton.hidden = !utilisateurConnecte;
            claimBombButton.disabled = claimingBomb || !fresqueOuverte || pixelStock >= maxPixelStock;
            claimBombButton.textContent = pixelStock >= maxPixelStock ? "Réserve de pixels pleine" : `Récupérer +${activeBomb.rewardPixels} pixels`;
        }
        if (bombLoginLink) bombLoginLink.hidden = Boolean(utilisateurConnecte);
    }

    function declencherEffetBombe() {
        if (!document.body.classList.contains("event-page")) return;
        document.body.classList.remove("bomb-screen-flash");
        requestAnimationFrame(() => document.body.classList.add("bomb-screen-flash"));
        setTimeout(() => document.body.classList.remove("bomb-screen-flash"), 1000);
    }

    function definirBombe(bombe, effetVisuel = false) {
        const nouvelId = bombe ? String(bombe.id) : "";
        const ancienId = activeBomb ? String(activeBomb.id) : "";
        activeBomb = bombe || null;
        bombObservedAt = performance.now();
        clearInterval(bombUiTimer);
        mettreAJourPositionBombe();

        if (activeBomb) {
            bombUiTimer = setInterval(mettreAJourBoutonBombe, 1000);
            if (effetVisuel && nouvelId !== ancienId) declencherEffetBombe();
        }

        mettreAJourBoutonBombe();
        updateAreaPaintUI();
        drawBoard();
    }

    async function chargerBombe(effetVisuel = false) {
        try {
            const reponse = await fetch(`/api/murals/${encodeURIComponent(muralSlug)}/bomb`, { cache: "no-store" });
            const resultat = await reponse.json();
            if (!reponse.ok) throw new Error(resultat.message || "Le largage n'a pas pu être chargé.");
            definirBombe(resultat.bomb, effetVisuel);
            return true;
        } catch (_erreur) {
            if (bombStatus && !activeBomb) {
                bombStatus.hidden = false;
                bombStatus.textContent = "Le prochain largage n’a pas pu être chargé.";
            }
            return false;
        }
    }

    // la réserve n'est modifiée qu'après la confirmation de la transaction côté serveur.
    async function recupererBombe() {
        if (!activeBomb || !utilisateurConnecte || claimingBomb || !fresqueOuverte) return;
        if (pixelStock >= maxPixelStock) {
            const avertissement = "Ta réserve est pleine. Pose quelques pixels avant de récupérer la bombe.";
            message.textContent = avertissement;
            if (bombStatus) {
                bombStatus.hidden = false;
                bombStatus.textContent = avertissement;
            }
            return;
        }
        claimingBomb = true;
        mettreAJourBoutonBombe();
        try {
            const reponse = await fetch(`/api/murals/${encodeURIComponent(muralSlug)}/bomb/${encodeURIComponent(activeBomb.id)}/claim`, {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: "{}",
            });
            const resultat = await reponse.json();
            if (!reponse.ok) {
                if (reponse.status === 401) {
                    utilisateurConnecte = null;
                    mettreAJourEtatConnexion(false);
                }
                if (reponse.status === 410) definirBombe(null);
                else if (bombStatus) bombStatus.textContent = resultat.message || "Les pixels n'ont pas pu être récupérés.";
                return;
            }

            syncProgressionState(resultat.progression);
            definirBombe(null);
            message.textContent = `Tu as récupéré ${resultat.pixelsAdded} pixels.`;
        } catch (_erreur) {
            if (bombStatus) bombStatus.textContent = "La récupération a échoué. Réessaie avant la fin du largage.";
        } finally {
            claimingBomb = false;
            mettreAJourBoutonBombe();
        }
    }

    if (canvas.dataset.guide && guideToggleButton) {
        // le repère est dessiné à l'écran seulement et ne modifie pas les pixels enregistrés.
        guideImage = new Image();
        guideImage.addEventListener("load", drawBoard, { once: true });
        guideImage.src = canvas.dataset.guide;
        guideToggleButton.hidden = false;
        guideToggleButton.addEventListener("click", () => {
            showGuide = !showGuide;
            guideToggleButton.setAttribute("aria-pressed", String(showGuide));
            guideToggleButton.textContent = showGuide ? "Masquer les repères" : "Afficher les repères";
            drawBoard();
        });
    }

    if (canvas.dataset.pickups === "bomb") {
        // ces vérifications récupèrent aussi les largages manqués pendant une coupure du direct.
        void chargerBombe(true);
        bombPollTimer = setInterval(() => { void chargerBombe(true); }, 15000);
        claimBombButton?.addEventListener("click", recupererBombe);

        muralBombMarker?.addEventListener("pointerdown", (event) => event.stopPropagation());
        muralBombMarker?.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!activeBomb) return;
            if (!utilisateurConnecte) {
                if (bombStatus) {
                    bombStatus.hidden = false;
                    bombStatus.textContent = "Connecte-toi pour récupérer les pixels de cette bombe.";
                }
                if (bombLoginLink) bombLoginLink.hidden = false;
                return;
            }
            void recupererBombe();
        });
    }

    function calculerCoutBase(x, y) {
        const meta = cellMeta[y]?.[x];
        if (
            meta
            && meta.username
            && utilisateurConnecte
            && meta.username !== utilisateurConnecte.username
            && String(grid[y][x] || "").toLowerCase() !== "#ffffff"
        ) {
            return Math.max(1, Number(meta.strength || 1));
        }
        return 1;
    }

    function calculerCoutTotal() {
        const coutBase = selectedCoords ? calculerCoutBase(selectedCoords.x, selectedCoords.y) : 1;
        return coutBase + (maxReinforce > 0 ? selectedReinforce : 0);
    }

    function decrireCaseSelectionnee(x, y) {
        const meta = cellMeta[y]?.[x];
        const parts = [`Case (${x}, ${y})`];
        if (meta?.username) parts.push(`par ${meta.username}`);
        if (meta && meta.strength > 1) parts.push(`solidité ${meta.strength}`);
        return `${parts.join(" · ")}. Double-clique ou double-tape pour poser directement. Entrée ou le bouton ouvrent la confirmation.`;
    }

    let paletteFamilyRows = Boolean(lirePreferencesLocales().paletteFamilyRows);
    let lastExpandableFamilyNames = [];

    const paletteHeader = document.createElement("div");
    paletteHeader.className = "palette-header";

    const paletteTitle = document.createElement("span");
    paletteTitle.className = "palette-title";
    paletteTitle.textContent = palette.querySelector("legend")?.textContent?.trim() || "Couleur du pixel";

    const paletteActions = document.createElement("div");
    paletteActions.className = "palette-actions";

    const paletteRowsBtn = document.createElement("button");
    paletteRowsBtn.id = "palette-family-rows-btn";
    paletteRowsBtn.type = "button";
    paletteRowsBtn.className = "palette-action-btn";
    paletteRowsBtn.innerHTML = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="1" y="2" width="14" height="3" fill="currentColor"/><rect x="1" y="7" width="10" height="3" fill="currentColor"/><rect x="1" y="12" width="14" height="3" fill="currentColor"/></svg>';

    const paletteExpandAllBtn = document.createElement("button");
    paletteExpandAllBtn.id = "palette-expand-all-btn";
    paletteExpandAllBtn.type = "button";
    paletteExpandAllBtn.className = "palette-action-btn";

    paletteActions.append(paletteRowsBtn, paletteExpandAllBtn);
    paletteHeader.append(paletteTitle, paletteActions);

    paletteRowsBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        paletteFamilyRows = !paletteFamilyRows;
        sauvegarderPreferenceLocale("paletteFamilyRows", paletteFamilyRows);
        rebuildPalette();
    });

    paletteExpandAllBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        const allOpen = lastExpandableFamilyNames.length > 0
            && lastExpandableFamilyNames.every((name) => expandedFamilies.has(name));
        if (allOpen) {
            expandedFamilies.clear();
        } else {
            lastExpandableFamilyNames.forEach((name) => expandedFamilies.add(name));
        }
        rebuildPalette();
    });

    function rebuildPalette() {
        const legend = palette.querySelector("legend");
        if (legend) legend.classList.add("sr-only");
        palette.replaceChildren(legend, paletteHeader);
        palette.classList.toggle("is-family-rows", paletteFamilyRows);

        const available = new Set(colors.map((color) => color.toLowerCase()));
        const shouldRestoreSaved = Boolean(preferredColor && available.has(preferredColor));
        if (shouldRestoreSaved) {
            selectedColor = preferredColor;
        } else if (!available.has(selectedColor)) {
            selectedColor = available.values().next().value;
        }

        const families = new Map();
        for (const [name, shades] of colorFamilies) {
            const unlocked = shades.split(" ").filter((color) => available.delete(color));
            if (unlocked.length) families.set(name, unlocked);
        }
        if (available.size) families.set("Autres", [...available]);

        if (shouldRestoreSaved && !restoredSavedColor) {
            for (const [name, shades] of families) {
                const idx = shades.indexOf(preferredColor);
                if (idx > 0) expandedFamilies.add(name);
            }
            restoredSavedColor = true;
        }

        for (const name of expandedFamilies) {
            if (!families.has(name)) expandedFamilies.delete(name);
        }

        lastExpandableFamilyNames = [...families.entries()]
            .filter(([, shades]) => shades.length > 1)
            .map(([name]) => name);
        const allExpanded = lastExpandableFamilyNames.length > 0
            && lastExpandableFamilyNames.every((name) => expandedFamilies.has(name));

        paletteRowsBtn.setAttribute("aria-pressed", String(paletteFamilyRows));
        const rowsLabel = paletteFamilyRows
            ? "Afficher les couleurs à la suite"
            : "Afficher une famille de couleurs par ligne";
        paletteRowsBtn.title = rowsLabel;
        paletteRowsBtn.setAttribute("aria-label", rowsLabel);

        paletteExpandAllBtn.hidden = lastExpandableFamilyNames.length === 0;
        paletteExpandAllBtn.setAttribute("aria-pressed", String(allExpanded));
        const expandLabel = allExpanded
            ? "Tout fermer (réduire toutes les nuances)"
            : "Tout ouvrir (afficher toutes les nuances)";
        paletteExpandAllBtn.title = expandLabel;
        paletteExpandAllBtn.setAttribute("aria-label", expandLabel);
        paletteExpandAllBtn.textContent = allExpanded ? "−" : "+";

        // chaque famille garde sa place dans la grille et révèle ses nuances à côté de sa couleur principale.
        for (const [name, shades] of families) {
            const isExpanded = expandedFamilies.has(name);
            const canExpand = shades.length > 1;
            const visibleShades = isExpanded ? shades : shades.slice(0, 1);
            const container = paletteFamilyRows ? document.createElement("div") : palette;
            if (paletteFamilyRows) {
                container.className = "palette-family-row";
                container.dataset.family = name;
            }

            visibleShades.forEach((color, index) => {
                const isBase = index === 0;
                const choice = document.createElement("button");
                const style = typeof SPECIAL_STYLES !== "undefined" ? SPECIAL_STYLES[color] : null;
                const colorLabel = style?.label || color.toUpperCase();

                choice.type = "button";
                choice.className = `color-choice ${isBase ? "base-swatch" : "variant-swatch"}`;
                choice.dataset.color = color;
                choice.dataset.family = name;
                choice.disabled = !utilisateurConnecte || !fresqueChargee || !fresqueOuverte || enregistrementEnCours;
                choice.style.background = style?.css || color;
                choice.title = isBase
                    ? `${colorLabel} · ${canExpand ? `${isExpanded ? "réduire" : "afficher"} les nuances ${name}` : `famille ${name}`}`
                    : `${name} · ${colorLabel}`;
                choice.setAttribute("aria-label", isBase
                    ? `Couleur ${colorLabel}, famille ${name}${canExpand ? `. ${isExpanded ? "Réduire" : "Afficher"} les nuances.` : ""}`
                    : `Nuance ${name}, ${colorLabel}`);

                if (isExpanded) choice.classList.add("in-expanded-group");

                if (isBase && canExpand) {
                    choice.classList.add("is-expandable");
                    choice.classList.toggle("is-expanded", isExpanded);
                    choice.setAttribute("aria-expanded", String(isExpanded));
                }

                choice.setAttribute("aria-pressed", String(color === selectedColor));
                if (color === selectedColor) choice.classList.add("is-selected");
                if (color === selectedColor && mobileColorSwatch) {
                    mobileColorSwatch.style.background = style?.css || color;
                    mobileColorSwatch.title = colorLabel;
                }

                choice.addEventListener("click", () => {
                    selectedColor = color;
                    preferredColor = color;
                    restoredSavedColor = true;
                    try {
                        localStorage.setItem(muralColorStorageKey, color);
                        localStorage.setItem("fd_last_color", color);
                    } catch (_error) {}
                    if (isBase && canExpand) {
                        if (isExpanded) expandedFamilies.delete(name);
                        else expandedFamilies.add(name);
                    }

                    rebuildPalette();
                    updateSelectionReticle();
                    updateAreaPaintUI();
                    drawBoard();
                    if (window.innerWidth <= 700) {
                        palette.classList.add("is-mobile-hidden");
                        mobileColorButton?.setAttribute("aria-expanded", "false");
                    }
                    message.textContent = selectedCoords
                        ? decrireCaseSelectionnee(selectedCoords.x, selectedCoords.y)
                        : "Couleur choisie. Clique une case ou utilise une flèche pour placer le curseur.";
                    canvas.focus({ preventScroll: true });
                });

                container.append(choice);
            });

            if (paletteFamilyRows) {
                palette.append(container);
            }
        }
    }

    function mettreAJourEtatConnexion(estConnecte) {
        if (controlsPanel) controlsPanel.classList.toggle("is-locked", !estConnecte);
        if (viewport) viewport.classList.toggle("is-locked", !estConnecte);
        if (authLockNotice) authLockNotice.hidden = estConnecte || !fresqueOuverte;
        if (stockBox) stockBox.hidden = !estConnecte;

        if (estConnecte) {
            updateStockUI();
            startPixelRecharge();
        }

        palette.querySelectorAll(".color-choice").forEach((choice) => {
            choice.disabled = !estConnecte || !fresqueChargee || !fresqueOuverte || enregistrementEnCours;
        });

        const messageFermeture = fresqueProgrammee
            ? "Tu pourras poser des pixels dès l’ouverture."
            : "Les poses sont fermées. La fresque reste visible.";
        if (!estConnecte) {
            envoyerPositionFresque(null);
            selectedCoords = null;
            placeButton.disabled = true;
            placeButton.textContent = fresqueOuverte ? "Connexion requise" : fresqueProgrammee ? "Bientôt ouverte" : "Lecture seule";
            message.textContent = fresqueOuverte
                ? "Connecte-toi pour sélectionner une case et poser un pixel."
                : messageFermeture;
            drawBoard();
        } else {
            if (erreurChargementFresque) {
                message.textContent = "La fresque n'a pas pu être chargée. Recharge la page pour réessayer.";
            } else if (!fresqueChargee) {
                message.textContent = "Chargement de la fresque…";
            } else if (!fresqueOuverte) {
                message.textContent = messageFermeture;
            } else if (selectedCoords) {
                message.textContent = decrireCaseSelectionnee(selectedCoords.x, selectedCoords.y);
            } else {
                message.textContent = "Sélectionne une case dans la fresque.";
            }
        }
        mettreAJourBoutonBombe();
        drawBoard();
    }

    rebuildPalette();
    updateTransform();
    drawBoard();

    function afficherEtatFresque() {
        const statut = fresqueProgrammee ? "Ouverture prévue" : fresqueOuverte ? "Ouverte" : "Lecture seule";
        muralStatus.forEach((element) => {
            element.textContent = element.hasAttribute("data-mural-dims")
                ? `${statut} (${boardWidth} × ${boardHeight})`
                : statut;
        });
    }

    // le navigateur reçoit seulement les cases modifiées, les cases blanches restant implicites.
    async function chargerFresque() {
        try {
            const reponse = await fetch(muralUrl, { credentials: "same-origin" });
            const resultat = await reponse.json();

            if (!reponse.ok) {
                throw new Error(resultat.message || "La fresque n'a pas pu être chargée.");
            }
            if (resultat.mural.width !== boardWidth || resultat.mural.height !== boardHeight) {
                redimensionnerPlateau(Number(resultat.mural.width), Number(resultat.mural.height));
            }

            for (let y = 0; y < boardHeight; y++) {
                grid[y].fill("#ffffff");
                cellMeta[y].fill(null);
            }
            pixelLayerCtx?.clearRect(0, 0, boardWidth, boardHeight);

            resultat.pixels.forEach((pixel) => {
                if (pixel.x >= 0 && pixel.x < boardWidth && pixel.y >= 0 && pixel.y < boardHeight) {
                    grid[pixel.y][pixel.x] = pixel.color;
                    dessinerPixelDansCalque(pixel.x, pixel.y, pixel.color);
                    cellMeta[pixel.y][pixel.x] = {
                        username: pixel.username || null,
                        strength: Math.max(1, Number(pixel.strength || 1))
                    };
                }
            });

            fresqueChargee = true;
            fresqueOuverte = resultat.mural.isOpen !== false;
            fresqueProgrammee = resultat.mural.isScheduled === true;
            erreurChargementFresque = false;
            afficherEtatFresque();
            afficherCompteARebours(resultat.mural, chargerFresque);
            drawBoard();
            return true;
        } catch (erreur) {
            erreurChargementFresque = true;
            if (!fresqueChargee) {
                muralStatus.forEach((element) => { element.textContent = "Indisponible"; });
                if (liveStatus) liveStatus.textContent = "La fresque n’a pas pu être chargée.";
            }
            const compteur = openingCountdowns.find((element) => element.dataset.mural === muralSlug);
            const labelHoraire = compteur?.querySelector("[data-opening-label]");
            if (labelHoraire) labelHoraire.textContent = "Horaire indisponible. Nouvelle tentative…";
            if (compteur) openingTimers.set(compteur, setTimeout(chargerFresque, 15000));
            console.error("Chargement de la fresque impossible :", erreur.message);
            return false;
        } finally {
            mettreAJourEtatConnexion(Boolean(utilisateurConnecte));
        }
    }

    // le serveur diffuse les poses après leur enregistrement, sans recharger toute la grille.
    function appliquerPixelRecu(pixel, redessiner = true) {
        if (!pixel || !Number.isInteger(pixel.x) || !Number.isInteger(pixel.y)) return;
        if (pixel.x < 0 || pixel.x >= boardWidth || pixel.y < 0 || pixel.y >= boardHeight) return;
        const couleurSimpleValide = typeof pixel.color === "string" && /^#[0-9a-f]{6}$/i.test(pixel.color);
        const couleurSpecialeValide = typeof pixel.color === "string"
            && /^special:(gold|silver|bronze|sunset|ocean|galaxy)$/.test(pixel.color);
        if (!couleurSimpleValide && !couleurSpecialeValide) return;

        grid[pixel.y][pixel.x] = pixel.color;
        dessinerPixelDansCalque(pixel.x, pixel.y, pixel.color);
        cellMeta[pixel.y][pixel.x] = {
            username: pixel.username || null,
            strength: Math.max(1, Number(pixel.strength || 1))
        };
        if (selectedCoords && selectedCoords.x === pixel.x && selectedCoords.y === pixel.y) {
            updateStockUI();
            if (utilisateurConnecte && !enregistrementEnCours) {
                message.textContent = decrireCaseSelectionnee(selectedCoords.x, selectedCoords.y);
            }
        }
        if (redessiner) drawBoard();
    }

    function envoyerPositionFresque(coordonnees) {
        if (!socketFresque?.connected) return;

        if (!coordonnees) {
            if (minuteurEnvoiCurseur) clearTimeout(minuteurEnvoiCurseur);
            minuteurEnvoiCurseur = null;
            positionCurseurEnAttente = null;
            dernierEnvoiCurseur = Date.now();
            socketFresque.emit("mural:cursor", null);
            return;
        }

        positionCurseurEnAttente = { x: coordonnees.x, y: coordonnees.y };
        if (minuteurEnvoiCurseur) return;

        const delai = Math.max(0, 100 - (Date.now() - dernierEnvoiCurseur));
        minuteurEnvoiCurseur = setTimeout(() => {
            minuteurEnvoiCurseur = null;
            if (!socketFresque?.connected || !positionCurseurEnAttente) return;
            socketFresque.emit("mural:cursor", positionCurseurEnAttente);
            positionCurseurEnAttente = null;
            dernierEnvoiCurseur = Date.now();
        }, delai);
    }

    // une reconnexion rejoint la fresque puis relit son état pour récupérer les poses manquées.
    function connecterFresqueEnDirect() {
        if (typeof window.io !== "function") {
            if (liveStatus) {
                liveStatus.textContent = "Les mises à jour en direct sont indisponibles.";
                liveStatus.classList.add("is-error");
            }
            return;
        }

        socketFresque = window.io({ path: "/api/socket.io/" });
        socketFresque.on("connect", () => {
            socketFresque.timeout(5000).emit("progression:join", () => {});
            synchronisationEnCours = true;
            pixelsRecusPendantSynchronisation = [];
            if (liveStatus) {
                liveStatus.textContent = "Synchronisation de la fresque…";
                liveStatus.classList.remove("is-connected", "is-error");
            }

            // l'abonnement démarre avant cette lecture, les poses reçues entre-temps sont mises en attente.
            socketFresque.timeout(5000).emit("mural:join", muralSlug, async (erreur, resultat) => {
                if (erreur || !resultat?.ok) {
                    synchronisationEnCours = false;
                    pixelsRecusPendantSynchronisation = [];
                    if (liveStatus) {
                        liveStatus.textContent = "La fresque n'a pas pu rejoindre le direct.";
                        liveStatus.classList.remove("is-connected");
                        liveStatus.classList.add("is-error");
                    }
                    return;
                }
                envoyerPositionFresque(dernierCurseurLocal || selectedCoords);

                const fresqueActualisee = await chargerFresque();
                pixelsRecusPendantSynchronisation.forEach(appliquerPixelRecu);
                pixelsRecusPendantSynchronisation = [];
                synchronisationEnCours = false;

                if (!liveStatus) return;
                if (!fresqueActualisee) {
                    liveStatus.textContent = "La fresque est affichée, mais sa synchronisation a échoué.";
                    liveStatus.classList.remove("is-connected");
                    liveStatus.classList.add("is-error");
                    return;
                }

                liveStatus.textContent = "Mises à jour en direct actives.";
                liveStatus.classList.remove("is-error");
                liveStatus.classList.add("is-connected");
            });
        });

        socketFresque.on("pixel:placed", (pixel) => {
            if (synchronisationEnCours) {
                pixelsRecusPendantSynchronisation.push(pixel);
            } else {
                appliquerPixelRecu(pixel);
            }
        });

        socketFresque.on("pixels:placed", (pixels) => {
            if (!Array.isArray(pixels)) return;
            if (synchronisationEnCours) pixelsRecusPendantSynchronisation.push(...pixels);
            else pixels.forEach((pixel) => appliquerPixelRecu(pixel, false));
            if (!synchronisationEnCours) drawBoard();
        });

        socketFresque.on("mural:cursor:snapshot", (instantane) => {
            curseursDistants.clear();
            (Array.isArray(instantane?.presences) ? instantane.presences : []).forEach((presence) => {
                if (!presence?.socketId || !Number.isInteger(presence.x) || !Number.isInteger(presence.y)) return;
                curseursDistants.set(presence.socketId, presence);
            });
            programmerRedessinCurseur();
        });

        socketFresque.on("mural:cursor:update", (presence) => {
            if (!presence?.socketId || !Number.isInteger(presence.x) || !Number.isInteger(presence.y)) return;
            if (presence.x < 0 || presence.x >= boardWidth || presence.y < 0 || presence.y >= boardHeight) return;
            curseursDistants.set(presence.socketId, presence);
            programmerRedessinCurseur();
        });

        socketFresque.on("mural:cursor:leave", (presence) => {
            if (curseursDistants.delete(presence?.socketId)) programmerRedessinCurseur();
        });

        socketFresque.on("stock:updated", synchroniserEtatReserve);

        socketFresque.on("bomb:spawned", (bombe) => {
            if (canvas.dataset.pickups === "bomb") definirBombe(bombe, true);
        });

        socketFresque.on("bomb:claimed", (evenement) => {
            if (activeBomb && String(activeBomb.id) === String(evenement?.id)) definirBombe(null);
        });

        socketFresque.on("mural:refresh", async (miseAJour) => {
            if (miseAJour?.slug !== muralSlug) return;

            synchronisationEnCours = true;
            pixelsRecusPendantSynchronisation = [];
            const fresqueActualisee = await chargerFresque();
            pixelsRecusPendantSynchronisation.forEach(appliquerPixelRecu);
            pixelsRecusPendantSynchronisation = [];
            synchronisationEnCours = false;

            if (liveStatus) {
                liveStatus.textContent = fresqueActualisee
                    ? "Mises à jour en direct actives."
                    : "La fresque n'a pas pu être resynchronisée.";
                liveStatus.classList.toggle("is-error", !fresqueActualisee);
                liveStatus.classList.toggle("is-connected", fresqueActualisee);
            }
        });

        socketFresque.on("disconnect", () => {
            synchronisationEnCours = true;
            curseursDistants.clear();
            programmerRedessinCurseur();
            if (liveStatus) {
                liveStatus.textContent = "Reconnexion aux mises à jour en direct…";
                liveStatus.classList.remove("is-connected");
            }
        });

        socketFresque.on("connect_error", () => {
            if (liveStatus) {
                liveStatus.textContent = "Les mises à jour en direct sont indisponibles.";
                liveStatus.classList.remove("is-connected");
                liveStatus.classList.add("is-error");
            }
        });
    }

    chargerFresque().then((chargementReussi) => {
        if (chargementReussi) connecterFresqueEnDirect();
    });

    // le clic place d'abord le curseur, puis le clavier peut le déplacer case par case.
    // un clic sur la bombe récupère le bonus sans sélectionner la case qu'elle recouvre.
    function getCellCoordinates(event) {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;

        const x = Math.floor(((event.clientX - rect.left) / rect.width) * boardWidth);
        const y = Math.floor(((event.clientY - rect.top) / rect.height) * boardHeight);
        if (x < 0 || x >= boardWidth || y < 0 || y >= boardHeight) return null;
        return { x, y };
    }

    canvas.addEventListener("pointermove", (event) => {
        if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
        const coordonnees = getCellCoordinates(event);
        if (!coordonnees) return;
        dernierCurseurLocal = coordonnees;
        envoyerPositionFresque(coordonnees);
    });

    canvas.addEventListener("pointerleave", (event) => {
        if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
        dernierCurseurLocal = null;
        envoyerPositionFresque(null);
    });

    canvas.addEventListener("blur", () => {
        dernierCurseurLocal = null;
        envoyerPositionFresque(null);
    });

    function traiterSelectionCase(x, y, poserDirectement = false) {
        if (!fresqueChargee || enregistrementEnCours || dragMoved || Date.now() < suppressClickUntil || confirmationDialog?.open) return;
        if (activeBomb && Math.abs(x - activeBomb.x) <= 1 && Math.abs(y - activeBomb.y) <= 1) return;
        if (!utilisateurConnecte || !fresqueOuverte) return;

        selectedCoords = { x, y };
        dernierCurseurLocal = selectedCoords;
        envoyerPositionFresque(selectedCoords);
        updateStockUI();
        message.textContent = decrireCaseSelectionnee(x, y);
        canvas.focus({ preventScroll: true });
        drawBoard();
        if (poserDirectement) {
            poserSelectionDirectement();
        }
    }

    // le double clic pose directement le pixel, sans demander de confirmation.
    canvas.addEventListener("dblclick", (event) => {
        event.preventDefault();
        if (areaPaintMode) return;
        const coordinates = getCellCoordinates(event);
        if (!coordinates) return;
        traiterSelectionCase(coordinates.x, coordinates.y, true);
    });

    canvas.addEventListener("click", (event) => {
        if (areaPaintMode) return;
        if (!fresqueChargee || enregistrementEnCours || dragMoved || Date.now() < suppressClickUntil || confirmationDialog?.open) return;

        const rect = canvas.getBoundingClientRect();
        const x = Math.floor(((event.clientX - rect.left) / rect.width) * boardWidth);
        const y = Math.floor(((event.clientY - rect.top) / rect.height) * boardHeight);

        if (x < 0 || x >= boardWidth || y < 0 || y >= boardHeight) return;
        if (activeBomb && Math.abs(x - activeBomb.x) <= 1 && Math.abs(y - activeBomb.y) <= 1) {
            if (utilisateurConnecte && fresqueOuverte) void recupererBombe();
            else if (bombStatus) {
                bombStatus.hidden = false;
                bombStatus.textContent = "Connecte-toi pour récupérer les pixels de cette bombe.";
            }
            return;
        }
        if (!utilisateurConnecte || !fresqueOuverte) return;

        if (x >= 0 && x < boardWidth && y >= 0 && y < boardHeight) {
            selectedCoords = { x, y };
            dernierCurseurLocal = selectedCoords;
            envoyerPositionFresque(selectedCoords);
            updateStockUI();
            message.textContent = decrireCaseSelectionnee(x, y);
            canvas.focus({ preventScroll: true });
            drawBoard();
        }
    });

    // la sélection reste dans les limites de la fresque lorsque le joueur utilise les flèches.
    canvas.addEventListener("keydown", (event) => {
        if (areaPaintMode) return;
        if (!utilisateurConnecte || !fresqueChargee || !fresqueOuverte || enregistrementEnCours) return;

        const mouvements = {
            ArrowUp: { x: 0, y: -1 },
            ArrowDown: { x: 0, y: 1 },
            ArrowLeft: { x: -1, y: 0 },
            ArrowRight: { x: 1, y: 0 },
        };
        const mouvement = mouvements[event.key];

        if (mouvement) {
            event.preventDefault();

            if (!selectedCoords) {
                selectedCoords = {
                    x: Math.floor(boardWidth / 2),
                    y: Math.floor(boardHeight / 2),
                };
            }

            selectedCoords = {
                x: Math.min(boardWidth - 1, Math.max(0, selectedCoords.x + mouvement.x)),
                y: Math.min(boardHeight - 1, Math.max(0, selectedCoords.y + mouvement.y)),
            };
            dernierCurseurLocal = selectedCoords;
            envoyerPositionFresque(selectedCoords);
            updateStockUI();
            message.textContent = decrireCaseSelectionnee(selectedCoords.x, selectedCoords.y);
            drawBoard();
            return;
        }

        if (event.key === "Enter") {
            event.preventDefault();
            if (selectedCoords) demanderConfirmationOuPoser();
        }
    });

    mettreAJourEtatConnexion(false);

    authReady.then((user) => {
        utilisateurConnecte = user;
        mettreAJourEtatConnexion(Boolean(user));
    });

    progressionReady.then((data) => {
        if (data?.progression) {
            syncProgressionState(data.progression);
        }
    });

    function majResumeCoutConfirmation() {
        if (!selectedCoords || !placementCostSummary) return;
        const coutBase = calculerCoutBase(selectedCoords.x, selectedCoords.y);
        const coutTotal = coutBase + selectedReinforce;
        const suffisant = pixelStock >= coutTotal;

        if (coutBase > 1) {
            placementCostSummary.textContent = `Case adverse solidité ${coutBase} + renfort +${selectedReinforce} = ${coutTotal} pixels (réserve : ${pixelStock})`;
        } else if (selectedReinforce > 0) {
            placementCostSummary.textContent = `Pose 1 px + solidification +${selectedReinforce} px = ${coutTotal} pixels (solidité finale ${1 + selectedReinforce})`;
        } else {
            placementCostSummary.textContent = `Coût : 1 pixel (réserve : ${pixelStock})`;
        }

        placementCostSummary.classList.toggle("form-message-error", !suffisant);
        if (confirmPlacementButton) {
            confirmPlacementButton.disabled = !suffisant;
        }
    }

    function renderReinforceChoices() {
        if (!reinforceOptions || !reinforceLabel) return;
        reinforceOptions.innerHTML = "";
        // la confirmation reprend le choix par défaut, qui reste modifiable pour cette pose.
        selectedReinforce = maxReinforce > 0 ? Math.min(defaultReinforce, Math.floor(maxReinforce)) : 0;

        if (maxReinforce <= 0) {
            reinforceLabel.textContent = "Solidification verrouillée (déblocable dans la boutique)";
            majResumeCoutConfirmation();
            return;
        }

        reinforceLabel.textContent = `Solidification disponible (jusqu'à +${maxReinforce})`;
        for (let level = 0; level <= maxReinforce; level++) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "reinforce-choice";
            if (level === selectedReinforce) btn.classList.add("is-selected");
            btn.textContent = level === 0 ? "Normal (+0)" : `+${level} (+${level} px)`;
            btn.addEventListener("click", () => {
                selectedReinforce = level;
                reinforceOptions.querySelectorAll(".reinforce-choice").forEach((b) => {
                    b.classList.toggle("is-selected", b === btn);
                });
                majResumeCoutConfirmation();
            });
            reinforceOptions.append(btn);
        }

        majResumeCoutConfirmation();
    }

    function ouvrirConfirmationPose() {
        if (!utilisateurConnecte || !fresqueChargee || !fresqueOuverte || !selectedCoords || enregistrementEnCours || pixelStock <= 0 || !confirmationDialog) return;

        // l'aperçu est dessiné sur la case, sans modifier la grille avant l'accord du serveur.
        placementPreviewActive = true;
        drawBoard();

        const couleurSpeciale = typeof SPECIAL_STYLES !== "undefined" ? SPECIAL_STYLES[selectedColor] : null;
        const meta = cellMeta[selectedCoords.y]?.[selectedCoords.x];
        const infoAuteur = meta?.username ? ` (occupée par ${meta.username})` : "";
        confirmationDescription.textContent = `Case (${selectedCoords.x}, ${selectedCoords.y})${infoAuteur}`;
        confirmationColorPreview.style.background = couleurSpeciale ? couleurSpeciale.css : selectedColor;
        confirmationColorLabel.textContent = couleurSpeciale ? couleurSpeciale.label : selectedColor.toUpperCase();
        renderReinforceChoices();
        confirmationDialog.showModal();
        confirmPlacementButton.focus();
    }

    function poserSelectionDirectement() {
        if (!utilisateurConnecte || !fresqueChargee || !fresqueOuverte || !selectedCoords || enregistrementEnCours) return;

        // Sans confirmation, la pose reprend le renforcement configuré par défaut.
        selectedReinforce = maxReinforce > 0 ? Math.min(defaultReinforce, Math.floor(maxReinforce)) : 0;
        if (pixelStock < calculerCoutTotal()) {
            message.textContent = "Tu n'as pas assez de pixels en réserve pour cette case.";
            return;
        }
        void enregistrerPixel();
    }

    function demanderConfirmationOuPoser() {
        if (skipPlacementConfirmationCheckbox?.checked) {
            poserSelectionDirectement();
            return;
        }
        ouvrirConfirmationPose();
    }

    function jouerSonPosePixel() {
        // vérifie si l'utilisateur a désactivé les sons dans ses paramètres
        const savedPrefs = JSON.parse(localStorage.getItem("fd_preferences") || "{}");
        if (savedPrefs.sound === false) return;
        sonPosePixel.currentTime = 0; // Remet le son à 0 seconde
        sonPosePixel.play().catch(() => {}); // joue le fichier .wav (.catch évite une erreur console si le navigateur bloque l'audio)
    }   

    async function enregistrerPixel() {
        const coutTotal = calculerCoutTotal();
        if (!utilisateurConnecte || !fresqueChargee || !fresqueOuverte || !selectedCoords || enregistrementEnCours || pixelStock < coutTotal) return;

        // le pixel ne change dans la grille qu'après la confirmation du serveur.
        const caseChoisie = { ...selectedCoords };
        const couleurChoisie = selectedColor;
        const renfortChoisi = maxReinforce > 0 ? selectedReinforce : 0;
        enregistrementEnCours = true;
        placeButton.disabled = true;
        palette.querySelectorAll(".color-choice").forEach((choice) => {
            choice.disabled = true;
        });
        message.textContent = "Enregistrement du pixel…";

        try {
            const reponse = await fetch(muralUrl, {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    x: caseChoisie.x,
                    y: caseChoisie.y,
                    color: couleurChoisie,
                    reinforce: renfortChoisi
                }),
            });
            const resultat = await reponse.json();

            if (!reponse.ok) {
                placementPreviewActive = false;
                if (reponse.status === 401) {
                    utilisateurConnecte = null;
                    selectedCoords = null;
                }
                if (resultat.code === "MURAL_CLOSED" || resultat.code === "MURAL_SCHEDULED") {
                    fresqueOuverte = false;
                    fresqueProgrammee = resultat.code === "MURAL_SCHEDULED";
                    afficherEtatFresque();
                    void chargerFresque();
                }
                message.textContent = resultat.message || "Le pixel n'a pas pu être enregistré.";
                return;
            }

            grid[caseChoisie.y][caseChoisie.x] = resultat.pixel.color;
            dessinerPixelDansCalque(caseChoisie.x, caseChoisie.y, resultat.pixel.color);
            cellMeta[caseChoisie.y][caseChoisie.x] = {
                username: resultat.pixel.username || utilisateurConnecte?.username || null,
                strength: Math.max(1, Number(resultat.pixel.strength || 1))
            };
            placementPreviewActive = false;

            if (resultat.progression) {
                syncProgressionState(resultat.progression);
            }

            const bonusText = resultat.coinsEarned > 0
                ? ` +${resultat.coinsEarned} pièces gagnées pour tes 500 pixels posés.`
                : "";
            const solidText = resultat.pixel.strength > 1
                ? ` (solidité ${resultat.pixel.strength})`
                : "";
            message.textContent = `Pixel enregistré en (${caseChoisie.x}, ${caseChoisie.y})${solidText}.${bonusText}`;
            drawBoard();
            jouerSonPosePixel();
            if (lirePreferencesLocales().autoRecenter === true) {
                recentrerSurCase(caseChoisie.x, caseChoisie.y);
            }
            canvas.focus({ preventScroll: true });
        } catch (_erreur) {
            placementPreviewActive = false;
            message.textContent = "Le pixel n'a pas pu être enregistré. Vérifie ta connexion et réessaie.";
        } finally {
            enregistrementEnCours = false;
            placementPreviewActive = false;
            drawBoard();

            if (!utilisateurConnecte) {
                mettreAJourEtatConnexion(false);
            } else {
                palette.querySelectorAll(".color-choice").forEach((choice) => {
                    choice.disabled = !fresqueChargee || !fresqueOuverte;
                });
                updateStockUI();
            }
        }
    }

    async function peindreZoneSelectionnee() {
        if (
            !areaPaintUnlocked
            || !utilisateurConnecte
            || !fresqueChargee
            || !fresqueOuverte
            || !areaPaintCells.length
            || areaPaintCells.length > 300
            || enregistrementEnCours
        ) return;

        const cases = areaPaintCells.map(({ x, y }) => ({ x, y }));
        const couleur = selectedColor;
        const renfort = maxReinforce > 0 ? Math.min(selectedReinforce, Math.floor(maxReinforce)) : 0;
        const coutEstime = calculerCoutZone(cases);
        if (!unlimitedPixels && coutEstime > pixelStock) {
            areaPaintStatus.textContent = `Il faut ${coutEstime} pixels, mais ta réserve en contient ${pixelStock}.`;
            return;
        }

        enregistrementEnCours = true;
        areaPaintControls.setAttribute("aria-busy", "true");
        areaPaintStatus.textContent = `Peinture de ${cases.length} case(s)…`;
        areaPaintApply.disabled = true;
        placeButton.disabled = true;
        palette.querySelectorAll(".color-choice").forEach((choice) => { choice.disabled = true; });
        let messageFinal = "";

        try {
            const reponse = await fetch(`${muralUrl}/batch`, {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ pixels: cases, color: couleur, reinforce: renfort }),
            });
            const resultat = await reponse.json();

            if (!reponse.ok) {
                if (reponse.status === 401) {
                    utilisateurConnecte = null;
                    mettreAJourEtatConnexion(false);
                }
                if (resultat.code === "MURAL_CLOSED" || resultat.code === "MURAL_SCHEDULED") {
                    fresqueOuverte = false;
                    fresqueProgrammee = resultat.code === "MURAL_SCHEDULED";
                    afficherEtatFresque();
                    void chargerFresque();
                }
                messageFinal = resultat.message || "La zone n'a pas pu être peinte.";
                areaPaintStatus.textContent = messageFinal;
                return;
            }

            (resultat.pixels || []).forEach((pixel) => appliquerPixelRecu(pixel, false));
            if (resultat.progression) syncProgressionState(resultat.progression);
            areaPaintCells = [];
            areaPaintStart = null;
            areaPaintEnd = null;
            areaPaintMode = false;
            messageFinal = `${resultat.pixelsPlaced} case(s) peinte(s). ${resultat.pixelsSpent} pixel(s) utilisés.`;
            areaPaintStatus.textContent = messageFinal;
            drawBoard();
            jouerSonPosePixel();
        } catch (_erreur) {
            messageFinal = "La zone n'a pas pu être peinte. Vérifie ta connexion et réessaie.";
            areaPaintStatus.textContent = messageFinal;
        } finally {
            enregistrementEnCours = false;
            areaPaintControls.removeAttribute("aria-busy");
            if (utilisateurConnecte) {
                palette.querySelectorAll(".color-choice").forEach((choice) => {
                    choice.disabled = !fresqueChargee || !fresqueOuverte;
                });
                updateStockUI();
            } else {
                mettreAJourEtatConnexion(false);
            }
            updateAreaPaintUI();
            if (messageFinal) areaPaintStatus.textContent = messageFinal;
        }
    }

    areaPaintToggle?.addEventListener("click", () => {
        if (!areaPaintUnlocked || !utilisateurConnecte || !fresqueChargee || !fresqueOuverte) return;
        areaPaintMode = !areaPaintMode;
        areaPaintPointerId = null;
        areaPaintStart = null;
        areaPaintEnd = null;
        areaPaintCells = [];
        areaPaintTooLarge = false;
        areaPaintStatus.textContent = areaPaintMode
            ? "Fais glisser sur la fresque pour choisir la zone."
            : "Sélection annulée.";
        updateAreaPaintUI();
        drawBoard();
    });

    areaPaintShape?.addEventListener("change", actualiserApercuZone);
    areaPaintStyle?.addEventListener("change", actualiserApercuZone);
    areaPaintApply?.addEventListener("click", () => { void peindreZoneSelectionnee(); });
    areaPaintCancel?.addEventListener("click", () => {
        areaPaintStart = null;
        areaPaintEnd = null;
        areaPaintCells = [];
        areaPaintTooLarge = false;
        areaPaintStatus.textContent = "Sélection effacée. Tu peux en dessiner une autre.";
        updateAreaPaintUI();
        drawBoard();
    });

    placeButton.addEventListener("click", demanderConfirmationOuPoser);
    confirmationDialog?.addEventListener("close", () => {
        if (utilisateurConnecte) canvas.focus({ preventScroll: true });
    });
    function annulerApercuPose() {
        placementPreviewActive = false;
        drawBoard();
        confirmationDialog?.close("cancel");
        if (utilisateurConnecte) canvas.focus({ preventScroll: true });
    }
    cancelPlacementButton?.addEventListener("click", annulerApercuPose);
    confirmationDialog?.addEventListener("cancel", () => {
        placementPreviewActive = false;
        drawBoard();
    });
    confirmPlacementButton?.addEventListener("click", () => {
        confirmationDialog?.close("confirm");
        enregistrerPixel();
    });
}

openingCountdowns.forEach((compteur) => {
    const slug = compteur.dataset.mural;
    if (!slug || slug === canvas?.dataset.mural) return;

    async function chargerHoraireEvenement() {
        try {
            const response = await fetch(`/api/murals/${encodeURIComponent(slug)}/status`, { cache: "no-store" });
            if (!response.ok) throw new Error("L'état de la fresque n'a pas pu être chargé.");
            const { mural } = await response.json();
            afficherCompteARebours(mural, chargerHoraireEvenement);
            return true;
        } catch (_error) {
            const label = compteur.querySelector("[data-opening-label]");
            if (label) label.textContent = "Horaire indisponible. Nouvelle tentative…";
            openingTimers.set(compteur, setTimeout(chargerHoraireEvenement, 15000));
            return false;
        }
    }

    void chargerHoraireEvenement();
});

async function chargerFresquesPrivees() {
    try {
        const response = await fetch("/api/rooms", { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) return null;
        const { rooms } = await response.json();
        return Array.isArray(rooms) ? rooms : null;
    } catch (_error) {
        return null;
    }
}

function lienFresquePrivee(slug) {
    return `room.html?room=${encodeURIComponent(slug)}`;
}

const homeRooms = document.querySelector("#home-rooms");
if (homeRooms) {
    const list = homeRooms.querySelector("#home-rooms-list");
    const empty = homeRooms.querySelector("#home-rooms-empty");
    const formatDate = new Intl.DateTimeFormat("fr-CA", { dateStyle: "medium", timeStyle: "short" });
    let demande = 0;
    let echeance;

    async function afficherFresquesActives() {
        const revision = ++demande;
        clearTimeout(echeance);
        const rooms = await chargerFresquesPrivees();
        if (revision !== demande) return;
        list.replaceChildren();
        homeRooms.hidden = !rooms;
        if (!rooms) return;

        empty.hidden = rooms.length > 0;
        let prochaineFermeture = Infinity;
        for (const room of rooms) {
            const item = document.createElement("li");
            const link = document.createElement("a");
            link.className = "back-link";
            link.href = lienFresquePrivee(room.slug);
            link.textContent = room.name;
            const time = document.createElement("time");
            time.dateTime = room.closesAt;
            const fermeture = Date.parse(room.closesAt);
            time.textContent = `Ferme le ${formatDate.format(fermeture)}`;
            prochaineFermeture = Math.min(prochaineFermeture, fermeture);
            item.append(link, time);
            list.append(item);
        }
        if (Number.isFinite(prochaineFermeture)) {
            const delai = Math.max(30000, prochaineFermeture - Date.now());
            echeance = setTimeout(afficherFresquesActives, Math.min(delai, 86400000));
        }
    }

    window.addEventListener("pagehide", () => {
        demande++;
        clearTimeout(echeance);
        list.replaceChildren();
        homeRooms.hidden = true;
    });
    window.addEventListener("pageshow", (event) => {
        if (event.persisted) void afficherFresquesActives();
    });
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) void afficherFresquesActives();
    });
    void afficherFresquesActives();
}

// Aperçu de la fresque sur la page d'accueil
const homePreviewCanvas = document.querySelector("#home-mural-preview");
const homePreviewCtx = homePreviewCanvas?.getContext("2d");
let homeBgCanvas = document.querySelector("#home-bg-mural");
if (!homeBgCanvas && document.body.classList.contains("home-page")) {
    homeBgCanvas = document.createElement("canvas");
    homeBgCanvas.id = "home-bg-mural";
    homeBgCanvas.className = "home-bg-mural";
    homeBgCanvas.width = 500;
    homeBgCanvas.height = 240;
    homeBgCanvas.setAttribute("aria-hidden", "true");
    Object.assign(homeBgCanvas.style, {
        position: "fixed",
        inset: "0",
        zIndex: "0",
        width: "100%",
        height: "100%",
        objectFit: "cover",
        imageRendering: "pixelated",
        pointerEvents: "none"
    });
    document.body.append(homeBgCanvas);
}
const homeBgCtx = homeBgCanvas?.getContext("2d");

if ((homePreviewCanvas && homePreviewCtx) || (homeBgCanvas && homeBgCtx)) {
    let previewWidth = homePreviewCanvas?.width || 500;
    let previewHeight = homePreviewCanvas?.height || 240;
    let bgWidth = homeBgCanvas?.width || 500;
    let bgHeight = homeBgCanvas?.height || 240;

    let fondAffiche = "main";
    let demandeFond = 0;
    let echeanceFond;
    let bgSocket;

    function dessinerPixelDansCanvas(contexte, largeur, hauteur, x, y, colorValue) {
        if (!contexte || x < 0 || x >= largeur || y < 0 || y >= hauteur) return;
        // Les cases libres laissent apparaître le quadrillage de la carte d’accueil.
        if (String(colorValue || "").toLowerCase() === "#ffffff") {
            contexte.clearRect(x, y, 1, 1);
            return;
        }

        if (colorValue.startsWith("special:") && typeof SPECIAL_STYLES !== "undefined" && SPECIAL_STYLES[colorValue]) {
            const stops = SPECIAL_STYLES[colorValue].stops;
            contexte.fillStyle = stops[Math.floor(stops.length / 2)] || "#f5d328";
        } else {
            contexte.fillStyle = colorValue;
        }
        contexte.fillRect(x, y, 1, 1);
    }

    // fonction pour dessiner un seul pixel
    function dessinerPixelApercu(x, y, colorValue) {
        if (homePreviewCtx) {
            dessinerPixelDansCanvas(homePreviewCtx, previewWidth, previewHeight, x, y, colorValue);
        }
        if (homeBgCtx && fondAffiche === "main") {
            dessinerPixelDansCanvas(homeBgCtx, bgWidth, bgHeight, x, y, colorValue);
        }
    }

    function remplirFondAccueil(data) {
        if (!homeBgCanvas || !homeBgCtx || !data?.pixels) return;
        if (data.mural?.width && data.mural?.height) {
            bgWidth = Number(data.mural.width);
            bgHeight = Number(data.mural.height);
            homeBgCanvas.width = bgWidth;
            homeBgCanvas.height = bgHeight;
        }
        homeBgCtx.clearRect(0, 0, bgWidth, bgHeight);
        data.pixels.forEach((p) => dessinerPixelDansCanvas(homeBgCtx, bgWidth, bgHeight, p.x, p.y, p.color));
    }

    let mainMuralDataCache = null;

    // Chargement initial de la fresque depuis le serveur
    fetch("/api/murals/main/pixels", { credentials: "same-origin" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
            if (!data?.pixels) return;
            mainMuralDataCache = data;
            if (homePreviewCanvas && homePreviewCtx) {
                if (data.mural?.width && data.mural?.height) {
                    previewWidth = Number(data.mural.width);
                    previewHeight = Number(data.mural.height);
                    homePreviewCanvas.width = previewWidth;
                    homePreviewCanvas.height = previewHeight;
                }
                homePreviewCtx.clearRect(0, 0, previewWidth, previewHeight);
                data.pixels.forEach((p) => dessinerPixelDansCanvas(homePreviewCtx, previewWidth, previewHeight, p.x, p.y, p.color));
            }
            if (fondAffiche === "main") {
                remplirFondAccueil(data);
            }
        })
        .catch(() => {});

    function revenirAuFondPublic() {
        demandeFond++;
        clearTimeout(echeanceFond);
        bgSocket?.disconnect();
        bgSocket = null;
        if (fondAffiche === "main") return;
        fondAffiche = "main";
        if (mainMuralDataCache) remplirFondAccueil(mainMuralDataCache);
        else homeBgCtx.clearRect(0, 0, bgWidth, bgHeight);
    }

    function derniereFresqueConsultee() {
        try {
            const slug = (localStorage.getItem("fd_last_mural") || "").trim();
            if (/^[a-z0-9-]{1,64}$/.test(slug)) return slug;
        } catch (_error) {}
        return "main";
    }

    async function chargerFondAccueil() {
        revenirAuFondPublic();
        const demande = demandeFond;
        const slug = derniereFresqueConsultee();
        if (slug === "main") return;

        const prive = slug.startsWith("prive-");
        try {
            const response = await fetch(`/api/murals/${encodeURIComponent(slug)}/pixels`, {
                credentials: "same-origin",
                cache: "no-store"
            });
            if (!response.ok) return;
            const data = await response.json();
            if (demande !== demandeFond || !Array.isArray(data.pixels) || (prive && !data.mural?.isOpen)) return;

            if (prive) {
                const delai = Date.parse(data.mural.closesAt) - data.mural.serverNow;
                if (Number.isFinite(delai)) {
                    if (delai <= 0) return;
                    echeanceFond = setTimeout(chargerFondAccueil, Math.min(delai, 86400000));
                }
            }
            fondAffiche = slug;
            remplirFondAccueil(data);

            if (typeof window.io !== "function") return;
            const socket = window.io({ path: "/api/socket.io/" });
            bgSocket = socket;
            socket.on("connect", () => {
                socket.timeout(5000).emit("mural:join", slug, (erreur, resultat) => {
                    if (prive && !erreur && resultat?.ok === false && demande === demandeFond) revenirAuFondPublic();
                });
            });
            socket.on("pixel:placed", (pixel) => {
                if (pixel && demande === demandeFond && fondAffiche === slug) {
                    dessinerPixelDansCanvas(homeBgCtx, bgWidth, bgHeight, pixel.x, pixel.y, pixel.color);
                }
            });
            socket.on("pixels:placed", (pixels) => {
                if (demande !== demandeFond || fondAffiche !== slug || !Array.isArray(pixels)) return;
                pixels.forEach((pixel) => dessinerPixelDansCanvas(homeBgCtx, bgWidth, bgHeight, pixel.x, pixel.y, pixel.color));
            });
        } catch (_error) {}
    }

    if (homeBgCanvas && homeBgCtx) {
        window.addEventListener("pagehide", revenirAuFondPublic);
        window.addEventListener("pageshow", (event) => {
            if (event.persisted) void chargerFondAccueil();
        });
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden && derniereFresqueConsultee().startsWith("prive-")) void chargerFondAccueil();
        });
        void chargerFondAccueil();
    }

    // Mise à jour en temps réel via Socket.io dès qu'un joueur pose un pixel
    if (typeof window.io === "function") {
        const previewSocket = window.io({ path: "/api/socket.io/" });
        previewSocket.on("connect", () => {
            previewSocket.emit("mural:join", "main");
        });
        previewSocket.on("pixel:placed", (pixel) => {
            if (pixel) dessinerPixelApercu(pixel.x, pixel.y, pixel.color);
        });
        previewSocket.on("pixels:placed", (pixels) => {
            if (!Array.isArray(pixels)) return;
            pixels.forEach((pixel) => dessinerPixelApercu(pixel.x, pixel.y, pixel.color));
        });

    }
}

(function initNotificationsCenter() {
    const notifLinks = Array.from(document.querySelectorAll('.user-nav a[href="#notifications"]'));
    if (notifLinks.length === 0) return;

    const READ_STORAGE_KEY = "fd_read_notifications";
    let readIds = new Set();
    try {
        const saved = JSON.parse(localStorage.getItem(READ_STORAGE_KEY) || "[]");
        if (Array.isArray(saved)) readIds = new Set(saved.map(String));
    } catch (_error) {}

    function saveReadIds() {
        try {
            localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(Array.from(readIds).slice(-120)));
        } catch (_error) {}
    }

    const badges = notifLinks.map((link) => {
        link.classList.add("notif-trigger");
        link.setAttribute("role", "button");
        link.setAttribute("aria-expanded", "false");
        link.setAttribute("aria-controls", "notif-panel");
        const badge = document.createElement("span");
        badge.className = "notif-badge";
        badge.hidden = true;
        link.append(badge);
        return badge;
    });

    const panel = document.createElement("aside");
    panel.id = "notif-panel";
    panel.className = "notif-panel";
    panel.setAttribute("aria-label", "Centre de notifications");
    panel.hidden = true;

    const panelHeader = document.createElement("div");
    panelHeader.className = "notif-panel-header";
    const panelTitle = document.createElement("h2");
    panelTitle.textContent = "Notifications";
    const headerActions = document.createElement("div");
    headerActions.className = "notif-header-actions";
    const markAllBtn = document.createElement("button");
    markAllBtn.type = "button";
    markAllBtn.className = "notif-mark-read";
    markAllBtn.textContent = "Tout lire";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "controls-close-btn notif-close-btn";
    closeBtn.setAttribute("aria-label", "Fermer les notifications");
    closeBtn.textContent = "×";
    headerActions.append(markAllBtn, closeBtn);
    panelHeader.append(panelTitle, headerActions);

    const listEl = document.createElement("div");
    listEl.className = "notif-list";

    const footerEl = document.createElement("div");
    footerEl.className = "notif-panel-footer";
    const newsLink = document.createElement("a");
    newsLink.href = "news.html";
    newsLink.textContent = "Toutes les annonces";
    const trophiesLink = document.createElement("a");
    trophiesLink.href = "achievement.html";
    trophiesLink.textContent = "Voir les trophées";
    footerEl.append(newsLink, trophiesLink);

    panel.append(panelHeader, listEl, footerEl);
    document.body.append(panel);

    let currentItems = [];
    let isLoaded = false;

    function updateBadges() {
        const unread = currentItems.filter((item) => !readIds.has(item.id)).length;
        badges.forEach((badge) => {
            badge.hidden = unread === 0;
            badge.textContent = unread > 9 ? "9+" : String(unread);
        });
        markAllBtn.disabled = unread === 0;
    }

    function renderNotifications() {
        listEl.innerHTML = "";
        if (!isLoaded) {
            const p = document.createElement("p");
            p.className = "notif-empty";
            p.textContent = "Chargement des notifications…";
            listEl.append(p);
            return;
        }

        if (currentItems.length === 0) {
            const p = document.createElement("p");
            p.className = "notif-empty";
            p.textContent = "Aucune notification pour le moment.";
            listEl.append(p);
            updateBadges();
            return;
        }

        currentItems.forEach((item) => {
            const unread = !readIds.has(item.id);
            const row = document.createElement("a");
            row.href = item.href;
            row.className = "notif-item";
            if (unread) row.classList.add("is-unread");

            const top = document.createElement("div");
            top.className = "notif-item-top";
            const tag = document.createElement("span");
            tag.className = `notif-tag ${item.tagClass || ""}`;
            tag.textContent = item.tag;
            top.append(tag);
            if (unread) {
                const dot = document.createElement("span");
                dot.className = "notif-unread-dot";
                dot.setAttribute("aria-label", "Non lu");
                top.append(dot);
            }

            const title = document.createElement("strong");
            title.className = "notif-item-title";
            title.textContent = item.title;

            const desc = document.createElement("p");
            desc.className = "notif-item-desc";
            desc.textContent = item.description;

            row.append(top, title, desc);
            const marquerLu = () => {
                readIds.add(item.id);
                saveReadIds();
                row.classList.remove("is-unread");
                row.querySelector(".notif-unread-dot")?.remove();
                updateBadges();
            };
            row.addEventListener("click", () => {
                marquerLu();
                setPanelOpen(false);
            });
            row.addEventListener("auxclick", marquerLu);
            listEl.append(row);
        });

        updateBadges();
    }

    const ANNOUNCEMENT_NOTIFICATION_TAGS = {
        update: "Annonce",
        event: "Évènement",
        community: "Communauté"
    };

    let annoncesRecentesPromise = null;
    function chargerAnnoncesRecentes() {
        if (!annoncesRecentesPromise) {
            annoncesRecentesPromise = fetch("/api/announcements?limit=5", { cache: "no-store" })
                .then((r) => (r.ok ? r.json() : null))
                .then((data) => (Array.isArray(data?.announcements) ? data.announcements : []))
                .catch(() => []);
        }
        return annoncesRecentesPromise;
    }

    const homeTickerText = document.querySelector(".banner-news .ticker-text");
    if (homeTickerText) {
        chargerAnnoncesRecentes().then((annonces) => {
            const derniere = annonces[0];
            if (!derniere) return;
            const resume = String(derniere.body || "").replace(/\s+/g, " ").trim();
            homeTickerText.textContent = resume
                ? `${derniere.title} — ${resume}`
                : derniere.title;
        });
    }

    const POPUP_SESSION_KEY = "fd_notif_popup_shown";
    let notifToastEl = null;
    let notifToastTimer = null;

    function hideNotifToast() {
        clearTimeout(notifToastTimer);
        notifToastTimer = null;
        if (notifToastEl) {
            notifToastEl.remove();
            notifToastEl = null;
        }
    }

    function showNotifToast(unreadCount) {
        if (unreadCount <= 0 || !panel.hidden) return;
        hideNotifToast();

        const toast = document.createElement("div");
        toast.className = "notif-toast";
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");

        const text = document.createElement("p");
        text.className = "notif-toast-text";
        text.textContent = unreadCount === 1
            ? "Vous avez 1 nouvelle notification"
            : `Vous avez ${unreadCount} nouvelles notifications`;

        const actions = document.createElement("div");
        actions.className = "notif-toast-actions";

        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "notif-toast-open";
        openBtn.textContent = "Voir";
        openBtn.addEventListener("click", (event) => {
            event.stopPropagation();
            hideNotifToast();
            setPanelOpen(true);
        });

        const dismissBtn = document.createElement("button");
        dismissBtn.type = "button";
        dismissBtn.className = "notif-toast-close";
        dismissBtn.setAttribute("aria-label", "Fermer la notification");
        dismissBtn.textContent = "×";
        dismissBtn.addEventListener("click", (event) => {
            event.stopPropagation();
            hideNotifToast();
        });

        actions.append(openBtn, dismissBtn);
        toast.append(text, actions);
        document.body.append(toast);
        notifToastEl = toast;

        notifToastTimer = setTimeout(() => {
            hideNotifToast();
        }, 7500);
    }

    async function loadNotifications({ forcePopup = false } = {}) {
        const items = [];

        const [authUser, progData, achRes, forestRes, oceanRes, announcements] = await Promise.all([
            window.fdAuthReady ? window.fdAuthReady.catch(() => null) : Promise.resolve(null),
            progressionReady.catch(() => null),
            fetch("/api/progression/achievements", { credentials: "same-origin", cache: "no-store" })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null),
            fetch("/api/murals/forest/status", { cache: "no-store" })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null),
            fetch("/api/murals/traversee-aventureuse/status", { cache: "no-store" })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null),
            chargerAnnoncesRecentes()
        ]);

        const isAuthenticated = Boolean(authUser || progData?.progression || achRes?.user);
        if (isAuthenticated) {
            const supportRes = await fetch("/api/contact/threads", { credentials: "same-origin", cache: "no-store" })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null);
            const supportThreads = Array.isArray(supportRes?.threads) ? supportRes.threads : [];
            supportThreads.forEach((t) => {
                const rawLast = String(t.lastMessage || "").replace(/\s+/g, " ").trim();
                const preview = rawLast.length > 100 ? `${rawLast.slice(0, 97)}…` : rawLast;
                if (t.status === "resolved") {
                    items.push({
                        id: `support:${t.id}:resolved:${t.closedAt || t.updatedAt}`,
                        tag: "Support",
                        tagClass: "is-green",
                        title: `Dossier #${t.id} clôturé`,
                        description: t.closedByUsername
                            ? `Clôturé par ${t.closedByUsername}${preview ? ` — ${preview}` : "."}`
                            : (preview || "Ta discussion a été marquée comme traitée."),
                        href: `contact.html#thread-${t.id}`
                    });
                } else if (t.lastSenderRole === "staff") {
                    items.push({
                        id: `support:${t.id}:reply:${t.updatedAt}`,
                        tag: "Support",
                        tagClass: "is-gold",
                        title: `Nouvelle réponse sur ton dossier #${t.id}`,
                        description: preview || "Le staff a répondu à ta demande.",
                        href: `contact.html#thread-${t.id}`
                    });
                }
            });
        }

        announcements.forEach((a) => {
            const rawBody = String(a.body || "").replace(/\s+/g, " ").trim();
            const desc = rawBody.length > 120 ? `${rawBody.slice(0, 117)}…` : rawBody;
            items.push({
                id: `announcement:${a.id}`,
                tag: ANNOUNCEMENT_NOTIFICATION_TAGS[a.category] || "Annonce",
                tagClass: a.isFeatured ? "is-gold" : "is-accent",
                title: a.title,
                description: desc,
                href: a.linkUrl || "news.html"
            });
        });

        if (achRes?.user && Array.isArray(achRes.readyItems) && achRes.readyItems.length > 0) {
            const ready = achRes.readyItems;
            const totalCoins = ready.reduce((sum, entry) => sum + Number(entry.coins || 0), 0);
            const sampleNames = ready.slice(0, 2).map((entry) => entry.name).join(", ");
            items.push({
                id: `trophies-ready:${ready.map((e) => e.id).sort().join(",")}`,
                tag: "Trophée",
                tagClass: "is-gold",
                title: totalCoins === 0 ? "Trophée à valider" : ready.length === 1
                    ? `Récompense prête : ${ready[0].name}`
                    : `${ready.length} récompenses de trophées prêtes`,
                description: totalCoins === 0 ? sampleNames : ready.length === 1
                    ? `Réclame +${totalCoins} pièces${ready[0].titleLabel ? ` et le titre ${ready[0].titleLabel}` : ""}.`
                    : `${sampleNames}${ready.length > 2 ? "…" : ""} (+${totalCoins} pièces à réclamer).`,
                href: "achievement.html"
            });
        }

        if (progData?.progression) {
            const p = progData.progression;
            if (Number(p.pixelStock) >= Number(p.maxPixelStock || 50)) {
                items.push({
                    id: `stock-full:${p.maxPixelStock}`,
                    tag: "Réserve",
                    tagClass: "is-accent",
                    title: `Réserve pleine (${p.pixelStock} / ${p.maxPixelStock} px)`,
                    description: "Ta réserve est au maximum. Pose des pixels ou agrandis-la en boutique.",
                    href: "index.html"
                });
            }
        }

        const eventEntries = [
            { data: oceanRes?.mural, name: "Traversée aventureuse", href: "event2.html", extra: "avec largages +5 pixels" },
            { data: forestRes?.mural, name: "La Clairière des lucioles", href: "event.html", extra: "fresque forestière 100 × 100" }
        ];

        eventEntries.forEach(({ data, name, href, extra }) => {
            if (!data) return;
            if (data.isOpen) {
                items.push({
                    id: `event:${data.slug}:open`,
                    tag: "Évènement",
                    tagClass: "is-green",
                    title: `${name} est ouverte`,
                    description: `Participe dès maintenant (${extra}).`,
                    href
                });
            } else if (data.isScheduled) {
                items.push({
                    id: `event:${data.slug}:scheduled`,
                    tag: "À venir",
                    tagClass: "is-gold",
                    title: `${name} bientôt ouverte`,
                    description: "Consulte le compte à rebours avant le lancement.",
                    href
                });
            }
        });

        items.push(
            {
                id: "news:20261206-mural-500x240",
                tag: "Nouveauté",
                tagClass: "is-accent",
                title: "Fresque principale agrandie en 500 × 240",
                description: "Quatre fois plus d'espace et réserve évolutive de 50 à 300 px en boutique.",
                href: "index.html"
            },
            {
                id: "news:20261206-trophies",
                tag: "Nouveauté",
                tagClass: "",
                title: "Trophées évolutifs et titres spéciaux",
                description: "Débloque des pièces et 14 titres spéciaux à équiper sur ton profil.",
                href: "achievement.html"
            }
        );

        currentItems = items;
        isLoaded = true;
        renderNotifications();

        const unread = currentItems.filter((item) => !readIds.has(item.id)).length;
        if (isAuthenticated && unread > 0) {
            let alreadyShown = false;
            try {
                alreadyShown = sessionStorage.getItem(POPUP_SESSION_KEY) === "1";
            } catch (_error) {}
            if (forcePopup || !alreadyShown) {
                try {
                    sessionStorage.setItem(POPUP_SESSION_KEY, "1");
                } catch (_error) {}
                showNotifToast(unread);
            }
        }
    }

    let lastNotifTrigger = null;

    function setPanelOpen(open, { restoreFocus = false } = {}) {
        if (open) hideNotifToast();
        panel.hidden = !open;
        notifLinks.forEach((link) => {
            link.setAttribute("aria-expanded", String(open));
            link.classList.toggle("is-notif-open", open);
        });
        if (open) {
            if (topbarMenus?.classList.contains("is-open")) {
                topbarMenus.classList.remove("is-open");
                navToggle?.setAttribute("aria-expanded", "false");
            }
            renderNotifications();
            closeBtn.focus({ preventScroll: true });
        } else if (restoreFocus) {
            if (lastNotifTrigger && lastNotifTrigger.offsetParent !== null) {
                lastNotifTrigger.focus({ preventScroll: true });
            } else if (navToggle && navToggle.offsetParent !== null) {
                navToggle.focus({ preventScroll: true });
            }
        }
    }

    notifLinks.forEach((link) => {
        link.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            lastNotifTrigger = link;
            setPanelOpen(panel.hidden, { restoreFocus: !panel.hidden });
        });
        link.addEventListener("keydown", (event) => {
            if (event.key === " ") {
                event.preventDefault();
                lastNotifTrigger = link;
                setPanelOpen(panel.hidden, { restoreFocus: !panel.hidden });
            }
        });
    });

    closeBtn.addEventListener("click", () => setPanelOpen(false, { restoreFocus: true }));

    markAllBtn.addEventListener("click", () => {
        currentItems.forEach((item) => readIds.add(item.id));
        saveReadIds();
        renderNotifications();
    });

    document.addEventListener("click", (event) => {
        if (panel.hidden) return;
        if (panel.contains(event.target)) return;
        if (notifLinks.some((link) => link.contains(event.target))) return;
        setPanelOpen(false);
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !panel.hidden) {
            setPanelOpen(false, { restoreFocus: true });
        }
    });

    window.fdRefreshNotifications = (options) => loadNotifications(options);
    window.fdMarkNotificationPrefixRead = (prefix) => {
        if (!prefix) return;
        let changed = false;
        currentItems.forEach((item) => {
            if (item.id.startsWith(prefix) && !readIds.has(item.id)) {
                readIds.add(item.id);
                changed = true;
            }
        });
        if (changed) {
            saveReadIds();
            renderNotifications();
        }
    };
    loadNotifications();
})();
