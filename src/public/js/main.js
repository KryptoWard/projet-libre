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

const lienCompte = document.querySelector(".user-nav .nav-cta");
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
const selectionMessageEl = document.querySelector("#selection-message");
const controlsPanel = document.querySelector("#controls-panel");
const toggleControlsBtn = document.querySelector("#toggle-controls-btn");
const authLockNotice = document.querySelector("#auth-lock-notice");

const zoomInBtn = document.querySelector("#zoom-in");
const zoomOutBtn = document.querySelector("#zoom-out");
const zoomResetBtn = document.querySelector("#zoom-reset");
const zoomLevelLabel = document.querySelector("#zoom-level");
const confirmationDialog = document.querySelector("#pixel-confirmation");
const confirmationDescription = document.querySelector("#pixel-confirmation-description");
const confirmationColorPreview = document.querySelector("#confirmation-color-preview");
const confirmationColorLabel = document.querySelector("#confirmation-color-label");
const cancelPlacementButton = document.querySelector("#cancel-pixel-placement");
const confirmPlacementButton = document.querySelector("#confirm-pixel-placement");
const liveStatus = document.querySelector("#live-status");

// bouton pour masquer / réafficher la palette
if (toggleControlsBtn && controlsPanel) {
    toggleControlsBtn.addEventListener("click", () => {
        const isHidden = controlsPanel.classList.toggle("is-hidden");
        toggleControlsBtn.textContent = isHidden ? "Afficher la palette" : "Masquer la palette";
        toggleControlsBtn.setAttribute("aria-expanded", String(!isHidden));
    });
}

