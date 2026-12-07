const isInventoryTouchDevice = window.matchMedia?.("(hover: none)")?.matches ?? false;
const soundSelect = document.querySelector("#profile-sound-select");
const testSoundBtn = document.querySelector("#inventory-test-sound");

const GRADES_CATALOG = [
    {
        id: "staff",
        label: "Staff",
        className: "grade-staff",
        description: "Membre de l'équipe d'administration et de modération Fight & Draw.",
        checkUnlocked: ({ isStaff }) => isStaff,
        lockedReason: "Réservé à l'équipe du site"
    },
    {
        id: "clan_leader",
        label: "Chef de clan",
        className: "grade-leader",
        description: "Fondateur ou dirigeant d'un clan engagé sur les fresques.",
        checkUnlocked: ({ user, progression }) => Boolean(user && progression?.profile?.clan && progression?.profile?.grade === "clan_leader"),
        lockedReason: "Crée un clan sur la page Clans"
    },
    {
        id: "clan_member",
        label: "Membre de clan",
        className: "grade-clan",
        description: "Joueur rattaché à un clan pour coordonner les constructions.",
        checkUnlocked: ({ user, progression }) => Boolean(user && progression?.profile?.clan),
        lockedReason: "Rejoins un clan sur la page Clans"
    },
    {
        id: "builder",
        label: "Bâtisseur",
        className: "grade-builder",
        description: "Occuper au moins 5 cases simultanément sur la fresque principale.",
        checkUnlocked: ({ user, progression }) => Boolean(user && (progression?.muralStats?.ownedPixels || 0) >= 5),
        lockedReason: "Occupe 5 cases sur la fresque"
    },
    {
        id: "collector",
        label: "Collectionneur",
        className: "grade-collector",
        description: "Débloquer au moins 1 pack de couleurs dans la boutique.",
        checkUnlocked: ({ user, ownedPacksCount }) => Boolean(user && ownedPacksCount >= 1),
        lockedReason: "Achète 1 pack en boutique"
    },
    {
        id: "member",
        label: "Membre",
        className: "grade-member",
        description: "Joueur inscrit avec une adresse confirmée sur Fight & Draw.",
        checkUnlocked: ({ user }) => Boolean(user),
        lockedReason: "Connexion requise"
    }
];

if (typeof ACHIEVEMENT_TITLES !== "undefined") {
    ACHIEVEMENT_TITLES.forEach((title) => {
        GRADES_CATALOG.push({
            id: title.id,
            label: title.label,
            className: title.className || "grade-trophy",
            description: title.description,
            checkUnlocked: ({ user, progression }) => Boolean(
                user && Array.isArray(progression?.unlockedTitles) && progression.unlockedTitles.includes(title.id)
            ),
            lockedReason: "Déblocable dans Trophées"
        });
    });
}

const lockNotice = document.querySelector("#profile-lock-notice");
const customPanel = document.querySelector("#profile-custom-panel");
const profileForm = document.querySelector("#profile-form");
const tagInput = document.querySelector("#profile-tag-input");
const tagModeHintEl = document.querySelector("#profile-tag-mode-hint");
const clanDisplayEl = document.querySelector("#profile-clan-display");
const emblemSelect = document.querySelector("#profile-emblem-select");
const tagColorSelect = document.querySelector("#profile-tag-color-select");
const nameColorSelect = document.querySelector("#profile-name-color-select");
const cursorSelect = document.querySelector("#profile-cursor-select");
const quoteSelect = document.querySelector("#profile-quote-select");
const saveBtn = document.querySelector("#profile-save-btn");
const saveMessage = document.querySelector("#profile-save-message");

