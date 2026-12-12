"use strict";

const folders = {
  Mazzi: "1CsEUDymhHhwySG-Wj8sykHTO2xkBJrou",
  Borgese: "11jMSMRm74pT6iNUeJo_m3EspIKVW6BUg",
  Finardi: "1z54EIBkFe_wYiFv-tMqwSEShqjcKo-Bw",
  "Archivio condiviso": "17F9oS3khWo3Kgt2sdeAaAwXR-71wgWY8"
};
const mazziYears = {
  "1980": "1y1qVDG2c4tI0aaW479MPT-hNqHp6Ty76",
  "1983": "1lEqDA6Fr-Dk__o6trVnTfgWT9bXtyaLm",
  "1988": "1c4JRKzyTK1kCttpDi2AVpT3t-ODtpjNj",
  "1989": "1OIwN8XhvW8519WbyPOvZsp7H57EaNU66",
  "1990": "1_2Ok_nul2syaa0irupLzIxxbF-faoTzq",
  "1993": "1Vu-z7GTZYqDRX-zNzqV9l_CfpmrMXHMf",
  "1994": "1974bhIs8xjQGJncWh1x24wWkxWz9UqCT",
  "1995": "1BljNWsNwo5pyZJYIcZLEBc9MtgowbTr8",
  "1996": "1rSLwwgENyezw61MB8-uZ6f-Yli6FG02R",
  "1997": "1Zlx1YkUjsYUFR83-UWWQA-G63R6QeeEo",
  "1998": "12yIWHcPUVg-2JYpY30rm1p6yoYPoGjPv",
  "1999": "129NhS6a053XHjqANM_9nntn1nJrRmfYt",
  "2000": "174XYuN-cQf7GfidfcNeTNa7HtB26Hb3x",
  "2001": "1xOUFbv5ec37w3aGadfN5sF7aFy4d3J8a",
  "2002": "1bBWy5dKyVolUn9elqZM2BJLJckynrGdo",
  "2003": "1baLpsOugLyFoVa8BTSvNrELsI0f8ofHO",
  "2004": "1xHh7GaKgWxG1ksM6jE6DAuda8NNoP6Ar",
  "2005": "1jSV0NPFsG2lBM8RUsVkaDrYkvX2FnqyN",
  "2006": "1OuV9rAws-VZvU243UBgkATqL7LDRVOt0",
  "2007": "1dSVuUCiPvqzDCFlWl6Z31k9LRN_CRvE0",
  "2008": "1YrHuG3QXsPqhtiZrR6hTYREcu9rYc1VK",
  "2009": "1ng8R0QotTcCGEvv2f2dazYuj6XXidXqO",
  "2012": "1gQx6rgmAq_9BBJxam8vh-xtTDRvamMLs",
  "2013": "1z9VqU76_5kCLt3gOq3d6DJTwPB5pQ3JT",
  "2014": "1uglvffPYnDa12f72a8OS3FlDhG7tPoch",
  "2015": "1HBXJ0FNLPuGlwzvfrehanJDG-pTZYofW",
  "Anni 70": "11HfxjTVg9nuWnDarxAZLwziF0f2JNIWA",
  "Anni 80": "1AfosrU44xOR819xpGcZbIxE6Fhd8_FLd",
  "Anni 90": "1zv9MS1rcLuWkw2nNhXMnfyKmi5SctGqu",
  "Foto storiche": "1Cru3TjSiKotem1U0hmcZgREVTJCcL7I5"
};
const form = document.getElementById("ricerca-drive");
const years = document.getElementById("anno-ricerca");
const status = document.getElementById("stato-drive");
const results = document.getElementById("risultati-drive");
const monthCards = document.getElementById("raccolte-mese");
const viewer = document.getElementById("visore-drive");
const photo = document.getElementById("foto-drive");
const title = document.getElementById("titolo-foto");
const searchButton = document.getElementById("cerca-drive");
const monthsMenu = form.elements.mese;
const descriptions = document.getElementById("descrizioni-drive");
const monthFormat = new Intl.DateTimeFormat("it", {month:"long", timeZone:"UTC"});
let indexedKey = "";
let indexed = [];
let token = null;
let imageUrl = "";
let viewerRequest = 0;
let thumbnailObserver;
const thumbnailUrls = new Set();

