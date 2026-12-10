var utils = utils || {};

(function () {
  // Export the completed, reconciled library for the active profile only.
  function exportReady() {
    if (!script.canEditLocalCountries() || !SESSION.name || !Array.isArray(map.countryNames)) {
      window.alert("Please wait until the artist library has finished loading.");
      return false;
    }
    return true;
  }

  function csvCell(value) {
    if (typeof value === "number") return String(value);
    return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
  }

  function downloadCSV(rows, suffix) {
    // BOM helps Excel recognize UTF-8; CRLF and quoting preserve commas and quotes.
    const csv = "\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = ("worldartists-" + SESSION.name + "-" + suffix).replace(/[\\/:*?"<>|\x00-\x1f]/g, "_") + ".csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function artistsFor(data, id) {
    const artists = data[id] && data[id][SESSION.name];
    return Array.isArray(artists) ? artists : [];
  }

  function playcount(artist) {
    return Number(artist.playcount) || 0;
  }

  function compareArtists(a, b) {
    return playcount(b) - playcount(a) || String(a.artist).localeCompare(String(b.artist), "en");
  }

  function sortedCountries() {
    return map.countryNames.slice().sort((a, b) => a.mainName.localeCompare(b.mainName, "en"));
  }

  // Preserve the existing country-summary export and its three columns.
  utils.exportToCSV = function (countryCountObj) {
    if (!exportReady()) return;
    const rows = [["Country", "Number of artists", "Scrobbles"]];
    sortedCountries().forEach(country => {
      const artists = artistsFor(countryCountObj, country.id);
      rows.push([country.mainName, artists.length, artists.reduce((sum, artist) => sum + playcount(artist), 0)]);
    });
    downloadCSV(rows, "country-summary");
  };

  // With a country ID, export just that country. Otherwise include the entire
  // library, with blank Country cells for still-unmapped artists.
  utils.exportArtistsToCSV = function (countryId) {
    if (!exportReady()) return;
    const data = script.getCurrentData();
    const countries = sortedCountries();
    const rows = [["Artist", "Country", "Scrobbles"]];
    const add = (artists, name) => artists.slice().sort(compareArtists).forEach(artist => {
      rows.push([artist.artist, name, playcount(artist)]);
    });
    if (countryId !== undefined && countryId !== null) {
      const country = countries.find(c => String(c.id) === String(countryId));
      if (!country) return;
      add(artistsFor(data, country.id), country.mainName);
      downloadCSV(rows, country.mainName + "-artists");
      return;
    }
    const known = new Set(countries.map(c => String(c.id)));
    countries.forEach(country => add(artistsFor(data, country.id), country.mainName));
    const unmapped = Object.keys(data).filter(id => !known.has(id)).flatMap(id => artistsFor(data, id));
    add(unmapped, "");
    downloadCSV(rows, "all-artists");
  };

  utils.getCountryNameFromId = function (countryId) {
    const match = map.countryNames.find((country) => country.id === countryId);
    if (match && match.mainName) {
      return match.mainName;
    }
    else return ""
  }

  utils.getNumberOfArtistsForCountry = function (countryId) {
    // Get the current data
    let data = script.getCurrentData();

    // Flatten and prepare the data
    let artists = [].concat(...Object.values(data));
    artists = artists.reduce((acc, item) => {
        for (let key in item) {
            if (item.hasOwnProperty(key)) {
                acc = acc.concat(item[key]);
            }
        }
        return acc;
    }, [])
    const artistList = artists.filter(artist => artist.id === countryId)
    return artists.filter(artist => artist.id === countryId).length
  }
})();