const previewEmblem = document.querySelector("#preview-emblem");
const previewTag = document.querySelector("#preview-tag");
const previewUsername = document.querySelector("#preview-username");
const previewGradeBadge = document.querySelector("#preview-grade-badge");
const previewClan = document.querySelector("#preview-clan");
const previewCursor = document.querySelector("#preview-cursor");
const previewMotto = document.querySelector("#preview-motto");
const inventoryCursorPreview = document.querySelector("#inventory-cursor-preview");
const inventoryCursorIcon = document.querySelector("#inventory-cursor-icon");
const inventoryCursorName = document.querySelector("#inventory-cursor-name");
const inventoryCursorHint = document.querySelector("#inventory-cursor-hint");

const DEFAULT_CROSSHAIR_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="currentColor" d="M11 3h2v7h-2zM11 14h2v7h-2zM3 11h7v2H3zM14 11h7v2h-7z"/><rect x="11" y="11" width="2" height="2" fill="#ff6b4a"/></svg>';

function buildCursorGraphic(cursorObj, size = 24) {
    if (cursorObj?.asset) {
        const icon = document.createElement("img");
        icon.src = cursorObj.asset;
        icon.alt = "";
        icon.width = size;
        icon.height = size;
        return icon;
    }
    const wrapper = document.createElement("span");
    wrapper.className = "cursor-inline-svg";
    wrapper.innerHTML = cursorObj?.svg || DEFAULT_CROSSHAIR_SVG;
    const svgEl = wrapper.querySelector("svg");
    if (svgEl) {
        svgEl.setAttribute("width", String(size));
        svgEl.setAttribute("height", String(size));
    }
    return wrapper;
}

const statRegenLvl = document.querySelector("#stat-regen-lvl");
const statRegenSub = document.querySelector("#stat-regen-sub");
const statSolidifyLvl = document.querySelector("#stat-solidify-lvl");
const statSolidifySub = document.querySelector("#stat-solidify-sub");
const statPixelStock = document.querySelector("#stat-pixel-stock");
const statStockSub = document.querySelector("#stat-stock-sub");
const statCoins = document.querySelector("#stat-coins");
const statRewardSub = document.querySelector("#stat-reward-sub");
const statTotalPlaced = document.querySelector("#stat-total-placed");
const statOwnedSub = document.querySelector("#stat-owned-sub");
const statColors = document.querySelector("#stat-colors");
const statPacksSub = document.querySelector("#stat-packs-sub");

const gradesGrid = document.querySelector("#grades-grid");
const gradesFilterButton = document.querySelector("#grades-filter-unlocked");
const inventoryPacksGrid = document.querySelector("#inventory-packs-grid");

let currentUser = null;
let currentProgression = null;
let selectedGradeId = "member";
let savingInFlight = false;
let showOnlyUnlockedGrades = false;

function sanitizeTag(rawValue) {
    return String(rawValue || "")
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, "")
        .slice(0, 4);
}

function getThemeColor(item) {
    if (!item) return "";
    return document.documentElement.dataset.theme === "light" ? item.lightHex : item.darkHex;
}

function getPurchasesSet() {
    return new Set(currentProgression?.purchases || []);
}

function getOwnedPacks() {
    const purchases = getPurchasesSet();
    return STORE_PACKS.filter((p) => purchases.has(p.id));
}

function populateCosmeticSelect(selectEl, defaultLabel, catalogItems, selectedId) {
    if (!selectEl) return;
    selectEl.innerHTML = "";
    const purchases = getPurchasesSet();

    const defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = defaultLabel;
    selectEl.append(defaultOpt);

    catalogItems.forEach((item) => {
        const isOwned = purchases.has(item.id);
        const opt = document.createElement("option");
        opt.value = item.id;
        if (isOwned) {
            opt.textContent = item.name;
        } else {
            opt.textContent = `[Boutique] ${item.name} (${item.price} p.)`;
            opt.disabled = true;
        }
        selectEl.append(opt);
    });

    selectEl.value = purchases.has(selectedId) ? selectedId : "";
    selectEl.disabled = !currentUser || savingInFlight;
}

function getGradeContext() {
    return {
        user: currentUser,
        progression: currentProgression,
        ownedPacksCount: getOwnedPacks().length,
        isStaff: Boolean(currentUser?.isStaff)
    };
}