function normalize(text) {
  return text.toLocaleLowerCase("it").normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function fillYears() {
  const values = form.elements.famiglia.value === "Mazzi" ? Object.keys(mazziYears) : Array.from({length: new Date().getFullYear()-1899}, (_, index) => String(new Date().getFullYear()-index));
  years.replaceChildren(new Option("Tutti", ""), ...values.map(value => new Option(value, value)));
}

async function drive(path, params, session) {
  const branch = {Mazzi:"mazzi", Borgese:"borgese", Finardi:"finardi", "Archivio condiviso":"condiviso"}[form.elements.famiglia.value];
  const id = path ? path.slice(1) : params.q.match(/^'([\w-]+)' in parents/)[1];
  const query = new URLSearchParams({branch,id,action:path ? "photo" : "list"});
  if (params.pageToken) query.set("pageToken",params.pageToken);
  const response = await session.api("/functions/v1/drive-archive?" + query);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || "Archivio temporaneamente indisponibile.");
  }
  return response;
}

async function listFolder(id, accessToken) {
  const files = [];
  let pageToken;
  do {
    const params = {
      q: "'" + id + "' in parents and trashed = false",
      fields: "nextPageToken,files(id,name,description,mimeType)",
      pageSize: "1000"
    };
    if (pageToken) params.pageToken = pageToken;
    const page = await (await drive("", params, accessToken)).json();
    files.push(...(page.files || []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return files;
}

function catalogName(name) {
  return name.replace(/^((?:18|19|20)\d{2})[\s._–—-]+(?:18|19|20)\d{2}(?=[\s._–—-]|$)/, "$1");
}

function readDate(parts) {
  let year = "";
  let month = "";
  const monthNames = Array.from({length:12}, (_,index) => new Intl.DateTimeFormat("it",{month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(2020,index,1))));
  for (const part of parts) {
    const dates = [...part.matchAll(/(?:^|\D)((?:18|19|20)\d{2})(?:[\s._–—-]+(1[0-2]|0?[1-9])(?!\d)|(0[1-9]|1[0-2])(?:(?:0[1-9]|[12]\d|3[01]))?(?!\d)|(?!\d))/g)];
    const date = dates.findLast(match => match[2] || match[3]) || dates[0];
    if (date) {
      year ||= dates[0][1];
    }
    const named = normalize(part).match(new RegExp("\\b(" + monthNames.join("|") + ")\\b"));
    const numericFolder = part.match(/^(0?[1-9]|1[0-2])(?:$|[ ._-])/);
    const candidate = date?.[2] || date?.[3] || (named ? monthNames.indexOf(named[1])+1 : numericFolder?.[1]);
    if (candidate) {
      if (month && month !== Number(candidate)) return {year,month:""};
      month = Number(candidate);
    }
  }
  return {year,month};
}

async function findPhotos(id, accessToken, initialPath, filters) {
  const queue = [{id,path:initialPath}];
  const matches = [];
  const query = normalize(filters.testo.trim()).split(/\s+/).filter(Boolean);
  for (let offset = 0; offset < queue.length; offset++) {
    const current = queue[offset];
    for (const file of await listFolder(current.id, accessToken)) {
      if (file.mimeType === "application/vnd.google-apps.folder") {
        queue.push({id:file.id,path:[...current.path,file.name]});
        continue;
      }
      if (!file.mimeType.startsWith("image/")) continue;
      const name = catalogName(file.name);
      const path = [...current.path,name];
      const date = readDate(path);
      const searchable = normalize([...path,file.description || ""].join(" "));
      if (filters.anno && !initialPath.length && date.year !== filters.anno) continue;
      if (filters.mese && date.month !== Number(filters.mese)) continue;
      if (query.some(word => !searchable.includes(word))) continue;
      matches.push({file:{...file,name},path:current.path,date});
    }
  }
  return matches;
}

async function openPhoto(file, accessToken) {
  const request = ++viewerRequest;
  photo.removeAttribute("src");
  title.textContent = file.name + " · caricamento";
  if (!viewer.open) viewer.showModal();
  try {
    const response = await drive("/" + encodeURIComponent(file.id), {alt:"media"}, accessToken);
    const blob = await response.blob();
    if (request !== viewerRequest || !viewer.open) return;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = URL.createObjectURL(blob);
    photo.src = imageUrl;
    photo.alt = file.name;
    title.textContent = file.name;
  } catch (error) {
    if (request === viewerRequest) title.textContent = error.message;
  }
}

function showResults(items, accessToken) {
  thumbnailObserver?.disconnect();
  for (const url of thumbnailUrls) URL.revokeObjectURL(url);
  thumbnailUrls.clear();
  results.replaceChildren();
  thumbnailObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const img = entry.target.querySelector("img");
      thumbnailObserver.unobserve(entry.target);
      drive("/" + encodeURIComponent(img.dataset.file), {alt:"media"}, accessToken)
        .then(response => response.blob())
        .then(blob => {
          if (!img.isConnected) return;
          const url = URL.createObjectURL(blob);
          thumbnailUrls.add(url);
          img.src = url;
          img.hidden = false;
        }).catch(() => {});
    }
  });
  const cards = items.map(({file,path}) => {
    const figure = document.createElement("figure");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = file.name;
    button.addEventListener("click", () => openPhoto(file, accessToken));
    const img = document.createElement("img");
    img.alt = "";
    img.hidden = true;
    img.dataset.file = file.id;
    button.prepend(img);
    const caption = document.createElement("figcaption");
    caption.textContent = [path.join(" / "),file.description].filter(Boolean).join(" · ");
    figure.append(button,caption);
    thumbnailObserver.observe(button);
    return figure;
  });
  results.replaceChildren(...cards);
}

