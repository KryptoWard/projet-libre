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
        if (window.innerWidth > 980 && !navToggle.classList.contains("burger-always")) {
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

const boardWidth = 250;
const boardHeight = 120;

let colors = typeof BASE_COLORS !== "undefined" ? [...BASE_COLORS] : ["#ffffff", "#222222"];

const canvas = document.querySelector("#pixel-board");
const ctx = canvas?.getContext("2d");
const viewport = document.querySelector(".canvas-viewport");
const palette = document.querySelector("#palette");
const placeButton = document.querySelector("#place-pixel");
const selectionMessageEl = document.querySelector("#selection-message");
const controlsPanel = document.querySelector("#controls-panel");
const toggleControlsBtn = document.querySelector("#toggle-controls-btn");
const closeControlsBtn = document.querySelector("#close-controls-btn");
const authLockNotice = document.querySelector("#auth-lock-notice");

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
const placementCostSummary = document.querySelector("#placement-cost-summary");
const cancelPlacementButton = document.querySelector("#cancel-pixel-placement");
const confirmPlacementButton = document.querySelector("#confirm-pixel-placement");
const liveStatus = document.querySelector("#live-status");

// bouton pour masquer / réafficher la palette
if (toggleControlsBtn && controlsPanel) {
    function setControlsOpen(isOpen) {
        controlsPanel.classList.toggle("is-hidden", !isOpen);
        controlsPanel.setAttribute("aria-hidden", String(!isOpen));
        toggleControlsBtn.textContent = isOpen ? "Masquer la palette" : "Afficher la palette";
        toggleControlsBtn.setAttribute("aria-expanded", String(isOpen));
    }

    toggleControlsBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        const isCurrentlyHidden = controlsPanel.classList.contains("is-hidden");
        setControlsOpen(isCurrentlyHidden);
    });

    closeControlsBtn?.addEventListener("click", (event) => {
        event.stopPropagation();
        setControlsOpen(false);
    });
}