function getEffectiveGrade() {
    const context = getGradeContext();
    const chosen = GRADES_CATALOG.find((g) => g.id === selectedGradeId);
    if (chosen && chosen.checkUnlocked(context)) return chosen;
    return GRADES_CATALOG.find((g) => g.id === "member") || GRADES_CATALOG[GRADES_CATALOG.length - 1];
}

function renderProfilePreview() {
    const pseudo = currentUser?.username || "Invité";
    const initials = currentUser ? pseudo.slice(0, 2).toUpperCase() : "FD";
    const rawTag = currentUser ? (sanitizeTag(tagInput?.value) || "JOUE") : "INVITÉ";
    const clanText = currentUser ? (currentProgression?.profile?.clan || "Aucun clan") : "Aucun clan";
    const displayedTag = currentUser && currentProgression?.profile?.useClanTag && currentProgression.profile.clanTag
        ? currentProgression.profile.clanTag
        : rawTag;

    const chosenEmblemId = emblemSelect?.value || "";
    const emblemObj = EMBLEM_COLORS.find((e) => e.id === chosenEmblemId);
    if (previewEmblem) {
        previewEmblem.textContent = initials;
        if (emblemObj) {
            if (emblemObj.value.startsWith("special:") && SPECIAL_STYLES[emblemObj.value]) {
                previewEmblem.style.background = SPECIAL_STYLES[emblemObj.value].css;
                previewEmblem.style.color = "#151c24";
            } else {
                previewEmblem.style.background = "";
                previewEmblem.style.backgroundColor = emblemObj.value;
                previewEmblem.style.color = "#fff3d6";
            }
        } else {
            previewEmblem.style.background = "";
            previewEmblem.style.backgroundColor = "var(--bg-surface-hover)";
            previewEmblem.style.color = "var(--text-main)";
        }
    }

    const chosenTagColorObj = TAG_COLORS.find((t) => t.id === (tagColorSelect?.value || ""));
    if (previewTag) {
        previewTag.textContent = `[${displayedTag}]`;
        previewTag.style.color = chosenTagColorObj ? getThemeColor(chosenTagColorObj) : "";
    }

    const chosenNameColorObj = NAME_COLORS.find((n) => n.id === (nameColorSelect?.value || ""));
    if (previewUsername) {
        previewUsername.textContent = pseudo;
        previewUsername.style.color = chosenNameColorObj ? getThemeColor(chosenNameColorObj) : "";
    }

    const gradeObj = getEffectiveGrade();
    if (previewGradeBadge) {
        previewGradeBadge.className = `grade-badge ${gradeObj.className}`;
        previewGradeBadge.textContent = currentUser ? gradeObj.label : "Visiteur";
    }

    if (previewClan) previewClan.textContent = clanText;

    const chosenCursorObj = CUSTOM_CURSORS.find((c) => c.id === (cursorSelect?.value || ""));
    const cursorLabel = chosenCursorObj ? chosenCursorObj.name.replace("Curseur ", "") : "Croix par défaut";
    if (previewCursor) {
        previewCursor.replaceChildren();
        const miniIcon = document.createElement("span");
        miniIcon.className = "preview-cursor-mini";
        miniIcon.setAttribute("aria-hidden", "true");
        miniIcon.append(buildCursorGraphic(chosenCursorObj, 18));
        const labelSpan = document.createElement("span");
        labelSpan.textContent = cursorLabel;
        previewCursor.append(miniIcon, labelSpan);
    }

    if (inventoryCursorPreview) {
        const cssCursor = chosenCursorObj && typeof getCursorCssValue === "function"
            ? getCursorCssValue(chosenCursorObj.id)
            : "crosshair";
        inventoryCursorPreview.style.cursor = cssCursor || "crosshair";
        if (inventoryCursorIcon) {
            inventoryCursorIcon.replaceChildren(buildCursorGraphic(chosenCursorObj, 24));
        }
        if (inventoryCursorName) {
            inventoryCursorName.textContent = chosenCursorObj ? chosenCursorObj.name : "Croix par défaut";
        }
        if (inventoryCursorHint) {
            inventoryCursorHint.textContent = chosenCursorObj
                ? (isInventoryTouchDevice ? "Aperçu (curseur visible sur PC)" : "Survole cette zone pour tester le curseur")
                : "Curseur standard sur la fresque";
        }
    }

    const chosenQuoteObj = PURCHASABLE_QUOTES.find((q) => q.id === (quoteSelect?.value || ""));
    if (previewMotto) {
        previewMotto.replaceChildren();
        if (chosenQuoteObj) {
            const textSpan = document.createElement("span");
            textSpan.className = "profile-motto-text";
            textSpan.textContent = `« ${chosenQuoteObj.text} »`;
            previewMotto.append(textSpan);
            if (chosenQuoteObj.author) {
                const authorCite = document.createElement("cite");
                authorCite.className = "profile-motto-author";
                authorCite.textContent = chosenQuoteObj.author;
                previewMotto.append(authorCite);
            }
        } else {
            previewMotto.textContent = "Aucune citation équipée (déblocable dans la boutique).";
        }
    }
}

