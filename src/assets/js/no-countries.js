var noCountries = noCountries || {};
var listOfArtistsWithNoCountry = [];

(function () {
    const storageKey = "worldartists.local-country-tags.v1";
    noCountries.localTagsKey = storageKey;
    let initialized = false;
    let dialog, unmappedList, savedList, status, hideChecked;
    let editor = null;
    let mappedSearch, mappedResults;
    let bulkMode = false;
    const bulkSelected = new Set();
    let bulkToolbar, bulkControls, bulkToggle, bulkCountry, bulkSave, bulkClear, bulkCount, bulkSelectAll;
    const artistKey = name => name.toLowerCase();

    function readTags() {
        try {
            const data = JSON.parse(localStorage.getItem(storageKey) || "{}");
            return data && typeof data === "object" && !Array.isArray(data) ? data : {};
        } catch (e) { return {}; }
    }
    function countryById(id) {
        return (api.countryData || []).find(c => c.id && String(c.id) === String(id));
    }
    noCountries.getLocalCountry = function (artist) {
        const tags = readTags();
        const key = artistKey(artist);
        if (!Object.prototype.hasOwnProperty.call(tags, key)) return null;
        const country = countryById(tags[key].id);
        if (!country) return null;
        return { artist, id: country.id, country: country.mainName, tag: country.mainName.toLowerCase(), localCountry: true };
    };
    function writeTag(artist, country) {
        const tags = Object.assign(Object.create(null), readTags());
        if (country) tags[artistKey(artist)] = { artist, id: country.id };
        else delete tags[artistKey(artist)];
        localStorage.setItem(storageKey, JSON.stringify(tags));
    }
    function updateBulkControls() {
        const ready = script.canEditLocalCountries();
        bulkToggle.disabled = !ready;
        bulkToggle.textContent = bulkMode ? "Exit bulk assignment" : "Bulk assign countries";
        bulkToggle.setAttribute("aria-pressed", String(bulkMode));
        bulkControls.hidden = !bulkMode;
        bulkControls.style.display = bulkMode ? "flex" : "none";
        bulkCount.textContent = bulkSelected.size + " selected";
        bulkCountry.disabled = !ready;
        bulkClear.disabled = !bulkSelected.size;
        bulkSelectAll.disabled = !ready || !unmappedList.querySelector("li:not([hidden]) input[type=checkbox]:not(:checked)");
        const target = countryById(bulkCountry.value);
        bulkSave.disabled = !ready || !bulkSelected.size || !target;
        bulkSave.textContent = "Assign " + bulkSelected.size + (target ? " to " + target.mainName : "");
    }
    function saveBulk() {
        if (!bulkMode || !script.canEditLocalCountries()) return;
        const country = countryById(bulkCountry.value);
        const artists = listOfArtistsWithNoCountry.filter(a => bulkSelected.has(a.artist));
        if (!country || !artists.length) return;
        if (!window.confirm("Assign " + artists.length + " selected artist" + (artists.length === 1 ? "" : "s") + " to " + country.mainName + "?")) return;
        try {
            const tags = Object.assign(Object.create(null), readTags());
            artists.forEach(a => { tags[artistKey(a.artist)] = { artist: a.artist, id: country.id }; });
            localStorage.setItem(storageKey, JSON.stringify(tags));
        } catch (e) { status.textContent = "Could not save local tags. No assignments were applied."; return; }
        bulkSelected.clear();
        script.localCountriesChanged();
        status.textContent = artists.length + " artists assigned to " + country.mainName + ".";
        bulkToggle.focus({preventScroll: true});
    }
    function checkedState() {
        try { return JSON.parse(localStorage.getItem("noCountryArtistsProgress") || "{}"); }
        catch (e) { return {}; }
    }
    function element(tag, text, parent) {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (parent) parent.appendChild(node);
        return node;
    }
    function button(text, parent, action, label) {
        const node = element("button", text, parent);
        node.type = "button";
        node.disabled = !script.canEditLocalCountries();
        if (label) node.setAttribute("aria-label", label);
        node.addEventListener("click", action);
        return node;
    }
    function updateCheckedLabel() {
        const state = checkedState();
        const count = listOfArtistsWithNoCountry.filter(a => Object.prototype.hasOwnProperty.call(state, a.artist) && state[a.artist].checked).length;
        dialog.querySelector('label[for="hide-checked"]').textContent = "Hide checked artists (" + count + ")";
    }
    function save(artist, country) {
        if (!script.canEditLocalCountries()) return;
        try { writeTag(artist, country); }
        catch (e) { status.textContent = "Could not save local tags. Check whether browser storage is enabled."; return; }
        script.localCountriesChanged();
        status.textContent = country ? artist + " assigned to " + country.mainName + "." : "Removed the local tag for " + artist + ".";
        const next = unmappedList.querySelector('li:not([hidden]) button') || dialog.querySelector('summary');
        if (next) next.focus();
    }
    function chooseCountry(artist, row, existingId) {
        if (editor) editor.remove();
        editor = element("div", undefined, row);
        editor.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;max-width:100%;";
        const select = element("select", undefined, editor);
        select.setAttribute("aria-label", "Country for " + artist);
        select.style.maxWidth = "100%";
        const placeholder = element("option", "Choose a country…", select);
        placeholder.value = "";
        const countries = (api.countryData || []).filter(c => c.id && c.mainName).slice().sort((a,b) => a.mainName.localeCompare(b.mainName));
        countries.forEach(c => { const opt = element("option", c.mainName, select); opt.value = c.id; });
        select.value = existingId ? String(existingId) : "";
        const saveButton = button("Save", editor, () => {
            const country = countryById(select.value);
            if (country) save(artist, country);
        });
        saveButton.disabled = !select.value;
        select.addEventListener("change", () => { saveButton.disabled = !select.value; });
        button("Cancel", editor, () => { editor.remove(); editor = null; row.querySelector("button").focus(); });
        select.focus();
    }
    function renderMappedSearch() {
        mappedResults.textContent = "";
        const query = mappedSearch.value.trim();
        if (!query) return;
        if (!script.canEditLocalCountries()) {
            element("li", "Wait until the library finishes loading.", mappedResults); return;
        }
        const results = script.findMappedArtists(query);
        if (!results.length) element("li", "No mapped artists match this search.", mappedResults);
        results.forEach(artist => {
            const row = element("li", undefined, mappedResults); row.style.flexWrap = "wrap";
            const c = countryById(artist.id);
            const text = element("div", artist.artist + " — " + (c ? c.mainName : artist.country), row); text.style.flex = "1 1 120px";
            button("Reassign", row, () => chooseCountry(artist.artist, row, artist.id), "Reassign " + artist.artist);
        });
    }
    function init() {
        if (initialized) return;
        initialized = true;
        dialog = document.querySelector(".no-countries__content");
        unmappedList = document.getElementById("unmapped-artists-list");
        savedList = document.getElementById("saved-local-list");
        status = document.getElementById("local-tags-status");
        mappedSearch = document.getElementById("mapped-artist-search");
        mappedResults = document.getElementById("mapped-artist-results");
        mappedSearch.addEventListener("input", renderMappedSearch);
        bulkToolbar = element("div");
        bulkToolbar.style.cssText = "position:sticky;top:0;z-index:2;background:var(--backgroundSecondary,#fff);padding:8px 0;border-bottom:1px solid var(--borderSecondary,#ccc);";
        unmappedList.parentNode.insertBefore(bulkToolbar, unmappedList);
        bulkToggle = button("Bulk assign countries", bulkToolbar, () => {
            bulkMode = !bulkMode;
            bulkSelected.clear();
            bulkCountry.value = "";
            render();
        });
        bulkControls = element("div", undefined, bulkToolbar);
        bulkControls.style.cssText = "display:none;flex-wrap:wrap;gap:6px;align-items:center;padding-top:6px;";
        bulkControls.hidden = true;
        bulkCount = element("span", "0 selected", bulkControls);
        bulkCount.setAttribute("aria-live", "polite");
        bulkCountry = element("select", undefined, bulkControls);
        bulkCountry.setAttribute("aria-label", "Country for selected artists");
        bulkCountry.style.maxWidth = "100%";
        const bulkPlaceholder = element("option", "Choose a country…", bulkCountry);
        bulkPlaceholder.value = "";
        bulkCountry.addEventListener("change", updateBulkControls);
        bulkSave = button("Assign selected", bulkControls, saveBulk);
        bulkSelectAll = button("Select all visible", bulkControls, () => {
            const state = checkedState();
            listOfArtistsWithNoCountry.forEach(a => {
                if (!(hideChecked.checked && Object.prototype.hasOwnProperty.call(state, a.artist) && state[a.artist].checked)) bulkSelected.add(a.artist);
            });
            render();
        });
        bulkClear = button("Clear selection", bulkControls, () => { bulkSelected.clear(); render(); });
        const bulkHint = element("small", "Select individual artists, or select all visible and uncheck exceptions. Bulk selections are separate from review checkmarks.", bulkControls);
        bulkHint.style.flexBasis = "100%";
        const fieldset = dialog.querySelector("fieldset");
        hideChecked = element("input", undefined, fieldset);
        hideChecked.type = "checkbox"; hideChecked.id = "hide-checked";
        const label = element("label", "Hide checked artists", fieldset); label.htmlFor = hideChecked.id;
        hideChecked.addEventListener("change", render);
        dialog.querySelectorAll('input[name="sort"]').forEach(radio => radio.addEventListener("change", () => {
            if (radio.checked) { noCountryArtistSortMethod = radio.value; render(); }
        }));
        const openButton = document.querySelector(".no-countries__title");
        openButton.addEventListener("click", () => { render(); dialog.showModal(); document.getElementById("no-countries__heading").focus(); });
        dialog.querySelector(".close").addEventListener("click", () => dialog.close());
        dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
        dialog.addEventListener("close", () => {
            bulkMode = false;
            bulkSelected.clear();
            openButton.focus();
        });
        // Avoid the map's global keyboard shortcuts while editing a local tag.
        dialog.addEventListener("keydown", e => e.stopPropagation());
    }
    function render() {
        init();
        editor = null;
        unmappedList.textContent = "";
        savedList.textContent = "";
        const state = checkedState();
        const sorted = listOfArtistsWithNoCountry.slice().sort(noCountryArtistSortMethod === "name" ?
            (a,b) => a.artist.localeCompare(b.artist) : (a,b) => b.playcount - a.playcount);
        const available = new Set(sorted.filter(a => !(hideChecked.checked && Object.prototype.hasOwnProperty.call(state, a.artist) && state[a.artist].checked)).map(a => a.artist));
        bulkSelected.forEach(name => { if (!available.has(name)) bulkSelected.delete(name); });
        // Country metadata can arrive after init; populate the selector when available.
        const previousCountry = bulkCountry.value;
        bulkCountry.textContent = "";
        const placeholder = element("option", "Choose a country…", bulkCountry); placeholder.value = "";
        (api.countryData || []).filter(c => c.id && c.mainName).slice().sort((a,b) => a.mainName.localeCompare(b.mainName)).forEach(c => {
            const opt = element("option", c.mainName, bulkCountry); opt.value = c.id;
        });
        bulkCountry.value = previousCountry && countryById(previousCountry) ? previousCountry : "";
        sorted.forEach((artist, i) => {
            const row = element("li", undefined, unmappedList);
            row.style.flexWrap = "wrap";
            const checkbox = element("input", undefined, row);
            checkbox.type = "checkbox"; checkbox.id = "unmapped-check-" + i;
            const reviewed = !!(Object.prototype.hasOwnProperty.call(state, artist.artist) && state[artist.artist].checked);
            checkbox.checked = bulkMode ? bulkSelected.has(artist.artist) : reviewed;
            checkbox.disabled = bulkMode && !script.canEditLocalCountries();
            checkbox.setAttribute("aria-label", bulkMode ? "Select " + artist.artist + " for bulk assignment" : "Mark " + artist.artist + " as checked");
            const info = element("div", undefined, row); info.style.flex = "1 1 120px";
            const link = element("a", artist.artist, info);
            link.href = "https://www.last.fm/music/" + encodeURIComponent(artist.artist);
            link.target = "_blank"; link.rel = "noopener noreferrer"; link.className = "no-countries__link";
            const count = element("div", (artist.playcount || 0) + " scrobbles", info); count.className = "no-countries__secondary";
            button("Assign country", row, () => chooseCountry(artist.artist, row), "Assign country to " + artist.artist);
            row.hidden = hideChecked.checked && reviewed;
            if (row.hidden) row.style.display = "none";
            checkbox.addEventListener("change", () => {
                if (bulkMode) {
                    if (checkbox.checked) bulkSelected.add(artist.artist);
                    else bulkSelected.delete(artist.artist);
                    updateBulkControls();
                    return;
                }
                const current = Object.assign(Object.create(null), checkedState());
                current[artist.artist] = { artistName: artist.artist, checked: checkbox.checked };
                localStorage.setItem("noCountryArtistsProgress", JSON.stringify(current));
                if (hideChecked.checked && checkbox.checked) {
                    row.hidden = true; row.style.display = "none";
                    const next = row.nextElementSibling;
                    if (next && !next.hidden) next.querySelector("input").focus(); else hideChecked.focus();
                }
                updateCheckedLabel();
            });
        });
        const tags = Object.values(readTags()).filter(t => t && typeof t.artist === "string").sort((a,b) => a.artist.localeCompare(b.artist));
        tags.forEach(tag => {
            const row = element("li", undefined, savedList); row.style.flexWrap = "wrap";
            const country = countryById(tag.id);
            const text = element("div", tag.artist + " — " + (country ? country.mainName : "Unknown country ID"), row); text.style.flex = "1 1 120px";
            button("Edit", row, () => chooseCountry(tag.artist, row, tag.id), "Edit local tag for " + tag.artist);
            button("Remove", row, () => save(tag.artist, null), "Remove local tag for " + tag.artist);
        });
        document.getElementById("saved-local-count").textContent = tags.length;
        dialog.querySelector(".no-countries__info").textContent = sorted.length + " artists without a country:";
        renderMappedSearch();
        updateCheckedLabel();
        updateBulkControls();
        document.querySelector(".no-countries").classList.toggle("hidden", !sorted.length && !tags.length && !script.canEditLocalCountries());
    }
    noCountries.refresh = render;
    noCountries.setArtistsWithNoCountry = function(data) {
        listOfArtistsWithNoCountry = Array.from(new Map(data.map(a => [a.artist, a])).values());
        localforage.setItem("no_countries", listOfArtistsWithNoCountry).catch(console.error);
        // Avoid rebuilding a long list after every page unless the dialog is open.
        init();
        if (dialog.open || script.canEditLocalCountries()) render();
        else if (listOfArtistsWithNoCountry.length) document.querySelector(".no-countries").classList.remove("hidden");
    };
    noCountries.addArtistsWithNoCountry = data => noCountries.setArtistsWithNoCountry(listOfArtistsWithNoCountry.concat(data));
})();