if (canvas && ctx && viewport && palette && placeButton && selectionMessageEl) {
    const message = selectionMessageEl;
    const cellSize = 12;
    canvas.width = boardWidth * cellSize;   // 1200 px
    canvas.height = boardHeight * cellSize; // 720 px

    const stockBox = document.querySelector("#pixel-stock-box");
    const stockCountEl = document.querySelector("#pixel-stock");
    const stockTimerEl = document.querySelector("#stock-timer");

    const MAX_PIXELS = 10;          // capacité max de la réserve
    const RECHARGE_SECONDS = 10;    // 1 pixel gagné toutes les 10 secondes

    // charge la réserve sauvegardée (5 pixels au départ)
    let pixelStock = Number(localStorage.getItem("fd_pixel_stock") ?? 5);
    let secondsLeft = RECHARGE_SECONDS;
    let rechargeInterval = null;

    function updateStockUI() {
        if (!stockBox || !stockCountEl || !stockTimerEl) return;

        stockCountEl.textContent = pixelStock;

        if (pixelStock >= MAX_PIXELS) {
        stockTimerEl.textContent = "Réserve pleine !";
        } else {
            stockTimerEl.textContent = `Prochain pixel dans ${secondsLeft}s`;
        }

        // Met à jour l'état du bouton Poser le pixel
        if (utilisateurConnecte) {
            if (pixelStock <= 0) {
                placeButton.disabled = true;
                placeButton.textContent = "Aucun pixel en réserve";
            } else {
                placeButton.textContent = "Poser le pixel";
                placeButton.disabled = !selectedCoords;
            }
        }
    }

    function startPixelRecharge() {
        if (rechargeInterval) return; // évite de lancer deux timers en même temps

        rechargeInterval = setInterval(() => {
            // Sécurité : ne recharge que si connecté et onglet actif
            if (!utilisateurConnecte || document.hidden) return;

            if (pixelStock < MAX_PIXELS) {
                secondsLeft--;

                if (secondsLeft <= 0) {
                    pixelStock++;
                    localStorage.setItem("fd_pixel_stock", String(pixelStock));
                    secondsLeft = RECHARGE_SECONDS;
                }
            } else {
                secondsLeft = RECHARGE_SECONDS;
            }

            updateStockUI();
        }, 1000);
    }

    const grid = Array.from({ length: boardHeight }, () => Array(boardWidth).fill("#ffffff"));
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
            placeButton.textContent = "Poser le pixel";
            placeButton.disabled = !selectedCoords || !fresqueChargee || enregistrementEnCours;

            if (erreurChargementFresque) {
                message.textContent = "La fresque n'a pas pu être chargée. Recharge la page pour réessayer.";
            } else if (!fresqueChargee) {
                message.textContent = "Chargement de la fresque…";
            } else {
                message.textContent = "Sélectionne une case dans la fresque.";
            }
        }
    }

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
            }

            resultat.pixels.forEach((pixel) => {
                if (pixel.x >= 0 && pixel.x < boardWidth && pixel.y >= 0 && pixel.y < boardHeight) {
                    grid[pixel.y][pixel.x] = pixel.color;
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
        if (!utilisateurConnecte || !fresqueChargee || enregistrementEnCours || dragMoved) return;

        const rect = canvas.getBoundingClientRect();
        const x = Math.floor(((event.clientX - rect.left) / rect.width) * boardWidth);
        const y = Math.floor(((event.clientY - rect.top) / rect.height) * boardHeight);

        if (x >= 0 && x < boardWidth && y >= 0 && y < boardHeight) {
            selectedCoords = { x, y };
            placeButton.disabled = false;
            message.textContent = `Case (${x}, ${y}) sélectionnée. Déplace-la avec les flèches ou appuie sur Entrée pour demander la pose.`;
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
            placeButton.disabled = false;
            message.textContent = `Case (${selectedCoords.x}, ${selectedCoords.y}) sélectionnée. Appuie sur Entrée pour demander la pose.`;
            drawBoard();
            return;
        }

        if (event.key === "Enter") {
            event.preventDefault();
            if (selectedCoords) ouvrirConfirmationPose();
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
            if (!utilisateurConnecte || !fresqueChargee || enregistrementEnCours) return;

            const previousChoice = document.querySelector(".color-choice.is-selected");
            if (previousChoice) previousChoice.classList.remove("is-selected");
            choice.classList.add("is-selected");
            selectedColor = color;
            message.textContent = selectedCoords
                ? `Case (${selectedCoords.x}, ${selectedCoords.y}) sélectionnée. Appuie sur Entrée pour demander la pose.`
                : "Couleur choisie. Clique une case ou utilise une flèche pour placer le curseur.";
            canvas.focus({ preventScroll: true });
        });

        palette.append(choice);
    });

    mettreAJourEtatConnexion(false);

    authReady.then((user) => {
        utilisateurConnecte = user;
        mettreAJourEtatConnexion(Boolean(user));
    });

    function ouvrirConfirmationPose() {
        if (!utilisateurConnecte || !selectedCoords || pixelStock <= 0) return;
        if (!utilisateurConnecte || !fresqueChargee || !selectedCoords || enregistrementEnCours) return;

        // le dialogue montre la case et sa couleur avant toute écriture dans la base.
        const couleurSpeciale = typeof SPECIAL_STYLES !== "undefined" ? SPECIAL_STYLES[selectedColor] : null;
        confirmationDescription.textContent = `Tu vas modifier la case (${selectedCoords.x}, ${selectedCoords.y}) avec cette couleur :`;
        confirmationColorPreview.style.background = couleurSpeciale ? couleurSpeciale.css : selectedColor;
        confirmationColorLabel.textContent = couleurSpeciale ? couleurSpeciale.label : selectedColor.toUpperCase();
        confirmationDialog.showModal();
        confirmPlacementButton.focus();
    }

    async function enregistrerPixel() {
        if (!utilisateurConnecte || !selectedCoords || pixelStock <= 0) return;
        if (!utilisateurConnecte || !fresqueChargee || !selectedCoords || enregistrementEnCours) return;

        // le pixel ne change dans la grille qu'après la confirmation du serveur.
        const caseChoisie = { ...selectedCoords };
        const couleurChoisie = selectedColor;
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
                body: JSON.stringify({ x: caseChoisie.x, y: caseChoisie.y, color: couleurChoisie }),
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
            message.textContent = `Pixel enregistré en (${caseChoisie.x}, ${caseChoisie.y}). Déplace la case pour continuer.`;
            drawBoard();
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
                placeButton.disabled = !selectedCoords || !fresqueChargee;
            }
        }
        pixelStock--;
        localStorage.setItem("fd_pixel_stock", String(pixelStock));
        updateStockUI();
    }

    placeButton.addEventListener("click", ouvrirConfirmationPose);
    confirmationDialog.addEventListener("close", () => {
        if (utilisateurConnecte) canvas.focus({ preventScroll: true });
    });
    cancelPlacementButton.addEventListener("click", () => confirmationDialog.close("cancel"));
    confirmPlacementButton.addEventListener("click", () => {
        confirmationDialog.close("confirm");
        enregistrerPixel();
    });
}