function renderStats() {
    if (!currentUser || !currentProgression) {
        if (statRegenLvl) statRegenLvl.textContent = `Niv. 0 / ${REGEN_LEVELS.length - 1}`;
        if (statRegenSub) statRegenSub.textContent = "6 pixels / min (10 s)";
        if (statSolidifyLvl) statSolidifyLvl.textContent = "Verrouillé";
        if (statSolidifySub) statSolidifySub.textContent = "Déblocable en boutique";
        if (statPixelStock) statPixelStock.textContent = `0 / ${MAX_PIXEL_STOCK}`;
        if (statStockSub) statStockSub.textContent = `Niv. 0 / ${STOCK_LEVELS.length - 1} (jusqu'à ${STOCK_LEVELS[STOCK_LEVELS.length - 1].maxStock} px en boutique)`;
        if (statCoins) statCoins.textContent = "0";
        if (statRewardSub) statRewardSub.textContent = `0 / ${REWARD_PIXELS_STEP} px vers +${REWARD_COINS_AMOUNT} pièces`;
        if (statTotalPlaced) statTotalPlaced.textContent = "0";
        if (statOwnedSub) statOwnedSub.textContent = "0 case active sur la fresque";
        if (statColors) statColors.textContent = String(BASE_COLORS.length);
        if (statPacksSub) statPacksSub.textContent = `0 / ${STORE_PACKS.length} packs débloqués`;
        return;
    }

    const regenSec = (currentProgression.regenIntervalMs / 1000).toString().replace(".", ",");
    if (statRegenLvl) statRegenLvl.textContent = `Niv. ${currentProgression.regenLevel} / ${currentProgression.regenMaxLevel}`;
    if (statRegenSub) statRegenSub.textContent = `${currentProgression.pixelsPerMinute} pixels / min (1 px / ${regenSec} s)`;

    if (currentProgression.solidifyLevel === 0) {
        if (statSolidifyLvl) statSolidifyLvl.textContent = "Verrouillé";
        if (statSolidifySub) statSolidifySub.textContent = "Débloque Niv. 1 en boutique";
    } else {
        if (statSolidifyLvl) statSolidifyLvl.textContent = `Niv. ${currentProgression.solidifyLevel} / ${currentProgression.solidifyMaxLevel}`;
        if (statSolidifySub) statSolidifySub.textContent = `Renfort max +${currentProgression.maxReinforce} (+${currentProgression.maxReinforce} px)`;
    }

    const maxStock = currentProgression.maxPixelStock || MAX_PIXEL_STOCK;
    const stockLvl = Number(currentProgression.stockLevel || 0);
    const stockMaxLvl = Number(currentProgression.stockMaxLevel || (STOCK_LEVELS.length - 1));
    if (statPixelStock) statPixelStock.textContent = `${currentProgression.pixelStock} / ${maxStock}`;
    if (statStockSub) {
        statStockSub.textContent = stockLvl >= stockMaxLvl
            ? `Niv. ${stockLvl} / ${stockMaxLvl} (capacité maximale)`
            : `Niv. ${stockLvl} / ${stockMaxLvl} (extensible en boutique)`;
    }
    if (statCoins) statCoins.textContent = String(currentProgression.coins);
    if (statRewardSub) {
        statRewardSub.textContent = `${currentProgression.rewardProgress} / ${currentProgression.rewardStep} px vers +${currentProgression.rewardCoins} pièces`;
    }

    const ownedOnMural = currentProgression.muralStats?.ownedPixels || 0;
    if (statTotalPlaced) statTotalPlaced.textContent = String(currentProgression.pixelsPlacedTotal);
    if (statOwnedSub) {
        statOwnedSub.textContent = `${ownedOnMural} case${ownedOnMural > 1 ? "s" : ""} active${ownedOnMural > 1 ? "s" : ""} sur la fresque`;
    }

    const ownedPacks = getOwnedPacks();
    const bonusColors = ownedPacks.reduce((acc, p) => acc + p.colors.length, 0);
    if (statColors) statColors.textContent = String(BASE_COLORS.length + bonusColors);
    if (statPacksSub) statPacksSub.textContent = `${ownedPacks.length} / ${STORE_PACKS.length} packs débloqués`;
}

