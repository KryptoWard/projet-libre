try {
    const savedPrefs = JSON.parse(localStorage.getItem("fd_preferences") || "{}");
    if (savedPrefs && savedPrefs.theme === "light") {
        document.documentElement.dataset.theme = "light";
    }
} catch (_error) {}

const navToggle = document.querySelector(".nav-toggle");
const topbarMenus = document.querySelector("#topbar-menus");

if (navToggle && topbarMenus) {
    navToggle.addEventListener("click", () => {
        const isOpen = topbarMenus.classList.toggle("is-open");
        navToggle.setAttribute("aria-expanded", String(isOpen));
    });
}

const currentFile = window.location.pathname.split("/").pop() || "index.html";
document.querySelectorAll(".site-topbar nav a").forEach((link) => {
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

const lienCompte = document.querySelector(".user-nav .nav-cta");
if (lienCompte) {
    authReady.then((user) => {
        const pseudo = user?.username;
        if (!pseudo) return;

        lienCompte.textContent = pseudo;
        lienCompte.href = "parametres.html";
        lienCompte.setAttribute("aria-label", `Compte de ${pseudo}`);
    });
}

const homeCurrencyAmount = document.querySelector(".currency-box .amount");
const homePlayerStrip = document.querySelector(".player-strip");

authReady.then((user) => {
    const pseudo = user?.username;

    if (pseudo && lienCompte) {
        lienCompte.textContent = pseudo;
        lienCompte.href = "parametres.html";
        lienCompte.setAttribute("aria-label", `Compte de ${pseudo}`);
    }

    // Mise à jour des pièces et du pseudo sur accueil.html
    if (homeCurrencyAmount) {
        if (user) {
            const coins = Number(localStorage.getItem("fd_coins") ?? 1000);
            homeCurrencyAmount.textContent = coins;
        } else {
            homeCurrencyAmount.textContent = "?";
        }
    }

    if (homePlayerStrip && pseudo) {
        const pseudoSpan = homePlayerStrip.querySelector("span:first-child");
        if (pseudoSpan) {
            pseudoSpan.innerHTML = `<strong class="player-tag">[JOUEUR]</strong> ${pseudo}`;
        }
    }
});

const boardWidth = 250;
const boardHeight = 120;

const unlockedPacks = JSON.parse(localStorage.getItem("fd_unlocked_packs") || "[]");
const colors = typeof BASE_COLORS !== "undefined" ? [...BASE_COLORS] : ["#ffffff", "#222222"];

if (typeof STORE_PACKS !== "undefined") {
    STORE_PACKS.forEach((pack) => {
        if (unlockedPacks.includes(pack.id)) {
            colors.push(...pack.colors);
        }
    });
}

const canvas = document.querySelector("#pixel-board");
const ctx = canvas?.getContext("2d");
const viewport = document.querySelector(".canvas-viewport");
const palette = document.querySelector("#palette");
const placeButton = document.querySelector("#place-pixel");
const message = document.querySelector("#selection-message");
const controlsPanel = document.querySelector("#controls-panel");
const toggleControlsBtn = document.querySelector("#toggle-controls-btn");
const authLockNotice = document.querySelector("#auth-lock-notice");

const zoomInBtn = document.querySelector("#zoom-in");
const zoomOutBtn = document.querySelector("#zoom-out");
const zoomResetBtn = document.querySelector("#zoom-reset");
const zoomLevelLabel = document.querySelector("#zoom-level");

// bouton pour masquer / réafficher la palette
if (toggleControlsBtn && controlsPanel) {
    toggleControlsBtn.addEventListener("click", () => {
        const isHidden = controlsPanel.classList.toggle("is-hidden");
        toggleControlsBtn.textContent = isHidden ? "Afficher la palette" : "Masquer la palette";
        toggleControlsBtn.setAttribute("aria-expanded", String(!isHidden));
    });
}

if (canvas && ctx && viewport && palette && placeButton && message) {
    const cellSize = 12;
    canvas.width = boardWidth * cellSize;   // 1200 px
    canvas.height = boardHeight * cellSize; // 720 px

    const grid = Array.from({ length: boardHeight }, () => Array(boardWidth).fill("#ffffff"));
    let selectedCoords = null;
    let selectedColor = colors[0];
    let utilisateurConnecte = null;

    // Variables de Zoom & Déplacement
    let scale = 1;
    let panX = 0;
    let panY = 0;
    let isDragging = false;
    let dragMoved = false;
    let startX = 0;
    let startY = 0;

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
        isDragging = true;
        dragMoved = false;
        startX = event.clientX - panX;
        startY = event.clientY - panY;
    });

    window.addEventListener("pointermove", (event) => {
        if (!isDragging) return;
        const dx = event.clientX - startX;
        const dy = event.clientY - startY;
        if (Math.abs(dx - panX) > 4 || Math.abs(dy - panY) > 4) {
            dragMoved = true;
        }
        panX = dx;
        panY = dy;
        updateTransform();
    });

    window.addEventListener("pointerup", () => {
        isDragging = false;
    });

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

    function mettreAJourEtatConnexion(estConnecte) {
        if (controlsPanel) controlsPanel.classList.toggle("is-locked", !estConnecte);
        if (viewport) viewport.classList.toggle("is-locked", !estConnecte);
        if (authLockNotice) authLockNotice.hidden = estConnecte;

        palette.querySelectorAll(".color-choice").forEach((choice) => {
            choice.disabled = !estConnecte;
        });

        if (!estConnecte) {
            selectedCoords = null;
            placeButton.disabled = true;
            placeButton.textContent = "Connexion requise";
            message.textContent = "Connecte-toi pour sélectionner une case et poser un pixel.";
            drawBoard();
        } else {
            placeButton.textContent = "Poser le pixel";
            placeButton.disabled = !selectedCoords;
            message.textContent = "Sélectionne une case dans la fresque.";
        }
    }

    drawBoard();

    // Sélection d'un pixel (uniquement si l'utilisateur n'était pas en train de déplacer la toile)
    canvas.addEventListener("click", (event) => {
        if (!utilisateurConnecte || dragMoved) return;

        const rect = canvas.getBoundingClientRect();
        const x = Math.floor(((event.clientX - rect.left) / rect.width) * boardWidth);
        const y = Math.floor(((event.clientY - rect.top) / rect.height) * boardHeight);

        if (x >= 0 && x < boardWidth && y >= 0 && y < boardHeight) {
            selectedCoords = { x, y };
            placeButton.disabled = false;
            message.textContent = `Case (${x}, ${y}) sélectionnée. Choisis une couleur.`;
            drawBoard();
        }
    });

    // Génération de la palette
    colors.forEach((color, index) => {
        const choice = document.createElement("button");
        choice.className = "color-choice";
        choice.type = "button";

        if (color.startsWith("special:") && typeof SPECIAL_STYLES !== "undefined" && SPECIAL_STYLES[color]) {
            choice.style.background = SPECIAL_STYLES[color].css;
            choice.title = SPECIAL_STYLES[color].label;
            choice.setAttribute("aria-label", SPECIAL_STYLES[color].label);
        } else {
            choice.style.backgroundColor = color;
            choice.setAttribute("aria-label", "Couleur " + (index + 1));
        }

        if (index === 0) choice.classList.add("is-selected");

        choice.addEventListener("click", () => {
            if (!utilisateurConnecte) return;

            const previousChoice = document.querySelector(".color-choice.is-selected");
            if (previousChoice) previousChoice.classList.remove("is-selected");
            choice.classList.add("is-selected");
            selectedColor = color;
        });

        palette.append(choice);
    });

    mettreAJourEtatConnexion(false);

    authReady.then((user) => {
        utilisateurConnecte = user;
        mettreAJourEtatConnexion(Boolean(user));
    });

    placeButton.addEventListener("click", () => {
        if (!utilisateurConnecte || !selectedCoords) return;

        grid[selectedCoords.y][selectedCoords.x] = selectedColor;
        selectedCoords = null;
        placeButton.disabled = true;
        message.textContent = "Pixel posé (aperçu local).";
        drawBoard();
    });
}