viewer.addEventListener("close", () => {
  viewerRequest++;
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = "";
  photo.removeAttribute("src");
});
function selectionKey() {
  return JSON.stringify([form.elements.famiglia.value, years.value]);
}

function resetFacets() {
  monthsMenu.replaceChildren(new Option("Da caricare da Drive", ""));
  monthsMenu.disabled = true;
  descriptions.replaceChildren();
  form.elements.testo.value = "";
  results.replaceChildren();
  monthCards.replaceChildren();
  indexedKey = "";
  indexed = [];
  thumbnailObserver?.disconnect();
  for (const url of thumbnailUrls) URL.revokeObjectURL(url);
  thumbnailUrls.clear();
  if (!token) return;
  status.textContent = "Premi Cerca in archivio per caricare i mesi disponibili.";
}

function listMonths(items) {
  const available = [...new Set(items.map(item => item.date.month).filter(Boolean))].sort((a,b) => a-b);
  const options = available.map(month => new Option(monthFormat.format(new Date(Date.UTC(2020,month-1,1))), String(month)));
  if (items.some(item => !item.date.month)) options.push(new Option("Mese non noto", "?"));
  monthsMenu.replaceChildren(new Option("Tutti", ""), ...options);
  monthsMenu.disabled = options.length === 0;
}

function contentLabels(items) {
  const labels = new Set();
  for (const {file,path} of items) {
    const folderLabels = path.filter(part => !/^\d{4}$/.test(part))
      .map(part => part.replace(/^\d{4}[-_. ](?:0?[1-9]|1[0-2])(?:[-_. ]\d{2})?[-_. ]*/, "").trim());
    const filenameLabel = file.name.replace(/\.[^.]+$/, "")
      .replace(/^\d{4}[-_. ](?:0?[1-9]|1[0-2])(?:[-_. ]\d{2})?[-_. ]*/, "")
      .replace(/[-_ ](?:img|image|dsc)[-_ ]?\d+$/i, "").trim();
    for (const label of [file.description?.trim(), ...folderLabels, filenameLabel]) {
      if (label && !/^\d+$|^(img|image|dsc|pxl)[-_ ]?\d+/i.test(label)) labels.add(label);
    }
  }
  return [...labels].sort((a,b) => a.localeCompare(b,"it"));
}

