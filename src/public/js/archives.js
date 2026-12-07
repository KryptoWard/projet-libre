const ARCHIVE_MURALS = [
    {
        slug: "main",
        title: "Fresque principale",
        subtitle: "Toile communautaire permanente de la Saison 1.",
        href: "index.html",
        fallbackWidth: 500,
        fallbackHeight: 240
    },
    {
        slug: "forest",
        title: "La Clairière des lucioles",
        subtitle: "Fresque évènementielle thématique forestière avec guide optionnel.",
        href: "event.html",
        fallbackWidth: 100,
        fallbackHeight: 100
    },
    {
        slug: "traversee-aventureuse",
        title: "Traversée aventureuse",
        subtitle: "Fresque évènementielle maritime avec largages de bombes +5 pixels.",
        href: "event2.html",
        fallbackWidth: 400,
        fallbackHeight: 300
    }
];

const archivesTabs = document.querySelector("#archives-tabs");
const archivesStatus = document.querySelector("#archives-status");
const archivesGrid = document.querySelector("#archives-grid");

let activeArchiveFilter = "all";
const loadedArchives = [];
let demandeSalonsArchives = 0;
let echeanceSalonsArchives;

function resolveArchiveState(mural) {
    if (!mural) return { key: "unavailable", label: "Indisponible", badgeClass: "is-muted" };
    if (mural.isEnded) return { key: "ended", label: "Archivée", badgeClass: "is-archived" };
    if (mural.isScheduled) return { key: "scheduled", label: "Programmée", badgeClass: "is-scheduled" };
    if (mural.isOpen) return { key: "open", label: "Ouverte", badgeClass: "is-open" };
    return { key: "ended", label: "Lecture seule", badgeClass: "is-archived" };
}

function drawArchivePreview(canvasEl, width, height, pixels) {
    canvasEl.width = width;
    canvasEl.height = height;
    const ctx = canvasEl.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    pixels.forEach((pixel) => {
        if (pixel.x < 0 || pixel.x >= width || pixel.y < 0 || pixel.y >= height) return;
        const color = String(pixel.color || "");
        if (color.startsWith("special:") && typeof SPECIAL_STYLES !== "undefined" && SPECIAL_STYLES[color]) {
            const stops = SPECIAL_STYLES[color].stops;
            ctx.fillStyle = stops[0] || "#f5d328";
        } else {
            ctx.fillStyle = color;
        }
        ctx.fillRect(pixel.x, pixel.y, 1, 1);
    });
}

function exportArchivePng(entry) {
    const scale = entry.width >= 400 ? 2 : 4;
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = entry.width * scale;
    exportCanvas.height = entry.height * scale;
    const ctx = exportCanvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    entry.pixels.forEach((pixel) => {
        if (pixel.x < 0 || pixel.x >= entry.width || pixel.y < 0 || pixel.y >= entry.height) return;
        const px = pixel.x * scale;
        const py = pixel.y * scale;
        const color = String(pixel.color || "");
        if (color.startsWith("special:") && typeof SPECIAL_STYLES !== "undefined" && SPECIAL_STYLES[color]) {
            const stops = SPECIAL_STYLES[color].stops;
            const gradient = ctx.createLinearGradient(px, py, px + scale, py + scale);
            stops.forEach((stopColor, idx) => {
                gradient.addColorStop(idx / Math.max(1, stops.length - 1), stopColor);
            });
            ctx.fillStyle = gradient;
        } else {
            ctx.fillStyle = color;
        }
        ctx.fillRect(px, py, scale, scale);
    });

    const link = document.createElement("a");
    link.download = `fight-and-draw-${entry.slug}.png`;
    link.href = exportCanvas.toDataURL("image/png");
    link.click();
}