async function saveProfileToServer(customGradeOverride = null) {
    if (!currentUser || savingInFlight) return;
    savingInFlight = true;
    if (saveBtn) saveBtn.disabled = true;

    const targetGrade = customGradeOverride || getEffectiveGrade().id;

    try {
        const response = await fetch("/api/progression/profile", {
            method: "PUT",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                tag: sanitizeTag(tagInput?.value) || "JOUE",
                grade: targetGrade,
                emblemColor: emblemSelect?.value || "",
                tagColor: tagColorSelect?.value || "",
                nameColor: nameColorSelect?.value || "",
                cursor: cursorSelect?.value || "",
                sound: soundSelect?.value || "",
                quote: quoteSelect?.value || ""
            })
        });

        const result = await response.json().catch(() => null);
        if (!response.ok || !result) {
            if (saveMessage) {
                saveMessage.textContent = result?.message || "Impossible d'enregistrer ton profil.";
                saveMessage.classList.add("form-message-error");
                saveMessage.hidden = false;
            }
            return;
        }

        currentProgression = result.progression;
        selectedGradeId = currentProgression.profile.grade;
        if (tagInput) tagInput.value = currentProgression.profile.customTag || currentProgression.profile.tag || "JOUE";
        if (tagModeHintEl) {
            tagModeHintEl.textContent = currentProgression.profile.useClanTag && currentProgression.profile.clanTag
                ? `Ton profil affiche le tag du clan [${currentProgression.profile.clanTag}]. Ton tag personnel reste conserv\u00e9 ici.`
                : "Ton tag personnel est affich\u00e9 sur ton profil.";
        }
        renderProfilePreview();
        if (saveMessage) {
            saveMessage.textContent = result.message || "Profil enregistré.";
            saveMessage.classList.remove("form-message-error");
            saveMessage.hidden = false;
        }
    } catch (_error) {
        if (saveMessage) {
            saveMessage.textContent = "Le serveur ne répond pas. Réessaie dans un instant.";
            saveMessage.classList.add("form-message-error");
            saveMessage.hidden = false;
        }
    } finally {
        savingInFlight = false;
        if (saveBtn) saveBtn.disabled = !currentUser;
        renderProfilePreview();
        renderGrades();
    }
}