function renderMonthCards(items) {
  const groups = new Map();
  for (const item of items) {
    const key = String(item.date.month || "?");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const cards = [...monthsMenu.options].filter(option => groups.has(option.value)).map(option => {
    const group = groups.get(option.value);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "raccolta-mese";
    button.dataset.month = option.value;
    button.setAttribute("aria-pressed", String(monthsMenu.value === option.value));
    const heading = document.createElement("strong");
    heading.textContent = "📁 " + option.label;
    const count = document.createElement("span");
    count.textContent = group.length + " foto";
    const detail = document.createElement("small");
    detail.textContent = contentLabels(group).slice(0, 3).join(" · ");
    button.append(heading, count, detail);
    button.addEventListener("click", () => {
      monthsMenu.value = monthsMenu.value === option.value ? "" : option.value;
      monthsMenu.dispatchEvent(new Event("change"));
    });
    return button;
  });
  monthCards.replaceChildren(...cards);
}

function renderSelection() {
  const month = monthsMenu.value;
  const items = indexed.filter(item => !month || String(item.date.month || "?") === month);
  descriptions.replaceChildren(...contentLabels(items).map(label => new Option(label,label)));
  const words = normalize(form.elements.testo.value.trim()).split(/\s+/).filter(Boolean);
  const matching = items.filter(({file,path}) => {
    const searchable = normalize([...path,file.name,file.description || ""].join(" "));
    return words.every(word => searchable.includes(word));
  });
  for (const card of monthCards.children) card.setAttribute("aria-pressed", String(card.dataset.month === month));
  showResults(matching,token);
  status.textContent = matching.length ? matching.length + " foto trovate." : "Nessuna foto corrisponde ai filtri.";
}

for (const link of document.querySelectorAll("[data-archive-branch]")) {
  link.addEventListener("click", event => {
    if (!token?.memberships.includes(link.dataset.archiveBranch)) {
      if (!token) {
        event.preventDefault();
        location.hash = "accesso";
      }
      return;
    }
    form.elements.famiglia.value = link.dataset.archiveBranch;
    form.elements.famiglia.dispatchEvent(new Event("change"));
  });
}

form.elements.famiglia.addEventListener("change", () => {fillYears(); resetFacets();});
years.addEventListener("change", resetFacets);
monthsMenu.addEventListener("change", () => {
  form.elements.testo.value = "";
  if (indexedKey === selectionKey()) renderSelection();
});
fillYears();
addEventListener("archive-session", event => {
  token = event.detail;
  const allowed = new Set(token?.memberships ?? []);
  for (const option of form.elements.famiglia.options) option.disabled = !allowed.has(option.value);
  const firstAllowed = Array.from(form.elements.famiglia.options).find(option => !option.disabled);
  if (firstAllowed && !allowed.has(form.elements.famiglia.value)) form.elements.famiglia.value = firstAllowed.value;
  form.hidden = !firstAllowed;
  searchButton.disabled = !firstAllowed;
  fillYears();
  if (viewer.open) viewer.close();
  resetFacets();
  status.textContent = firstAllowed ? "Scegli famiglia e anno, poi premi Cerca in archivio." : token ? "Nessun archivio assegnato al tuo account." : "Accedi al sito per consultare l’archivio.";
});
form.addEventListener("submit", async event => {
  event.preventDefault();
  searchButton.disabled = true;
  status.textContent = "Ricerca su Google Drive in corso…";
  const filters = Object.fromEntries(new FormData(form));
  const key = selectionKey();
  try {
    const accessToken = token;
    if (!accessToken) return;
    if (indexedKey !== key || monthsMenu.disabled) {
      const knownYear = filters.famiglia === "Mazzi" ? mazziYears[filters.anno] : "";
      const items = await findPhotos(knownYear || folders[filters.famiglia], accessToken, knownYear ? [filters.anno] : [], {...filters,mese:"",testo:""});
      if (accessToken !== token || key !== selectionKey()) return;
      indexed = items;
      indexedKey = key;
      listMonths(items);
      renderMonthCards(items);
    }
    renderSelection();
  } catch (error) {
    if (token && key === selectionKey()) status.textContent = error.message;
  } finally {
    searchButton.disabled = !token;

  }
});
