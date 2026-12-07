const newsTabs = document.querySelector("#news-tabs");
const newsList = document.querySelector("#news-list");

const NEWS_CATEGORY_LABELS = {
    event: "Évènements",
    update: "Mises à jour",
    community: "Communauté"
};

let activeNewsFilter = "all";

function appliquerFiltreNews(filter) {
    activeNewsFilter = filter || "all";
    document.querySelectorAll("#news-list [data-news-category]").forEach((card) => {
        const match = activeNewsFilter === "all" || card.dataset.newsCategory === activeNewsFilter;
        card.hidden = !match;
    });
}

if (newsTabs) {
    newsTabs.addEventListener("click", (event) => {
        const btn = event.target.closest(".store-tab[data-news-filter]");
        if (!btn) return;
        const filter = btn.dataset.newsFilter || "all";

        newsTabs.querySelectorAll(".store-tab").forEach((tab) => {
            const active = tab === btn;
            tab.classList.toggle("is-active", active);
            tab.setAttribute("aria-pressed", String(active));
        });

        appliquerFiltreNews(filter);
    });
}

function formaterDateAnnonce(dateStr) {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(date);
}

function creerCarteAnnonce(annonce) {
    const card = document.createElement("article");
    card.className = `page-content editorial-card${annonce.isFeatured ? " is-featured" : ""}`;
    card.dataset.newsCategory = annonce.category || "update";
    card.dataset.dynamicAnnouncement = "true";

    const meta = document.createElement("div");
    meta.className = "editorial-card-meta";

    const badge = document.createElement("span");
    badge.className = "tag-badge";
    badge.textContent = NEWS_CATEGORY_LABELS[annonce.category] || "Annonce";

    const time = document.createElement("time");
    if (annonce.createdAt) {
        time.dateTime = annonce.createdAt.slice(0, 10);
    }
    const dateTexte = formaterDateAnnonce(annonce.createdAt);
    time.textContent = annonce.authorUsername
        ? `${dateTexte} · par ${annonce.authorUsername}`
        : dateTexte;

    meta.append(badge, time);

    const title = document.createElement("h2");
    title.textContent = annonce.title;

    const body = document.createElement("p");
    body.textContent = annonce.body;

    card.append(meta, title, body);

    if (annonce.linkUrl) {
        const actions = document.createElement("div");
        actions.className = "editorial-card-actions";
        const link = document.createElement("a");
        link.href = annonce.linkUrl;
        link.className = "auth-continue";
        link.textContent = annonce.linkLabel || "Voir la page";
        actions.append(link);
        card.append(actions);
    }

    return card;
}

async function chargerAnnoncesDynamiques() {
    if (!newsList) return;
    try {
        const response = await fetch("/api/announcements?limit=50", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        const annonces = Array.isArray(data?.announcements) ? data.announcements : [];
        if (!annonces.length) return;

        newsList.querySelectorAll('[data-dynamic-announcement="true"]').forEach((node) => node.remove());
        const fragment = document.createDocumentFragment();
        annonces.forEach((annonce) => {
            fragment.append(creerCarteAnnonce(annonce));
        });
        newsList.prepend(fragment);
        appliquerFiltreNews(activeNewsFilter);
    } catch (_error) {}
}

void chargerAnnoncesDynamiques();