function renderGrades() {
    if (!gradesGrid) return;
    gradesGrid.innerHTML = "";

    const context = getGradeContext();
    const activeGrade = getEffectiveGrade();

    GRADES_CATALOG.forEach((grade) => {
        const unlocked = grade.checkUnlocked(context);
        if (showOnlyUnlockedGrades && !unlocked) return;
        const isEquipped = Boolean(currentUser) && activeGrade.id === grade.id;

        const card = document.createElement("article");
        card.className = "grade-card";
        if (isEquipped) card.classList.add("is-equipped");
        if (!unlocked) card.classList.add("is-locked-grade");

        const topRow = document.createElement("div");
        topRow.className = "grade-card-top";

        const badge = document.createElement("span");
        badge.className = `grade-badge ${grade.className}`;
        badge.textContent = grade.label;

        const stateLabel = document.createElement("span");
        stateLabel.className = "grade-state-label";
        stateLabel.textContent = isEquipped ? "Actif" : (unlocked ? "Débloqué" : "Verrouillé");

        topRow.append(badge, stateLabel);

        const desc = document.createElement("p");
        desc.className = "grade-desc";
        desc.textContent = grade.description;

        const actionBtn = document.createElement("button");
        actionBtn.type = "button";
        actionBtn.className = "grade-select-btn";

        if (isEquipped) {
            actionBtn.textContent = "Affiché sur le profil";
            actionBtn.disabled = true;
            actionBtn.classList.add("is-active");
        } else if (unlocked) {
            actionBtn.textContent = "Choisir ce grade";
            actionBtn.disabled = savingInFlight;
            actionBtn.addEventListener("click", () => {
                selectedGradeId = grade.id;
                saveProfileToServer(grade.id);
            });
        } else {
            actionBtn.textContent = grade.lockedReason;
            actionBtn.disabled = true;
        }

        card.append(topRow, desc, actionBtn);
        gradesGrid.append(card);
    });

    if (gradesFilterButton) {
        gradesFilterButton.setAttribute("aria-pressed", String(showOnlyUnlockedGrades));
        gradesFilterButton.textContent = showOnlyUnlockedGrades
            ? "Afficher tous les grades"
            : "Afficher les grades débloqués";
    }

    if (gradesGrid.childElementCount === 0) {
        const emptyState = document.createElement("p");
        emptyState.className = "section-sub";
        emptyState.textContent = currentUser
            ? "Aucun grade débloqué pour le moment."
            : "Connecte-toi pour voir tes grades débloqués.";
        gradesGrid.append(emptyState);
    }
}