function renderArchives() {
    if (!archivesGrid) return;
    archivesGrid.innerHTML = "";

    const filtered = loadedArchives.filter((entry) => (
        activeArchiveFilter === "all" || entry.state.key === activeArchiveFilter
    ));

    if (filtered.length === 0) {
        const empty = document.createElement("article");
        empty.className = "page-content archive-empty";
        const p = document.createElement("p");
        p.className = "settings-desc";
        p.textContent = "Aucune fresque dans cette catégorie pour le moment.";
        empty.append(p);
        archivesGrid.append(empty);
        return;
    }

    filtered.forEach((entry) => {
        const card = document.createElement("article");
        card.className = "page-content archive-card";

        const head = document.createElement("div");
        head.className = "editorial-card-meta";
        const statusBadge = document.createElement("span");
        statusBadge.className = `archive-status-badge ${entry.state.badgeClass}`;
        statusBadge.textContent = entry.state.label;
        const dims = document.createElement("span");
        dims.className = "archive-dims";
        dims.textContent = `${entry.width} × ${entry.height}`;
        head.append(statusBadge, dims);

        const previewWrap = document.createElement("div");
        previewWrap.className = "archive-canvas-frame";
        const previewCanvas = document.createElement("canvas");
        previewCanvas.className = "archive-canvas";
        previewCanvas.setAttribute("aria-label", `Aperçu de ${entry.title}`);
        drawArchivePreview(previewCanvas, entry.width, entry.height, entry.pixels);
        previewWrap.append(previewCanvas);

        const title = document.createElement("h2");
        title.textContent = entry.title;

        const desc = document.createElement("p");
        desc.className = "settings-desc";
        desc.textContent = entry.subtitle;

        const totalCells = entry.width * entry.height;
        const coloredCount = entry.pixels.filter((p) => String(p.color || "").toLowerCase() !== "#ffffff").length;
        const fillPercent = totalCells > 0 ? ((coloredCount / totalCells) * 100).toFixed(1).replace(".", ",") : "0,0";

        const statsRow = document.createElement("div");
        statsRow.className = "archive-stats-row";
        const s1 = document.createElement("span");
        s1.textContent = `${coloredCount} cases colorées`;
        const s2 = document.createElement("span");
        s2.textContent = `${fillPercent} % rempli`;
        statsRow.append(s1, s2);

        const actions = document.createElement("div");
        actions.className = "editorial-card-actions";

        const openLink = document.createElement("a");
        openLink.href = entry.href;
        openLink.className = "auth-continue";
        openLink.textContent = entry.state.key === "ended" ? "Consulter la toile" : entry.private ? "Ouvrir le salon" : "Ouvrir la fresque";

        const downloadBtn = document.createElement("button");
        downloadBtn.type = "button";
        downloadBtn.className = "back-link clan-switch-btn";
        downloadBtn.textContent = "Télécharger PNG";
        downloadBtn.disabled = !entry.loaded;
        downloadBtn.addEventListener("click", () => exportArchivePng(entry));

        actions.append(openLink, downloadBtn);
        card.append(head, previewWrap, title, desc, statsRow, actions);
        archivesGrid.append(card);
    });
}

archivesTabs?.addEventListener("click", (event) => {
    const btn = event.target.closest(".store-tab[data-archive-filter]");
    if (!btn) return;
    activeArchiveFilter = btn.dataset.archiveFilter || "all";
    archivesTabs.querySelectorAll(".store-tab").forEach((tab) => {
        tab.classList.toggle("is-active", tab === btn);
    });
    renderArchives();
});

async function chargerArchive(meta) {
    try {
        const response = await fetch(`/api/murals/${encodeURIComponent(meta.slug)}/pixels`, {
            credentials: "same-origin",
            cache: "no-store"
        });
        const data = response.ok ? await response.json() : null;
        if (data?.mural) {
            return {
                ...meta,
                loaded: true,
                width: Number(data.mural.width || meta.fallbackWidth),
                height: Number(data.mural.height || meta.fallbackHeight),
                pixels: Array.isArray(data.pixels) ? data.pixels : [],
                state: resolveArchiveState(data.mural),
                delaiFermeture: Date.parse(data.mural.closesAt) - data.mural.serverNow
            };
        }
    } catch (_error) {}
    return {
        ...meta,
        loaded: false,
        width: meta.fallbackWidth,
        height: meta.fallbackHeight,
        pixels: [],
        state: resolveArchiveState(null)
    };
}

function actualiserAffichageArchives() {
    if (archivesStatus) {
        const availableCount = loadedArchives.filter((e) => e.loaded).length;
        archivesStatus.textContent = availableCount > 0
            ? `${availableCount} fresque${availableCount > 1 ? "s" : ""} synchronisée${availableCount > 1 ? "s" : ""} avec le serveur.`
            : "Aperçus indisponibles pour le moment.";
    }

    renderArchives();
}

function remplacerArchivesPrivees(archives) {
    const dejaAffichees = loadedArchives.length > 0;
    const publiques = loadedArchives.filter((entry) => !entry.private);
    loadedArchives.splice(0, loadedArchives.length, ...publiques, ...archives);
    if (dejaAffichees || loadedArchives.length) actualiserAffichageArchives();
}

async function chargerArchivesPrivees() {
    const revision = ++demandeSalonsArchives;
    clearTimeout(echeanceSalonsArchives);
    const rooms = await chargerFresquesPrivees();
    if (revision !== demandeSalonsArchives) return;
    const resultats = await Promise.all((rooms || []).map((room) => chargerArchive({
        slug: room.slug,
        title: room.name,
        subtitle: "Fresque privée",
        href: lienFresquePrivee(room.slug),
        private: true
    })));
    if (revision !== demandeSalonsArchives) return;

    const ouvertes = resultats.filter((entry) => entry.loaded && entry.state.key === "open");
    remplacerArchivesPrivees(ouvertes);
    const echeance = Math.min(...ouvertes.map((entry) => entry.delaiFermeture).filter(Number.isFinite));
    if (Number.isFinite(echeance)) {
        echeanceSalonsArchives = setTimeout(chargerArchivesPrivees, Math.min(Math.max(1000, echeance), 86400000));
    }
}

window.addEventListener("pagehide", () => {
    demandeSalonsArchives++;
    clearTimeout(echeanceSalonsArchives);
    remplacerArchivesPrivees([]);
});
window.addEventListener("pageshow", (event) => {
    if (event.persisted) void chargerArchivesPrivees();
});
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void chargerArchivesPrivees();
});

void chargerArchivesPrivees();
Promise.all(ARCHIVE_MURALS.map(chargerArchive)).then((archives) => {
    loadedArchives.unshift(...archives);
    actualiserAffichageArchives();
});