if (canvas && ctx && viewport && palette && placeButton && selectionMessageEl) {
    const message = selectionMessageEl;
    const cellSize = 12;
    canvas.width = boardWidth * cellSize;
    canvas.height = boardHeight * cellSize;

    const stockBox = document.querySelector("#pixel-stock-box");
    const stockCountEl = document.querySelector("#pixel-stock");
    const stockMaxEl = document.querySelector("#pixel-stock-max");
    const stockTimerEl = document.querySelector("#stock-timer");

    let pixelStock = 5;
    let maxPixelStock = typeof MAX_PIXEL_STOCK !== "undefined" ? MAX_PIXEL_STOCK : 500;
    let regenIntervalMs = 10000;
    let pixelsPerMinute = 6;
    let nextPixelAt = Date.now() + regenIntervalMs;
    let maxReinforce = 0;
    let selectedReinforce = 0;
    let rechargeInterval = null;

    const grid = Array.from({ length: boardHeight }, () => Array(boardWidth).fill("#ffffff"));
    const cellMeta = Array.from({ length: boardHeight }, () => Array(boardWidth).fill(null));
    let selectedCoords = null;
    let selectedColor = colors[0];
    let utilisateurConnecte = null;
    let fresqueChargee = false;
    let erreurChargementFresque = false;
    let enregistrementEnCours = false;
    let socketFresque = null;
    let synchronisationEnCours = false;
    let pixelsRecusPendantSynchronisation = [];

    // Variables de Zoom & Déplacement
    let scale = 1;
    let panX = 0;
    let panY = 0;
    let isDragging = false;
    let dragMoved = false;
    let startX = 0;
    let startY = 0;
    const activePointers = new Map();
    let pinchStartDistance = 0;
    let pinchStartScale = 1;
    let pinchStartPanX = 0;
    let pinchStartPanY = 0;
    let pinchStartMidX = 0;
    let pinchStartMidY = 0;
    let suppressClickUntil = 0;

    function syncProgressionState(progression) {
        if (!progression) return;
        maxPixelStock = Number(progression.maxPixelStock || maxPixelStock);
        pixelStock = Math.min(maxPixelStock, Number(progression.pixelStock ?? pixelStock));
        regenIntervalMs = Number(progression.regenIntervalMs || 10000);
        pixelsPerMinute = Number(progression.pixelsPerMinute || 6);
        nextPixelAt = pixelStock >= maxPixelStock
            ? Date.now() + regenIntervalMs
            : Date.now() + Number(progression.nextPixelMs ?? regenIntervalMs);
        maxReinforce = Number(progression.maxReinforce || 0);

        const purchases = Array.isArray(progression.purchases) ? progression.purchases : [];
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

        updateStockUI();
    }

    function updateStockUI() {
        if (!stockBox || !stockCountEl || !stockTimerEl) return;

        stockCountEl.textContent = String(pixelStock);
        if (stockMaxEl) stockMaxEl.textContent = String(maxPixelStock);

        if (pixelStock >= maxPixelStock) {
            stockTimerEl.textContent = `Réserve pleine (${maxPixelStock} max)`;
        } else {
            const remainingSeconds = Math.max(1, Math.ceil((nextPixelAt - Date.now()) / 1000));
            stockTimerEl.textContent = `Prochain pixel dans ${remainingSeconds} s (${pixelsPerMinute} px/min)`;
        }

        // Met à jour l'état du bouton Poser le pixel
        if (utilisateurConnecte) {
            if (pixelStock <= 0) {
                placeButton.disabled = true;
                placeButton.textContent = "Aucun pixel en réserve";
            } else {
                placeButton.textContent = "Poser le pixel";
                placeButton.disabled = !selectedCoords || !fresqueChargee || enregistrementEnCours;
            }
        }
    }

    function startPixelRecharge() {
        if (rechargeInterval) return; // évite de lancer deux timers en même temps

        rechargeInterval = setInterval(() => {
            if (!utilisateurConnecte) return;

            if (pixelStock >= maxPixelStock) {
                nextPixelAt = Date.now() + regenIntervalMs;
                updateStockUI();
                return;
            }

            const now = Date.now();
            if (now >= nextPixelAt) {
                const gained = Math.floor((now - nextPixelAt) / regenIntervalMs) + 1;
                pixelStock = Math.min(maxPixelStock, pixelStock + gained);
                nextPixelAt = pixelStock >= maxPixelStock
                    ? now + regenIntervalMs
                    : nextPixelAt + gained * regenIntervalMs;
            }

            updateStockUI();
        }, 250);
    }

    function updateTransform() {
        // On redimensionne réellement le canvas au lieu de l'étirer avec scale()
        const baseWidth = 900; // Largeur d'affichage à 100%
        const baseHeight = baseWidth * (boardHeight / boardWidth);

        canvas.style.width = `${baseWidth * scale}px`;
        canvas.style.height = `${baseHeight * scale}px`;
        canvas.style.transform = `translate(${panX}px, ${panY}px)`;

        if (zoomLevelLabel) {
            zoomLevelLabel.textContent = `${Math.round(scale * 100)}%`;
        }
    }

    function setZoom(newScale) {
        scale = Math.min(Math.max(newScale, 0.5), 8); // Zoom entre 50% et 800%
        updateTransform();
    }

    // Zoom à la molette
    viewport.addEventListener("wheel", (event) => {
        event.preventDefault();
        const factor = event.deltaY < 0 ? 1.15 : 0.85;
        setZoom(scale * factor);
    }, { passive: false });

    zoomInBtn?.addEventListener("click", () => setZoom(scale * 1.25));
    zoomOutBtn?.addEventListener("click", () => setZoom(scale * 0.8));
    zoomResetBtn?.addEventListener("click", () => {
        scale = 1;
        panX = 0;
        panY = 0;
        updateTransform();
    });

    // Déplacement de la fresque par glisser-déposer
    viewport.addEventListener("pointerdown", (event) => {
        activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

        if (activePointers.size === 1) {
            isDragging = true;
            dragMoved = false;
            startX = event.clientX - panX;
            startY = event.clientY - panY;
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
        if (!activePointers.has(event.pointerId)) return;
        activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

        if (activePointers.size === 2) {
            const pts = Array.from(activePointers.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            const midX = (pts[0].x + pts[1].x) / 2;
            const midY = (pts[0].y + pts[1].y) / 2;
            const rect = viewport.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            const newScale = Math.min(Math.max(pinchStartScale * (dist / pinchStartDistance), 0.5), 8);
            const ratio = newScale / pinchStartScale;
            const relX = pinchStartMidX - centerX;
            const relY = pinchStartMidY - centerY;

            panX = (midX - centerX) - (relX - pinchStartPanX) * ratio;
            panY = (midY - centerY) - (relY - pinchStartPanY) * ratio;
            scale = newScale;
            dragMoved = true;
            suppressClickUntil = Date.now() + 300;
            updateTransform();
            return;
        }

        if (!isDragging || activePointers.size !== 1) return;
        const dx = event.clientX - startX;
        const dy = event.clientY - startY;
        if (Math.abs(dx - panX) > 4 || Math.abs(dy - panY) > 4) {
            dragMoved = true;
        }
        panX = dx;
        panY = dy;
        updateTransform();
    });

    function handlePointerEnd(event) {
        if (!activePointers.has(event.pointerId)) return;
        const wasPinching = activePointers.size >= 2;
        activePointers.delete(event.pointerId);

        if (wasPinching) {
            suppressClickUntil = Date.now() + 300;
            dragMoved = true;
        }

        if (activePointers.size === 1) {
            const remaining = Array.from(activePointers.values())[0];
            startX = remaining.x - panX;
            startY = remaining.y - panY;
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

    function drawBoard() {
        for (let y = 0; y < boardHeight; y++) {
            for (let x = 0; x < boardWidth; x++) {
                fillPixelCell(x, y, grid[y][x]);
            }
        }

        const savedPrefs = JSON.parse(localStorage.getItem("fd_preferences") || "{}");
        if (savedPrefs.grid !== false) {
            ctx.strokeStyle = "rgba(0, 0, 0, 0.15)";
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            for (let x = 0; x <= boardWidth; x++) {
                ctx.moveTo(x * cellSize, 0);
                ctx.lineTo(x * cellSize, canvas.height);
            }
            for (let y = 0; y <= boardHeight; y++) {
                ctx.moveTo(0, y * cellSize);
                ctx.lineTo(canvas.width, y * cellSize);
            }
            ctx.stroke();
        }

        if (selectedCoords) {
            ctx.strokeStyle = "#111111";
            ctx.lineWidth = 1.5;
            ctx.strokeRect(
                selectedCoords.x * cellSize + 0.5,
                selectedCoords.y * cellSize + 0.5,
                cellSize - 1,
                cellSize - 1
            );
        }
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
        return `${parts.join(" · ")}. Appuie sur Entrée ou sur le bouton pour poser.`;
    }

    function rebuildPalette() {
        const legend = palette.querySelector("legend");
        palette.innerHTML = "";
        if (legend) palette.append(legend);

        if (!colors.includes(selectedColor)) {
            selectedColor = colors[0];
        }

        colors.forEach((color, index) => {
            const choice = document.createElement("button");
            choice.className = "color-choice";
            choice.type = "button";
            choice.disabled = !utilisateurConnecte || !fresqueChargee || enregistrementEnCours;

            if (color.startsWith("special:") && typeof SPECIAL_STYLES !== "undefined" && SPECIAL_STYLES[color]) {
                choice.style.background = SPECIAL_STYLES[color].css;
                choice.title = SPECIAL_STYLES[color].label;
                choice.setAttribute("aria-label", SPECIAL_STYLES[color].label);
            } else {
                choice.style.backgroundColor = color;
                choice.setAttribute("aria-label", "Couleur " + (index + 1));
            }

            if (color === selectedColor) choice.classList.add("is-selected");

            choice.addEventListener("click", () => {
                if (!utilisateurConnecte || !fresqueChargee || enregistrementEnCours) return;

                const previousChoice = palette.querySelector(".color-choice.is-selected");
                if (previousChoice) previousChoice.classList.remove("is-selected");
                choice.classList.add("is-selected");
                selectedColor = color;
                message.textContent = selectedCoords
                    ? decrireCaseSelectionnee(selectedCoords.x, selectedCoords.y)
                    : "Couleur choisie. Clique une case ou utilise une flèche pour placer le curseur.";
                canvas.focus({ preventScroll: true });
            });

            palette.append(choice);
        });
    }

    function mettreAJourEtatConnexion(estConnecte) {
        if (controlsPanel) controlsPanel.classList.toggle("is-locked", !estConnecte);
        if (viewport) viewport.classList.toggle("is-locked", !estConnecte);
        if (authLockNotice) authLockNotice.hidden = estConnecte;
        if (stockBox) stockBox.hidden = !estConnecte;

        if (estConnecte) {
            updateStockUI();
            startPixelRecharge();
        }

        palette.querySelectorAll(".color-choice").forEach((choice) => {
            choice.disabled = !estConnecte || !fresqueChargee || enregistrementEnCours;
        });

        if (!estConnecte) {
            selectedCoords = null;
            placeButton.disabled = true;
            placeButton.textContent = "Connexion requise";
            message.textContent = "Connecte-toi pour sélectionner une case et poser un pixel.";
            drawBoard();
        } else {
            if (erreurChargementFresque) {
                message.textContent = "La fresque n'a pas pu être chargée. Recharge la page pour réessayer.";
            } else if (!fresqueChargee) {
                message.textContent = "Chargement de la fresque…";
            } else if (selectedCoords) {
                message.textContent = decrireCaseSelectionnee(selectedCoords.x, selectedCoords.y);
            } else {
                message.textContent = "Sélectionne une case dans la fresque.";
            }
        }
    }

    rebuildPalette();
    updateTransform();
    drawBoard();

    // le navigateur reçoit seulement les cases modifiées, les cases blanches restant implicites.
    async function chargerFresque() {
        try {
            const reponse = await fetch("/api/murals/main/pixels", { credentials: "same-origin" });
            const resultat = await reponse.json();

            if (!reponse.ok) {
                throw new Error(resultat.message || "La fresque n'a pas pu être chargée.");
            }
            if (resultat.mural.width !== boardWidth || resultat.mural.height !== boardHeight) {
                throw new Error("Les dimensions de la fresque ne correspondent pas à cette page.");
            }

            for (let y = 0; y < boardHeight; y++) {
                grid[y].fill("#ffffff");
                cellMeta[y].fill(null);
            }

            resultat.pixels.forEach((pixel) => {
                if (pixel.x >= 0 && pixel.x < boardWidth && pixel.y >= 0 && pixel.y < boardHeight) {
                    grid[pixel.y][pixel.x] = pixel.color;
                    cellMeta[pixel.y][pixel.x] = {
                        username: pixel.username || null,
                        strength: Math.max(1, Number(pixel.strength || 1))
                    };
                }
            });

            fresqueChargee = true;
            erreurChargementFresque = false;
            drawBoard();
            return true;
        } catch (erreur) {
            erreurChargementFresque = true;
            console.error("Chargement de la fresque impossible :", erreur.message);
            return false;
        } finally {
            mettreAJourEtatConnexion(Boolean(utilisateurConnecte));
        }
    }

    // le serveur diffuse les poses après leur enregistrement, sans recharger toute la grille.
    function appliquerPixelRecu(pixel) {
        if (!pixel || !Number.isInteger(pixel.x) || !Number.isInteger(pixel.y)) return;
        if (pixel.x < 0 || pixel.x >= boardWidth || pixel.y < 0 || pixel.y >= boardHeight) return;
        const couleurSimpleValide = typeof pixel.color === "string" && /^#[0-9a-f]{6}$/i.test(pixel.color);
        const couleurSpecialeValide = typeof pixel.color === "string"
            && /^special:(gold|silver|bronze|sunset|ocean|galaxy)$/.test(pixel.color);
        if (!couleurSimpleValide && !couleurSpecialeValide) return;

        grid[pixel.y][pixel.x] = pixel.color;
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
        drawBoard();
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
            synchronisationEnCours = true;
            pixelsRecusPendantSynchronisation = [];
            if (liveStatus) {
                liveStatus.textContent = "Synchronisation de la fresque…";
                liveStatus.classList.remove("is-connected", "is-error");
            }

            // l'abonnement démarre avant cette lecture, les poses reçues entre-temps sont mises en attente.
            socketFresque.timeout(5000).emit("mural:join", "main", async (erreur, resultat) => {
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

        socketFresque.on("disconnect", () => {
            synchronisationEnCours = true;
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
    canvas.addEventListener("click", (event) => {
        if (!utilisateurConnecte || !fresqueChargee || enregistrementEnCours || dragMoved || Date.now() < suppressClickUntil) return;

        const rect = canvas.getBoundingClientRect();
        const x = Math.floor(((event.clientX - rect.left) / rect.width) * boardWidth);
        const y = Math.floor(((event.clientY - rect.top) / rect.height) * boardHeight);

        if (x >= 0 && x < boardWidth && y >= 0 && y < boardHeight) {
            selectedCoords = { x, y };
            updateStockUI();
            message.textContent = decrireCaseSelectionnee(x, y);
            canvas.focus({ preventScroll: true });
            drawBoard();
        }
    });

    // la sélection reste dans les limites de la fresque lorsque le joueur utilise les flèches.
    canvas.addEventListener("keydown", (event) => {
        if (!utilisateurConnecte || !fresqueChargee || enregistrementEnCours) return;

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
            updateStockUI();
            message.textContent = decrireCaseSelectionnee(selectedCoords.x, selectedCoords.y);
            drawBoard();
            return;
        }

        if (event.key === "Enter") {
            event.preventDefault();
            if (selectedCoords) ouvrirConfirmationPose();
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
        selectedReinforce = 0;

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
            if (level === 0) btn.classList.add("is-selected");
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
        if (!utilisateurConnecte || !fresqueChargee || !selectedCoords || enregistrementEnCours || pixelStock <= 0 || !confirmationDialog) return;

        // le dialogue montre la case et sa couleur avant toute écriture dans la base.
        const couleurSpeciale = typeof SPECIAL_STYLES !== "undefined" ? SPECIAL_STYLES[selectedColor] : null;
        const meta = cellMeta[selectedCoords.y]?.[selectedCoords.x];
        const infoAuteur = meta?.username ? ` (occupée par ${meta.username})` : "";
        confirmationDescription.textContent = `Tu vas modifier la case (${selectedCoords.x}, ${selectedCoords.y})${infoAuteur} avec cette couleur :`;
        confirmationColorPreview.style.background = couleurSpeciale ? couleurSpeciale.css : selectedColor;
        confirmationColorLabel.textContent = couleurSpeciale ? couleurSpeciale.label : selectedColor.toUpperCase();
        renderReinforceChoices();
        confirmationDialog.showModal();
        confirmPlacementButton.focus();
    }

    const sonPosePixel = new Audio("public/assets/pixel-pop.wav");
    sonPosePixel.volume = 0.5; // Volume

    function jouerSonPosePixel() {
        // vérifie si l'utilisateur a désactivé les sons dans ses paramètres
        const savedPrefs = JSON.parse(localStorage.getItem("fd_preferences") || "{}");
        if (savedPrefs.sound === false) return;
        sonPosePixel.currentTime = 0; // Remet le son à 0 seconde
        sonPosePixel.play().catch(() => {}); // joue le fichier .wav (.catch évite une erreur console si le navigateur bloque l'audio)
    }   

    async function enregistrerPixel() {
        const coutTotal = calculerCoutTotal();
        if (!utilisateurConnecte || !fresqueChargee || !selectedCoords || enregistrementEnCours || pixelStock < coutTotal) return;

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
            const reponse = await fetch("/api/murals/main/pixels", {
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
                if (reponse.status === 401) {
                    utilisateurConnecte = null;
                    selectedCoords = null;
                }
                message.textContent = resultat.message || "Le pixel n'a pas pu être enregistré.";
                return;
            }

            grid[caseChoisie.y][caseChoisie.x] = resultat.pixel.color;
            cellMeta[caseChoisie.y][caseChoisie.x] = {
                username: resultat.pixel.username || utilisateurConnecte?.username || null,
                strength: Math.max(1, Number(resultat.pixel.strength || 1))
            };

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
            canvas.focus({ preventScroll: true });
        } catch (_erreur) {
            message.textContent = "Le pixel n'a pas pu être enregistré. Vérifie ta connexion et réessaie.";
        } finally {
            enregistrementEnCours = false;

            if (!utilisateurConnecte) {
                mettreAJourEtatConnexion(false);
            } else {
                palette.querySelectorAll(".color-choice").forEach((choice) => {
                    choice.disabled = !fresqueChargee;
                });
                updateStockUI();
            }
        }
    }

    placeButton.addEventListener("click", ouvrirConfirmationPose);
    confirmationDialog?.addEventListener("close", () => {
        if (utilisateurConnecte) canvas.focus({ preventScroll: true });
    });
    cancelPlacementButton?.addEventListener("click", () => confirmationDialog?.close("cancel"));
    confirmPlacementButton?.addEventListener("click", () => {
        confirmationDialog?.close("confirm");
        enregistrerPixel();
    });
}

// Aperçu de la fresque sur la page d'accueil
const homePreviewCanvas = document.querySelector("#home-mural-preview");
const homePreviewCtx = homePreviewCanvas?.getContext("2d");

if (homePreviewCanvas && homePreviewCtx) {
    // Fond blanc par défaut
    homePreviewCtx.fillStyle = "#ffffff";
    homePreviewCtx.fillRect(0, 0, 250, 120);

    // fonction pour dessiner un seul pixel
    function dessinerPixelApercu(x, y, colorValue) {
        if (x < 0 || x >= 250 || y < 0 || y >= 120) return;

        if (colorValue.startsWith("special:") && typeof SPECIAL_STYLES !== "undefined" && SPECIAL_STYLES[colorValue]) {
            const stops = SPECIAL_STYLES[colorValue].stops;
            homePreviewCtx.fillStyle = stops[Math.floor(stops.length / 2)] || "#f5d328";
        } else {
            homePreviewCtx.fillStyle = colorValue;
        }
        homePreviewCtx.fillRect(x, y, 1, 1);
    }

    // Chargement initial de la fresque depuis le serveur
    fetch("/api/murals/main/pixels", { credentials: "same-origin" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
            if (!data?.pixels) return;
            data.pixels.forEach((p) => dessinerPixelApercu(p.x, p.y, p.color));
        })
        .catch(() => {});

    // Mise à jour en temps réel via Socket.io dès qu'un joueur pose un pixel
    if (typeof window.io === "function") {
        const previewSocket = window.io({ path: "/api/socket.io/" });
        previewSocket.on("connect", () => {
            previewSocket.emit("mural:join", "main");
        });
        previewSocket.on("pixel:placed", (pixel) => {
            if (pixel) dessinerPixelApercu(pixel.x, pixel.y, pixel.color);
        });
    }
}