function renderUnlockedItemsGrid() {
    if (!inventoryPacksGrid) return;
    inventoryPacksGrid.innerHTML = "";

    const baseCard = document.createElement("article");
    baseCard.className = "page-content store-card inventory-pack-card";
    const baseSwatches = document.createElement("div");
    baseSwatches.className = "pack-swatches";
    BASE_COLORS.slice(0, 6).forEach((hex) => {
        const dot = document.createElement("span");
        dot.className = "swatch-dot";
        dot.style.backgroundColor = hex;
        baseSwatches.append(dot);
    });
    const baseTitle = document.createElement("h3");
    baseTitle.textContent = "Palette de base";
    const baseDesc = document.createElement("p");
    baseDesc.className = "settings-desc";
    baseDesc.textContent = "28 couleurs gratuites utilisables sur toutes les fresques.";
    const baseTag = document.createElement("span");
    baseTag.className = "inventory-owned-tag";
    baseTag.textContent = "Inclus d'office";
    baseCard.append(baseSwatches, baseTitle, baseDesc, baseTag);
    inventoryPacksGrid.append(baseCard);

    const purchases = getPurchasesSet();
    const ownedPacks = getOwnedPacks();
    const ownedCosmetics = [
        ...EMBLEM_COLORS,
        ...TAG_COLORS,
        ...NAME_COLORS,
        ...CUSTOM_CURSORS,
        ...CLICK_SOUNDS,
        ...PURCHASABLE_QUOTES
    ].filter((item) => purchases.has(item.id));

    if (ownedPacks.length === 0 && ownedCosmetics.length === 0) {
        const emptyCard = document.createElement("article");
        emptyCard.className = "page-content store-card inventory-pack-card inventory-empty-card";
        const emptyTitle = document.createElement("h3");
        emptyTitle.textContent = currentUser ? "Aucun achat débloqué" : "Inventaire verrouillé";
        const emptyDesc = document.createElement("p");
        emptyDesc.className = "settings-desc";
        emptyDesc.textContent = currentUser
            ? "Tes packs de couleurs, couleurs d'emblème, tags, pseudos, curseurs et citations achetés apparaîtront ici."
            : "Connecte-toi pour retrouver tous les objets achetés sur ton compte.";
        const shopLink = document.createElement("a");
        shopLink.href = currentUser ? "store.html" : "connection.html";
        shopLink.className = "auth-continue";
        shopLink.textContent = currentUser ? "Découvrir la boutique" : "Se connecter";
        emptyCard.append(emptyTitle, emptyDesc, shopLink);
        inventoryPacksGrid.append(emptyCard);
        return;
    }

    ownedPacks.forEach((pack) => {
        const card = document.createElement("article");
        card.className = "page-content store-card inventory-pack-card";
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
        const tag = document.createElement("span");
        tag.className = "inventory-owned-tag";
        tag.textContent = "Pack fresque débloqué";
        card.append(swatches, title, desc, tag);
        inventoryPacksGrid.append(card);
    });

    ownedCosmetics.forEach((item) => {
        const card = document.createElement("article");
        card.className = "page-content store-card inventory-pack-card";
        if (item.asset || item.svg) {
            const preview = document.createElement("div");
            preview.className = "cosmetic-preview-box cursor-preview-zone";
            if (typeof getCursorCssValue === "function") {
                preview.style.cursor = getCursorCssValue(item.id);
            }
            const iconWrap = document.createElement("span");
            iconWrap.className = "cursor-svg-display";
            iconWrap.append(buildCursorGraphic(item, 24));
            const hint = document.createElement("span");
            hint.className = "cursor-hover-hint";
            hint.textContent = isInventoryTouchDevice ? "Aperçu (souris sur PC)" : "Survole pour tester";
            preview.append(iconWrap, hint);
            card.append(preview);
        }
        const title = document.createElement("h3");
        title.textContent = item.name;
        const desc = document.createElement("p");
        desc.className = "settings-desc";
        desc.textContent = item.text
            ? (item.author ? `« ${item.text} » (${item.author})` : `« ${item.text} »`)
            : item.description;
        const tag = document.createElement("span");
        tag.className = "inventory-owned-tag";
        tag.textContent = "Cosmétique débloqué";
        card.append(title, desc, tag);
        inventoryPacksGrid.append(card);
    });
}

testSoundBtn?.addEventListener("click", () => {
    const selectedId = soundSelect?.value || "";
    const found = typeof CLICK_SOUNDS !== "undefined" ? CLICK_SOUNDS.find((s) => s.id === selectedId) : null;
    const audio = new Audio(found ? found.file : "public/assets/pixel-pop.wav");
    audio.volume = 0.5;
    audio.play().catch(() => {});
});

