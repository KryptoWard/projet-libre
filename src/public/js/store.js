const storeSectionsEl = document.querySelector("#store-sections");
const storeBalanceEl = document.querySelector("#store-balance");
const storeRewardHintEl = document.querySelector("#store-reward-hint");
const storeMessageEl = document.querySelector("#store-message");
const storeTabButtons = Array.from(document.querySelectorAll(".store-tab"));

let storeUser = null;
let storeProgression = null;
let storeAuthState = "loading";
let storeLoadError = "";
let activeCategory = new URLSearchParams(location.search).get("category") === "rooms" ? "rooms" : "all";
let purchaseInFlight = false;
let roomCodePurchaseId;
let storeFeedbackTimer = null;
const isStoreTouchDevice = window.matchMedia?.("(hover: none)")?.matches ?? false;

function showStoreFeedback(text, isError = false) {
    if (!storeMessageEl) return;
    storeMessageEl.textContent = text;
    storeMessageEl.classList.toggle("form-message-error", isError);
    storeMessageEl.hidden = false;
    clearTimeout(storeFeedbackTimer);
    storeFeedbackTimer = setTimeout(() => {
        storeMessageEl.hidden = true;
    }, 6000);
}

function getThemeColorHex(item) {
    const isLight = document.documentElement.dataset.theme === "light";
    return isLight ? item.lightHex : item.darkHex;
}

function getUnavailablePurchaseLabel(price) {
    if (storeAuthState === "loading") return "Vérification de la connexion…";
    if (storeAuthState === "disconnected") return `Connexion requise (${price} pièces)`;
    if (storeAuthState !== "connected") return "Connexion indisponible";
    if (!storeProgression) return "Boutique indisponible";
    return "";
}

function renderStoreHeader() {
    if (!storeBalanceEl) return;

    if (storeAuthState === "loading") {
        storeBalanceEl.textContent = "Vérification de la connexion…";
        if (storeRewardHintEl) storeRewardHintEl.textContent = "Chargement de ta progression…";
        return;
    }

    if (storeAuthState === "unavailable") {
        storeBalanceEl.textContent = "Connexion indisponible";
        if (storeRewardHintEl) storeRewardHintEl.textContent = storeLoadError || "Réessaie dans un instant.";
        return;
    }

    if (storeAuthState === "disconnected") {
        storeBalanceEl.innerHTML = '<a href="connection.html" class="store-login-link">Connectez-vous pour voir vos pièces</a>';
        if (storeRewardHintEl) {
            storeRewardHintEl.textContent = "Gagne 100 pièces tous les 500 pixels posés sur la fresque.";
        }
        return;
    }

    if (!storeProgression) {
        storeBalanceEl.textContent = "Pièces indisponibles";
        if (storeRewardHintEl) storeRewardHintEl.textContent = storeLoadError || "Ta connexion est active, mais la progression ne peut pas être chargée.";
        return;
    }

    storeBalanceEl.textContent = "";
    const coinBadge = document.createElement("span");
    coinBadge.className = "coin-square";
    coinBadge.setAttribute("aria-hidden", "true");
    const strongCoins = document.createElement("strong");
    strongCoins.id = "store-coins";
    strongCoins.textContent = String(storeProgression.coins);
    storeBalanceEl.append("Pièces : ", strongCoins, " ", coinBadge);

    if (storeRewardHintEl) {
        storeRewardHintEl.textContent = `Progression récompense : ${storeProgression.rewardProgress} / ${storeProgression.rewardStep} pixels posés (+${storeProgression.rewardCoins} pièces au prochain palier).`;
    }
}

