"use strict";

const months = new Intl.DateTimeFormat("it", { month: "long", timeZone: "UTC" });
const monthOptions = Array.from({ length: 12 }, (_, index) => {
  const value = String(index + 1).padStart(2, "0");
  return [value, months.format(new Date(Date.UTC(2000, index, 1)))];
});
const monthLabels = new Map(monthOptions);

function readDate(parts) {
  let year = "";
  let month = "";
  for (const part of parts) {
    const match = part.match(/(?:^|[^0-9])((?:18|19|20)[0-9]{2})(?:[-_. ](0?[1-9]|1[0-2])(?![0-9]))?(?![0-9])/);
    if (!match) continue;
    if (year && year !== match[1]) return { year: "da verificare", month: "" };
    year = match[1];
    const candidate = match[2]?.padStart(2, "0");
    if (candidate && month && candidate !== month) return { year: "da verificare", month: "" };
    month = candidate || month;
  }
  if (year && !month) {
    for (const part of parts.slice(0, -1)) {
      const match = part.match(/^(0?[1-9]|1[0-2])(?:$|[ ._-])/);
      const named = monthOptions.find(([, label]) => part.toLowerCase().split(/[^a-z]+/).includes(label));
      month = match?.[1].padStart(2, "0") || named?.[0] || month;
    }
  }
  return { year: year || "non noto", month };
}

function photoRecord(file) {
  const path = file.webkitRelativePath || file.name;
  const parts = path.split("/");
  const name = parts.pop().replace(/\.[^.]+$/, "");
  const family = parts.find(part => /^(mazzi|borgese|finardi|condivise|archivio condiviso)$/i.test(part)) || "";
  return { file, path, family, ...readDate([...parts, name]) };
}

function initGallery(suffix) {
  const get = id => document.getElementById(id + suffix);
  const picker = get("cartella");
  const year = get("anno");
  const month = suffix ? null : get("mese");
  const family = suffix ? null : get("famiglia");
  const search = suffix ? null : get("luogo");
  const results = get("risultati");
  const status = get("esito");
  const more = get("altre");
  let records = [];
  let urls = [];
  let limit = 48;

  month?.append(...monthOptions.map(([value, name]) => new Option(name, value)), new Option("Mese non noto", "?"));

  function render() {
    urls.forEach(url => URL.revokeObjectURL(url));
    urls = [];
    results.replaceChildren();
    const query = search?.value.trim().toLocaleLowerCase("it") || "";
    const matches = records.filter(record =>
      (!year.value || record.year === year.value) &&
      (!month?.value || (record.month || "?") === month.value) &&
      (!family?.value || record.family === family.value) &&
      (!query || record.path.toLocaleLowerCase("it").includes(query))
    );
    status.textContent = matches.length === 1 ? "1 foto" : matches.length + " foto";
    more.hidden = matches.length <= limit;

    let previousYear;
    for (const record of matches.slice(0, limit)) {
      if (suffix && record.year !== previousYear) {
        const heading = document.createElement("h3");
        heading.textContent = record.year;
        heading.style.gridColumn = "1 / -1";
        results.append(heading);
        previousYear = record.year;
      }
      const url = URL.createObjectURL(record.file);
      urls.push(url);
      const figure = document.createElement("figure");
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener";
      const image = document.createElement("img");
      image.src = url;
      image.alt = record.file.name;
      image.loading = "lazy";
      link.append(image);
      const caption = document.createElement("figcaption");
      caption.textContent = [record.file.name, monthLabels.get(record.month), record.year].filter(Boolean).join(" · ");
      figure.append(link, caption);
      results.append(figure);
    }
  }

  picker.addEventListener("change", () => {
    records = Array.from(picker.files)
      .filter(file => /\.(?:jpe?g|png|webp|gif|avif)$/i.test(file.name))
      .map(photoRecord)
      .sort((a, b) => b.year.localeCompare(a.year, "it", { numeric: true }) || a.path.localeCompare(b.path, "it", { numeric: true }));
    year.replaceChildren(new Option("Tutti", ""), ...Array.from(new Set(records.map(record => record.year)), value => new Option(value, value)));
    if (family) {
      family.replaceChildren(new Option("Tutte", ""), ...Array.from(new Set(records.map(record => record.family).filter(Boolean)), value => new Option(value, value)));
    }
    limit = 48;
    render();
  });
  for (const filter of [year, month, family, search].filter(Boolean)) {
    filter.addEventListener("input", () => {
      limit = 48;
      render();
    });
  }
  more.addEventListener("click", () => {
    limit += 48;
    render();
  });
}

initGallery("");
initGallery("-album");