function hydrateAll(user, progression) {
    currentUser = user;
    currentProgression = progression;
    const isConnected = Boolean(user && progression);

    if (lockNotice) lockNotice.hidden = isConnected;
    if (customPanel) customPanel.classList.toggle("is-locked", !isConnected);

    const prof = progression?.profile || {};
    selectedGradeId = prof.grade || "member";

    if (tagInput) {
        tagInput.disabled = !isConnected;
        tagInput.value = isConnected ? (prof.customTag || prof.tag || "JOUE") : "";
    }
    if (tagModeHintEl) {
        tagModeHintEl.textContent = prof.useClanTag && prof.clanTag
            ? `Ton profil affiche le tag du clan [${prof.clanTag}]. Ton tag personnel reste conserv\u00e9 ici.`
            : "Ton tag personnel est affich\u00e9 sur ton profil.";
    }
    if (clanDisplayEl) {
        clanDisplayEl.textContent = isConnected ? (prof.clan || "Aucun clan") : "Aucun clan";
    }
    if (saveBtn) {
        saveBtn.disabled = !isConnected;
        saveBtn.textContent = isConnected ? "Enregistrer le profil" : "Connexion requise";
    }

    populateCosmeticSelect(emblemSelect, "Ardoise par défaut", EMBLEM_COLORS, prof.emblemColor || "");
    populateCosmeticSelect(tagColorSelect, "Tag par défaut", TAG_COLORS, prof.tagColor || "");
    populateCosmeticSelect(nameColorSelect, "Pseudo par défaut", NAME_COLORS, prof.nameColor || "");
    populateCosmeticSelect(cursorSelect, "Croix par défaut", CUSTOM_CURSORS, prof.cursor || "");
    populateCosmeticSelect(soundSelect, "Pop par défaut", CLICK_SOUNDS, prof.sound || "");
    populateCosmeticSelect(quoteSelect, "Aucune citation", PURCHASABLE_QUOTES, prof.quote || "");

    renderProfilePreview();
    renderStats();
    renderGrades();
    renderUnlockedItemsGrid();
}

[tagInput, emblemSelect, tagColorSelect, nameColorSelect, cursorSelect, quoteSelect].forEach((el) => {
    el?.addEventListener("input", () => {
        if (el === tagInput) {
            const clean = sanitizeTag(tagInput.value);
            if (tagInput.value !== clean) tagInput.value = clean;
        }
        renderProfilePreview();
    });
    el?.addEventListener("change", renderProfilePreview);
});

profileForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    saveProfileToServer();
});

gradesFilterButton?.addEventListener("click", () => {
    showOnlyUnlockedGrades = !showOnlyUnlockedGrades;
    renderGrades();
});

hydrateAll(null, null);

async function chargerInventaire() {
    const syncLabel = document.querySelector("#stats-sync-label");
    let user = null;

    try {
        const resAuth = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
        const dataAuth = await resAuth.json().catch(() => null);
        if (resAuth.status === 401) {
            if (syncLabel) syncLabel.textContent = "Connecte-toi pour voir ta progression";
            return;
        }
        if (!resAuth.ok || !dataAuth?.user) {
            if (syncLabel) syncLabel.textContent = dataAuth?.message || "Session indisponible";
            return;
        }
        user = dataAuth.user;
    } catch (_error) {
        if (syncLabel) syncLabel.textContent = "Serveur indisponible";
        return;
    }

    try {
        const resProg = await fetch("/api/progression/me", { credentials: "same-origin", cache: "no-store" });
        const dataProg = await resProg.json().catch(() => null);
        if (!resProg.ok || !dataProg?.progression) {
            if (syncLabel) syncLabel.textContent = dataProg?.message || "Progression momentanément indisponible";
            if (lockNotice) {
                lockNotice.hidden = false;
                const p = lockNotice.querySelector("p");
                if (p) p.textContent = "Ta session est active, mais le serveur de progression n'est pas encore à jour.";
            }
            return;
        }
        // cette route confirme le statut du compte sans se fier au clan ou au grade affiché.
        try {
            const resStaff = await fetch("/api/moderation/me", { credentials: "same-origin", cache: "no-store" });
            const dataStaff = await resStaff.json().catch(() => null);
            user.isStaff = Boolean(resStaff.ok && dataStaff?.isStaff);
        } catch (_error) {
            user.isStaff = false;
        }
        hydrateAll(user, dataProg.progression);
        if (syncLabel) syncLabel.textContent = "Synchronisé avec le serveur";
    } catch (_error) {
        if (syncLabel) syncLabel.textContent = "Progression momentanément indisponible";
    }
}

chargerInventaire();
