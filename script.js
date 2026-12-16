const menuButton = document.querySelector(".menu-toggle");
const mainNav = document.querySelector(".main-nav");

if (menuButton && mainNav) {
  menuButton.addEventListener("click", () => {
    const isOpen = mainNav.classList.toggle("open");
    menuButton.setAttribute("aria-expanded", String(isOpen));
    menuButton.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
  });

  mainNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      mainNav.classList.remove("open");
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open menu");
    });
  });
}

const searchInput = document.querySelector("#resource-search");
const filterButtons = document.querySelectorAll(".filter-button");
const resourceCards = [...document.querySelectorAll(".resource-card")];
const sortSelect = document.querySelector("#sort-resources");
const resourceGrid = document.querySelector("#resource-grid");
const resultCount = document.querySelector("#result-count");
const noResults = document.querySelector("#no-results");
let activeFilter = "all";

function applyResourceFilters() {
  if (!resourceCards.length) return;
  const query = (searchInput?.value || "").trim().toLowerCase();
  let visibleCount = 0;

  resourceCards.forEach((card) => {
    const matchesFilter = activeFilter === "all" || card.dataset.type === activeFilter;
    const searchable = `${card.dataset.title} ${card.dataset.subject} ${card.dataset.year}`.toLowerCase();
    const matchesSearch = !query || searchable.includes(query);
    const visible = matchesFilter && matchesSearch;
    card.hidden = !visible;
    if (visible) visibleCount += 1;
  });

  if (resultCount) resultCount.textContent = `${visibleCount} resource${visibleCount === 1 ? "" : "s"}`;
  if (noResults) noResults.hidden = visibleCount !== 0;
  if (resourceGrid) resourceGrid.hidden = visibleCount === 0;
}

if (searchInput) {
  searchInput.addEventListener("input", applyResourceFilters);
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      searchInput.focus();
    }
  });
}

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    filterButtons.forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    activeFilter = button.dataset.filter;
    applyResourceFilters();
  });
});

if (sortSelect && resourceGrid) {
  sortSelect.addEventListener("change", () => {
    const cards = [...resourceGrid.querySelectorAll(".resource-card")];
    cards.sort((a, b) => {
      if (sortSelect.value === "title") return a.dataset.title.localeCompare(b.dataset.title);
      if (sortSelect.value === "subject") return a.dataset.subject.localeCompare(b.dataset.subject);
      return Number(b.dataset.date) - Number(a.dataset.date);
    });
    cards.forEach((card) => resourceGrid.appendChild(card));
  });
}

const clearSearch = document.querySelector("#clear-search");
if (clearSearch) {
  clearSearch.addEventListener("click", () => {
    if (searchInput) searchInput.value = "";
    activeFilter = "all";
    filterButtons.forEach((button) => button.classList.toggle("active", button.dataset.filter === "all"));
    applyResourceFilters();
  });
}

const modal = document.querySelector("#preview-modal");
const previewTitle = document.querySelector("#preview-title");

function openPreview(title) {
  if (!modal) return;
  if (previewTitle) previewTitle.textContent = title;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  modal.querySelector(".modal-close")?.focus();
}

function closePreview() {
  if (!modal) return;
  modal.hidden = true;
  document.body.classList.remove("modal-open");
}

document.querySelectorAll(".preview-button").forEach((button) => {
  button.addEventListener("click", () => openPreview(button.dataset.title));
});

document.querySelectorAll("[data-close-modal]").forEach((element) => {
  element.addEventListener("click", closePreview);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && modal && !modal.hidden) closePreview();
});

function downloadResource(title) {
  const safeTitle = title.replace(/[^\x20-\x7E]/g, "").replace(/([\\])/g, "\\$1").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const content = `BT
/F1 22 Tf
72 720 Td
(EduBright Schools) Tj
/F1 16 Tf
0 -44 Td
(${safeTitle}) Tj
/F1 11 Tf
0 -42 Td
(Learning objectives, key concepts, worked examples,) Tj
0 -20 Td
(review questions, and practice activities.) Tj
0 -50 Td
(This sample PDF is ready to replace with your school's original document.) Tj
ET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj",
    `5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj`
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object) => {
    offsets.push(pdf.length);
    pdf += `${object}\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const blob = new Blob([pdf], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "edubright-resource"}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

document.querySelectorAll(".download-button").forEach((button) => {
  button.addEventListener("click", () => downloadResource(button.dataset.title));
});

document.querySelector(".modal-download")?.addEventListener("click", (event) => {
  downloadResource(previewTitle?.textContent || "EduBright Resource");
});