async function buyFromServer(payload) {
    if (purchaseInFlight || storeAuthState !== "connected" || !storeUser || !storeProgression) return;
    purchaseInFlight = true;
    renderAllSections();

    try {
        const response = await fetch("/api/progression/buy", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const result = await response.json().catch(() => null);

        if (!response.ok || !result) {
            showStoreFeedback(result?.message || "L'achat n'a pas pu être validé par le serveur.", true);
            return;
        }

        if (payload.type === "room_code") roomCodePurchaseId = undefined;
        storeProgression = result.progression;
        showStoreFeedback(result.message || "Achat validé.", false);
    } catch (_error) {
        showStoreFeedback("Le serveur ne répond pas. Réessaie dans un instant.", true);
    } finally {
        purchaseInFlight = false;
        renderStoreHeader();
        renderAllSections();
    }
}

async function equipFromStore(profileField, itemId, itemName) {
    if (purchaseInFlight || storeAuthState !== "connected" || !storeUser || !storeProgression) return;
    purchaseInFlight = true;
    renderAllSections();

    const profile = storeProgression.profile || {};
    const isEquipped = profile[profileField] === itemId;
    const nextValue = isEquipped ? "" : itemId;
    const payload = {
        tag: profile.customTag || profile.tag || "JOUE",
        grade: profile.grade || "member",
        emblemColor: profile.emblemColor || "",
        tagColor: profile.tagColor || "",
        nameColor: profile.nameColor || "",
        quote: profile.quote || "",
        sound: profile.sound || "",
        cursor: profile.cursor || "",
        [profileField]: nextValue,
    };

    try {
        const response = await fetch("/api/progression/profile", {
            method: "PUT",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const result = await response.json().catch(() => null);

        if (!response.ok || !result?.progression) {
            showStoreFeedback(result?.message || "Impossible d'équiper cet élément.", true);
            return;
        }

        storeProgression = result.progression;
        showStoreFeedback(nextValue ? `« ${itemName} » équipé !` : `« ${itemName} » retiré.`, false);
    } catch (_error) {
        showStoreFeedback("Le serveur ne répond pas. Réessaie dans un instant.", true);
    } finally {
        purchaseInFlight = false;
        renderStoreHeader();
        renderAllSections();
    }
}

function buildSoundsSection() {
    const section = document.createElement("section");
    section.className = "store-category-block";

    const heading = document.createElement("h2");
    heading.className = "store-category-title";
    heading.textContent = "Sons de pose de pixel";

    const sub = document.createElement("p");
    sub.className = "store-category-desc";
    sub.textContent = "Teste chaque bruitage avant de l'acheter, puis équipe-le ici ou dans ton inventaire.";

    const grid = document.createElement("div");
    grid.className = "store-grid";

    CLICK_SOUNDS.forEach((soundItem) => {
        const card = document.createElement("article");
        card.className = "page-content store-card";

        const top = document.createElement("div");
        const preview = document.createElement("div");
        preview.className = "cosmetic-preview-box";

        const testBtn = document.createElement("button");
        testBtn.type = "button";
        testBtn.className = "back-link";
        testBtn.textContent = "Écouter l'aperçu";
        testBtn.addEventListener("click", () => {
            const audio = new Audio(soundItem.file);
            audio.volume = 0.5;
            audio.play().catch(() => {});
        });
        preview.append(testBtn);

        const title = document.createElement("h3");
        title.textContent = soundItem.name;
        const desc = document.createElement("p");
        desc.className = "settings-desc";
        desc.textContent = soundItem.description;

        top.append(preview, title, desc);
        card.append(top, createBuyButton(soundItem, "sound"));
        grid.append(card);
    });

    section.append(heading, sub, grid);
    return section;
}

function createLevelPips(currentLevel, maxLevel) {
    const row = document.createElement("div");
    row.className = "upgrade-pips";
    row.setAttribute("aria-label", `Niveau ${currentLevel} sur ${maxLevel}`);
    for (let i = 1; i <= maxLevel; i++) {
        const pip = document.createElement("span");
        pip.className = "upgrade-pip";
        if (i <= currentLevel) pip.classList.add("is-filled");
        row.append(pip);
    }
    return row;
}

function buildUpgradeSection() {
    const section = document.createElement("section");
    section.className = "store-category-block";

    const heading = document.createElement("h2");
    heading.className = "store-category-title";
    heading.textContent = "Améliorations évolutives";

    const sub = document.createElement("p");
    sub.className = "store-category-desc";
    sub.textContent = "Chaque niveau améliore durablement ton compte et augmente le prix du palier suivant.";

    const grid = document.createElement("div");
    grid.className = "upgrade-grid";

    const regenLvl = storeProgression ? storeProgression.regenLevel : 0;
    const maxRegen = REGEN_LEVELS.length - 1;
    const currentRegenObj = REGEN_LEVELS[regenLvl] || REGEN_LEVELS[0];
    const nextRegenObj = REGEN_LEVELS[regenLvl + 1] || null;

    const regenCard = document.createElement("article");
    regenCard.className = "page-content store-card upgrade-card";

    const regenTop = document.createElement("div");
    regenTop.className = "upgrade-card-head";
    const regenTitle = document.createElement("h3");
    regenTitle.textContent = "Cadence de régénération";
    const regenBadge = document.createElement("span");
    regenBadge.className = "upgrade-lvl-badge";
    regenBadge.textContent = `Niv. ${regenLvl} / ${maxRegen}`;
    regenTop.append(regenTitle, regenBadge);

    const regenPips = createLevelPips(regenLvl, maxRegen);

    const regenCurrent = document.createElement("p");
    regenCurrent.className = "upgrade-current-stat";
    regenCurrent.textContent = `Actuel : ${currentRegenObj.pixelsPerMinute} pixels / min (1 pixel toutes les ${(currentRegenObj.intervalMs / 1000).toString().replace(".", ",")} s)`;

    const regenNext = document.createElement("p");
    regenNext.className = "settings-desc";
    regenNext.textContent = nextRegenObj
        ? `Prochain niveau : ${nextRegenObj.description}`
        : "Tu as atteint la cadence maximale disponible.";

    const regenBtn = document.createElement("button");
    regenBtn.type = "button";
    regenBtn.className = "auth-submit store-buy-btn";

    const regenUnavailable = getUnavailablePurchaseLabel(REGEN_LEVELS[1].price);
    if (regenUnavailable) {
        regenBtn.textContent = regenUnavailable;
        regenBtn.disabled = true;
    } else if (!nextRegenObj) {
        regenBtn.textContent = "Niveau maximum atteint";
        regenBtn.disabled = true;
    } else {
        regenBtn.textContent = `Passer Niv. ${nextRegenObj.level} (${nextRegenObj.price} pièces)`;
        regenBtn.disabled = purchaseInFlight;
        regenBtn.addEventListener("click", () => buyFromServer({ type: "upgrade_regen" }));
    }

    regenCard.append(regenTop, regenPips, regenCurrent, regenNext, regenBtn);

    const solidLvl = storeProgression ? storeProgression.solidifyLevel : 0;
    const maxSolid = SOLIDIFY_LEVELS.length - 1;
    const currentSolidObj = SOLIDIFY_LEVELS[solidLvl] || SOLIDIFY_LEVELS[0];
    const nextSolidObj = SOLIDIFY_LEVELS[solidLvl + 1] || null;

    const solidCard = document.createElement("article");
    solidCard.className = "page-content store-card upgrade-card";

    const solidTop = document.createElement("div");
    solidTop.className = "upgrade-card-head";
    const solidTitle = document.createElement("h3");
    solidTitle.textContent = "Option de solidification";
    const solidBadge = document.createElement("span");
    solidBadge.className = "upgrade-lvl-badge";
    solidBadge.textContent = solidLvl === 0 ? "Verrouillé" : `Niv. ${solidLvl} / ${maxSolid}`;
    solidTop.append(solidTitle, solidBadge);

    const solidPips = createLevelPips(solidLvl, maxSolid);

    const solidCurrent = document.createElement("p");
    solidCurrent.className = "upgrade-current-stat";
    solidCurrent.textContent = solidLvl === 0
        ? "Actuel : non débloqué (tes pixels ont une solidité de 1)"
        : `Actuel : renfort possible jusqu'à +${currentSolidObj.maxReinforce} (solidité max ${1 + currentSolidObj.maxReinforce})`;

    const solidNext = document.createElement("p");
    solidNext.className = "settings-desc";
    solidNext.textContent = nextSolidObj
        ? `Prochain niveau : ${nextSolidObj.description}`
        : "Tu as débloqué le niveau maximal de solidification.";

    const solidBtn = document.createElement("button");
    solidBtn.type = "button";
    solidBtn.className = "auth-submit store-buy-btn";

    const solidifyUnavailable = getUnavailablePurchaseLabel(SOLIDIFY_LEVELS[1].price);
    if (solidifyUnavailable) {
        solidBtn.textContent = solidifyUnavailable;
        solidBtn.disabled = true;
    } else if (!nextSolidObj) {
        solidBtn.textContent = "Niveau maximum atteint";
        solidBtn.disabled = true;
    } else {
        const actionLabel = solidLvl === 0 ? "Débloquer" : `Passer Niv. ${nextSolidObj.level}`;
        solidBtn.textContent = `${actionLabel} (${nextSolidObj.price} pièces)`;
        solidBtn.disabled = purchaseInFlight;
        solidBtn.addEventListener("click", () => buyFromServer({ type: "upgrade_solidify" }));
    }

    solidCard.append(solidTop, solidPips, solidCurrent, solidNext, solidBtn);

    const stockLvl = storeProgression ? Number(storeProgression.stockLevel || 0) : 0;
    const maxStockLvl = STOCK_LEVELS.length - 1;
    const currentStockObj = STOCK_LEVELS[stockLvl] || STOCK_LEVELS[0];
    const nextStockObj = STOCK_LEVELS[stockLvl + 1] || null;

    const stockCard = document.createElement("article");
    stockCard.className = "page-content store-card upgrade-card";

    const stockTop = document.createElement("div");
    stockTop.className = "upgrade-card-head";
    const stockTitle = document.createElement("h3");
    stockTitle.textContent = "Capacité de réserve";
    const stockBadge = document.createElement("span");
    stockBadge.className = "upgrade-lvl-badge";
    stockBadge.textContent = `Niv. ${stockLvl} / ${maxStockLvl}`;
    stockTop.append(stockTitle, stockBadge);

    const stockPips = createLevelPips(stockLvl, maxStockLvl);

    const stockCurrent = document.createElement("p");
    stockCurrent.className = "upgrade-current-stat";
    stockCurrent.textContent = `Actuel : jusqu'à ${currentStockObj.maxStock} pixels stockables`;

    const stockNext = document.createElement("p");
    stockNext.className = "settings-desc";
    stockNext.textContent = nextStockObj
        ? `Prochain niveau : ${nextStockObj.description}`
        : "Tu as atteint la capacité maximale de 300 pixels.";

    const stockBtn = document.createElement("button");
    stockBtn.type = "button";
    stockBtn.className = "auth-submit store-buy-btn";

    const stockUnavailable = getUnavailablePurchaseLabel(STOCK_LEVELS[1].price);
    if (stockUnavailable) {
        stockBtn.textContent = stockUnavailable;
        stockBtn.disabled = true;
    } else if (!nextStockObj) {
        stockBtn.textContent = "Niveau maximum atteint";
        stockBtn.disabled = true;
    } else {
        stockBtn.textContent = `Passer Niv. ${nextStockObj.level} : ${nextStockObj.maxStock} px (${nextStockObj.price} pièces)`;
        stockBtn.disabled = purchaseInFlight;
        stockBtn.addEventListener("click", () => buyFromServer({ type: "upgrade_stock" }));
    }

    stockCard.append(stockTop, stockPips, stockCurrent, stockNext, stockBtn);

    const areaPaintCard = document.createElement("article");
    areaPaintCard.className = "page-content store-card upgrade-card";
    const areaPaintTitle = document.createElement("h3");
    areaPaintTitle.textContent = AREA_PAINT_TOOL.name;
    const areaPaintDescription = document.createElement("p");
    areaPaintDescription.className = "settings-desc";
    areaPaintDescription.textContent = `${AREA_PAINT_TOOL.description} L'achat se fait une seule fois. Chaque case peinte utilise ta réserve habituelle.`;
    areaPaintCard.append(areaPaintTitle, areaPaintDescription, createBuyButton(AREA_PAINT_TOOL));

    grid.append(regenCard, stockCard, solidCard, areaPaintCard);
    section.append(heading, sub, grid);
    return section;
}

function createBuyButton(item, profileField = "") {
    const owned = Boolean(storeUser && storeProgression?.purchases?.includes(item.id));
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "auth-submit store-buy-btn";

    const unavailableLabel = getUnavailablePurchaseLabel(item.price);
    if (owned) {
        btn.textContent = "Débloqué";
        btn.disabled = true;
        if (profileField) {
            const isEquipped = storeProgression?.profile?.[profileField] === item.id;
            const actions = document.createElement("div");
            actions.className = "store-card-actions";

            const equipBtn = document.createElement("button");
            equipBtn.type = "button";
            equipBtn.className = isEquipped ? "store-equip-btn is-equipped" : "store-equip-btn";
            equipBtn.textContent = isEquipped ? "Équipé · Retirer" : "Équiper";
            equipBtn.setAttribute("aria-pressed", String(isEquipped));
            if (isEquipped) equipBtn.title = "Retirer cet élément";
            equipBtn.disabled = purchaseInFlight;
            equipBtn.addEventListener("click", () => equipFromStore(profileField, item.id, item.name));

            actions.append(btn, equipBtn);
            return actions;
        }
    } else if (!Number.isInteger(item.price) || item.price < 0) {
        btn.textContent = "Pas encore en vente";
        btn.disabled = true;
    } else if (unavailableLabel) {
        btn.textContent = unavailableLabel;
        btn.disabled = true;
    } else {
        btn.textContent = `Acheter (${item.price} pièces)`;
        btn.disabled = purchaseInFlight;
        btn.addEventListener("click", () => buyFromServer({ type: "item", itemId: item.id }));
    }
    return btn;
}

function buildPacksSection() {
    const section = document.createElement("section");
    section.className = "store-category-block";

    const heading = document.createElement("h2");
    heading.className = "store-category-title";
    heading.textContent = "Packs de couleurs pour la fresque";

    const sub = document.createElement("p");
    sub.className = "store-category-desc";
    sub.textContent = "Ajoute des nuances exclusives à ta palette de jeu sur les fresques.";

    const grid = document.createElement("div");
    grid.className = "store-grid";

    STORE_PACKS.forEach((pack) => {
        const card = document.createElement("article");
        card.className = "page-content store-card";

        const top = document.createElement("div");
        const swatches = document.createElement("div");
        swatches.className = "pack-swatches";
        pack.colors.forEach((c) => {
            const dot = document.createElement("span");
            dot.className = "swatch-dot";
            if (c.startsWith("special:") && SPECIAL_STYLES[c]) {
                dot.style.background = SPECIAL_STYLES[c].css;
            } else {
                dot.style.backgroundColor = c;
            }
            swatches.append(dot);
        });

        const title = document.createElement("h3");
        title.textContent = pack.name;

        const desc = document.createElement("p");
        desc.className = "settings-desc";
        desc.textContent = pack.description;

        top.append(swatches, title, desc);
        card.append(top, createBuyButton(pack));
        grid.append(card);
    });

    section.append(heading, sub, grid);
    return section;
}

function buildIdentityColorsSection() {
    const section = document.createElement("section");
    section.className = "store-category-block";

    const heading = document.createElement("h2");
    heading.className = "store-category-title";
    heading.textContent = "Couleurs d'emblème, de Tag et de Pseudo";

    const sub = document.createElement("p");
    sub.className = "store-category-desc";
    sub.textContent = "Personnalise ta carte joueur et ton affichage sur l'accueil. Une fois achetées, équipe-les directement ici ou dans ton inventaire.";

    const grid = document.createElement("div");
    grid.className = "store-grid";

    EMBLEM_COLORS.forEach((item) => {
        const card = document.createElement("article");
        card.className = "page-content store-card";

        const top = document.createElement("div");
        const preview = document.createElement("div");
        preview.className = "cosmetic-preview-box";
        const emblem = document.createElement("span");
        emblem.className = "store-emblem-sample";
        emblem.textContent = (storeUser?.username || "FD").slice(0, 2).toUpperCase();
        if (item.value.startsWith("special:") && SPECIAL_STYLES[item.value]) {
            emblem.style.background = SPECIAL_STYLES[item.value].css;
            emblem.style.color = "#151c24";
        } else {
            emblem.style.backgroundColor = item.value;
            emblem.style.color = "#fff3d6";
        }
        preview.append(emblem);

        const title = document.createElement("h3");
        title.textContent = item.name;
        const desc = document.createElement("p");
        desc.className = "settings-desc";
        desc.textContent = item.description;

        top.append(preview, title, desc);
        card.append(top, createBuyButton(item, "emblemColor"));
        grid.append(card);
    });

    TAG_COLORS.forEach((item) => {
        const card = document.createElement("article");
        card.className = "page-content store-card";

        const top = document.createElement("div");
        const preview = document.createElement("div");
        preview.className = "cosmetic-preview-box";
        const tagSample = document.createElement("span");
        tagSample.className = "store-tag-sample";
        tagSample.style.color = getThemeColorHex(item);
        const currentTag = storeProgression?.profile?.tag || "TAG";
        tagSample.textContent = `[${currentTag}]`;
        const namePart = document.createElement("span");
        namePart.className = "store-sample-muted";
        namePart.textContent = storeUser?.username || "Pseudo";
        preview.append(tagSample, namePart);

        const title = document.createElement("h3");
        title.textContent = item.name;
        const desc = document.createElement("p");
        desc.className = "settings-desc";
        desc.textContent = item.description;

        top.append(preview, title, desc);
        card.append(top, createBuyButton(item, "tagColor"));
        grid.append(card);
    });

    NAME_COLORS.forEach((item) => {
        const card = document.createElement("article");
        card.className = "page-content store-card";

        const top = document.createElement("div");
        const preview = document.createElement("div");
        preview.className = "cosmetic-preview-box";
        const tagPart = document.createElement("span");
        tagPart.className = "store-sample-muted";
        tagPart.textContent = `[${storeProgression?.profile?.tag || "JOUE"}]`;
        const nameSample = document.createElement("strong");
        nameSample.className = "store-name-sample";
        nameSample.style.color = getThemeColorHex(item);
        nameSample.textContent = storeUser?.username || "Pseudo";
        preview.append(tagPart, nameSample);

        const title = document.createElement("h3");
        title.textContent = item.name;
        const desc = document.createElement("p");
        desc.className = "settings-desc";
        desc.textContent = item.description;

        top.append(preview, title, desc);
        card.append(top, createBuyButton(item, "nameColor"));
        grid.append(card);
    });

    section.append(heading, sub, grid);
    return section;
}

function buildCursorsSection() {
    const section = document.createElement("section");
    section.className = "store-category-block";

    const heading = document.createElement("h2");
    heading.className = "store-category-title";
    heading.textContent = "Curseurs personnalisés";

    const sub = document.createElement("p");
    sub.className = "store-category-desc";
    sub.textContent = isStoreTouchDevice
        ? "Aperçu des curseurs personnalisés (visibles sur ordinateur avec souris)."
        : "Survole l'aperçu d'une carte pour essayer le curseur avant de l'acheter.";

    const grid = document.createElement("div");
    grid.className = "store-grid";

    CUSTOM_CURSORS.forEach((cursorItem) => {
        const card = document.createElement("article");
        card.className = "page-content store-card";

        const top = document.createElement("div");
        const preview = document.createElement("div");
        preview.className = "cosmetic-preview-box cursor-preview-zone";
        preview.style.cursor = getCursorCssValue(cursorItem.id);

        const iconWrap = document.createElement("span");
        iconWrap.className = "cursor-svg-display";
        if (cursorItem.asset) {
            const icon = document.createElement("img");
            icon.src = cursorItem.asset;
            icon.alt = "";
            icon.width = 24;
            icon.height = 24;
            iconWrap.append(icon);
        } else {
            iconWrap.innerHTML = cursorItem.svg;
        }

        const hint = document.createElement("span");
        hint.className = "cursor-hover-hint";
        hint.textContent = isStoreTouchDevice ? "Aperçu (souris sur PC)" : "Survole ici pour tester";
        preview.append(iconWrap, hint);

        const title = document.createElement("h3");
        title.textContent = cursorItem.name;
        const desc = document.createElement("p");
        desc.className = "settings-desc";
        desc.textContent = cursorItem.description;

        top.append(preview, title, desc);
        card.append(top, createBuyButton(cursorItem, "cursor"));
        grid.append(card);
    });

    section.append(heading, sub, grid);
    return section;
}

function buildQuotesSection() {
    const section = document.createElement("section");
    section.className = "store-category-block";

    const heading = document.createElement("h2");
    heading.className = "store-category-title";
    heading.textContent = "Citations de profil";

    const sub = document.createElement("p");
    sub.className = "store-category-desc";
    sub.textContent = "Débloque une citation officielle pour l'afficher au bas de ta carte joueur.";

    const grid = document.createElement("div");
    grid.className = "store-grid";

    PURCHASABLE_QUOTES.forEach((quoteItem) => {
        const card = document.createElement("article");
        card.className = "page-content store-card";

        const top = document.createElement("div");
        const title = document.createElement("h3");
        title.textContent = quoteItem.name;

        const quoteBox = document.createElement("blockquote");
        quoteBox.className = "store-quote-sample";
        const quoteText = document.createElement("p");
        quoteText.className = "store-quote-text";
        quoteText.textContent = `« ${quoteItem.text} »`;
        quoteBox.append(quoteText);
        if (quoteItem.author) {
            const quoteAuthor = document.createElement("cite");
            quoteAuthor.className = "store-quote-author";
            quoteAuthor.textContent = quoteItem.author;
            quoteBox.append(quoteAuthor);
        }

        top.append(title, quoteBox);
        card.append(top, createBuyButton(quoteItem, "quote"));
        grid.append(card);
    });

    section.append(heading, sub, grid);
    return section;
}

function buildPrivateRoomSection() {
    const section = document.createElement("section");
    section.className = "store-category-block";

    const heading = document.createElement("h2");
    heading.className = "store-category-title";
    heading.textContent = "Salons privés";

    const grid = document.createElement("div");
    grid.className = "store-grid";
    const card = document.createElement("article");
    card.className = "page-content store-card";

    const title = document.createElement("h3");
    title.textContent = "Code de création";
    const description = document.createElement("p");
    description.className = "settings-desc";
    description.textContent = "Crée une fresque privée pour tes invités. Chaque code permet de créer un salon.";

    const link = document.createElement("a");
    link.className = "auth-continue";
    link.href = "createroom.html";
    link.textContent = "Mes codes et salons";

    const price = storeProgression?.roomCodePrice;
    const button = document.createElement("button");
    button.className = "auth-submit";
    button.type = "button";
    button.disabled = purchaseInFlight || storeAuthState !== "connected" || !Number.isInteger(price);
    button.textContent = Number.isInteger(price) ? `Acheter · ${price} pièces` : "Achat après connexion";
    button.addEventListener("click", () => {
        roomCodePurchaseId ??= crypto.randomUUID();
        void buyFromServer({ type: "room_code", purchaseId: roomCodePurchaseId });
    });

    card.append(title, description, button, link);
    grid.append(card);
    section.append(heading, grid);
    return section;
}

function renderAllSections() {
    if (!storeSectionsEl) return;
    storeSectionsEl.innerHTML = "";

    if (activeCategory === "all" || activeCategory === "rooms") {
        storeSectionsEl.append(buildPrivateRoomSection());
    }
    if (activeCategory === "all" || activeCategory === "upgrades") {
        storeSectionsEl.append(buildUpgradeSection());
    }
    if (activeCategory === "all" || activeCategory === "packs") {
        storeSectionsEl.append(buildPacksSection());
    }
    if (activeCategory === "all" || activeCategory === "identity") {
        storeSectionsEl.append(buildIdentityColorsSection());
    }
    if (activeCategory === "all" || activeCategory === "cursors") {
        storeSectionsEl.append(buildCursorsSection());
    }
    if (activeCategory === "all" || activeCategory === "sounds") {
    storeSectionsEl.append(buildSoundsSection());
    }
    if (activeCategory === "all" || activeCategory === "quotes") {
        storeSectionsEl.append(buildQuotesSection());
    }
}

storeTabButtons.forEach((btn) => {
    const isCurrent = btn.dataset.category === activeCategory;
    btn.classList.toggle("is-active", isCurrent);
    btn.setAttribute("aria-pressed", String(isCurrent));
    btn.addEventListener("click", () => {
        activeCategory = btn.dataset.category || "all";
        storeTabButtons.forEach((b) => {
            const active = b === btn;
            b.classList.toggle("is-active", active);
            b.setAttribute("aria-pressed", String(active));
        });
        renderAllSections();
    });
});

renderStoreHeader();
renderAllSections();

async function chargerBoutique() {
    try {
        const reponseAuth = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
        const donneesAuth = await reponseAuth.json().catch(() => null);

        if (reponseAuth.status === 401) {
            storeAuthState = "disconnected";
            return;
        }
        if (!reponseAuth.ok || !donneesAuth?.user) {
            storeAuthState = "unavailable";
            storeLoadError = donneesAuth?.message || "La session ne peut pas être vérifiée.";
            return;
        }

        storeUser = donneesAuth.user;
        storeAuthState = "connected";
    } catch (_error) {
        storeAuthState = "unavailable";
        storeLoadError = "Le serveur ne répond pas. Réessaie dans un instant.";
        return;
    }

    try {
        const reponseProgression = await fetch("/api/progression/me", { credentials: "same-origin", cache: "no-store" });
        const donneesProgression = await reponseProgression.json().catch(() => null);
        if (!reponseProgression.ok || !donneesProgression?.progression) {
            storeLoadError = donneesProgression?.message || "Tes pièces et ta progression ne peuvent pas être chargées.";
            return;
        }
        storeProgression = donneesProgression.progression;
    } catch (_error) {
        storeLoadError = "Tes pièces et ta progression ne peuvent pas être chargées pour le moment.";
    }
}

chargerBoutique().finally(() => {
    renderStoreHeader();
    renderAllSections();
});
