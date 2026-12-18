import { normalizeBook, addToShelf, removeFromShelf, toggleRead, isOnShelf, normalizeSubjectWork, flowPose, dedupeRows } from "./books.js";
import { buildCover } from "./covers.js";

const form = document.querySelector("#search-form");
const input = document.querySelector("#search-input");
const clearSearchBtn = document.querySelector("#clear-search");
const resultsEl = document.querySelector("#results");
const shelfEl = document.querySelector("#shelf");
const shelfFiltersEl = document.querySelector(".shelf-filters");
const status = document.querySelector("#status");
const loadMoreBtn = document.querySelector("#load-more");
const toastEl = document.querySelector("#toast");
const pageTitleEl = document.querySelector("#page-title");
const searchModal = document.querySelector("#search-modal");
const searchTrigger = document.querySelector("#search-trigger");
const genreListEl = document.querySelector("#genre-list");
const genreListView = document.querySelector("#genre-list-view");
const genreDetailView = document.querySelector("#genre-detail-view");
const genreDetailTitle = document.querySelector("#genre-detail-title");
const genreResultsEl = document.querySelector("#genre-results");
const genreLoadMoreBtn = document.querySelector("#genre-load-more");
const genreBackBtn = document.querySelector("#genre-back");
const searchEmptyEl = document.querySelector("#search-empty");
const shelfCountEl = document.querySelector("#shelf-count");
const shelfTab = document.querySelector('#tab-bar [data-route="/shelf"]');
const heroFan = document.querySelector(".hero-fan");
const spotlightEl = document.querySelector(".spotlight");
const spotlightDots = document.querySelector(".spotlight-dots");
const SPOTLIGHT_COUNT = 5;

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Runs a DOM update inside a view transition where the browser supports one,
// so the old and new screens cross-fade instead of swapping instantly.
function withTransition(update) {
  if (!document.startViewTransition || reducedMotion.matches) {
  	update();
  	return;
  }
  document.startViewTransition(update);
}

const API_URL = "https://openlibrary.org/search.json";
const routes = ["/", "/shelf", "/genres"];
const ROUTE_LABELS = { "/": "Home", "/shelf": "My Shelf", "/genres": "Genres" };
const GENRE_PAGE_SIZE = 20;
// Home rows 2–4. Picked because their trending lists barely overlap; any book
// that still repeats is dropped by dedupeRows.
const HOME_GENRES = [
  { key: "romance", label: "Romance" },
  { key: "mystery", label: "Mystery" },
  { key: "fantasy", label: "Fantasy" },
];
const HOME_ROW_SIZE = 10;
const SEARCH_FIELDS = "key,title,author_name,first_publish_year,cover_i,cover_edition_key";
const ALL_GENRES = [
  { key: "fiction", label: "Fiction" },
  { key: "fantasy", label: "Fantasy" },
  { key: "mystery", label: "Mystery" },
  { key: "romance", label: "Romance" },
  { key: "horror", label: "Horror" },
  { key: "biography", label: "Biography" },
  { key: "thriller", label: "Thriller" },
  { key: "young_adult", label: "Young Adult" },
  { key: "science_fiction", label: "Science Fiction" },
  { key: "poetry", label: "Poetry" },
  { key: "self_help", label: "Self-Help" },
];

let page = 1;
let lastQuery = "";
let results = [];
let shelf = [];
let debounceTimer = null;
let homeRows = [];
let heroBooks = [];
let shelfFilter = "all";
let toastTimer = null;
let activeGenre = null;
let genreOffset = 0;
let genreWorkCount = 0;
let genreBooks = [];

const savedShelf = localStorage.getItem("booksearch-shelf");
if (savedShelf) {
  try {
  	shelf = JSON.parse(savedShelf);
  } catch {
  	shelf = [];
  }
}
renderShelf();

function currentRoute() {
  const hash = window.location.hash.slice(1);
  return routes.includes(hash) ? hash : "/";
}

function showRoute() {
  const route = currentRoute();

  document.querySelectorAll("[data-route]").forEach((el) => {
    if (el.tagName === "SECTION") {
      el.hidden = el.dataset.route !== route;
    } else {
    	el.classList.toggle("active", el.dataset.route === route);
    	el.setAttribute("aria-current", el.dataset.route === route ? "page" : "false");
    }
  });

  pageTitleEl.textContent = ROUTE_LABELS[route] || "";
}

function openSearchModal() {
  searchModal.showModal();
  searchTrigger.classList.add("active");
  input.focus();
}

function closeSearchModal() {
  searchModal.close();
}

window.addEventListener("hashchange", () => withTransition(showRoute));
showRoute();

function searchUrl(query, page) {
  return `${API_URL}?q=${encodeURIComponent(query)}&page=${page}`;
}

function showToast(message) {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.classList.add("show");
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("show");
  }, 2500);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  runSearch(input.value.trim());
});

function renderResults() {
  resultsEl.innerHTML = "";
  results.forEach((book) => resultsEl.appendChild(buildBookCard(book)));
}

function buildBookCard(book) {
  const card = document.createElement("li");
  card.className = "card";

  const cover = buildCover(book);

  const saved = isOnShelf(shelf, book.key);
  const bookmarkBtn = document.createElement("button");
  bookmarkBtn.type = "button";
  bookmarkBtn.className = saved ? "bookmark-btn add-to-shelf saved" : "bookmark-btn add-to-shelf";
  bookmarkBtn.dataset.key = book.key;
  bookmarkBtn.setAttribute("aria-pressed", String(saved));
  bookmarkBtn.setAttribute("aria-label", saved ? "Remove from shelf" : "Add to shelf");
  bookmarkBtn.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>';
  cover.append(bookmarkBtn);

  card.append(cover, buildCardInfo(book), buildBuyLink(book));
  return card;
}

function buildCardInfo(book) {
  const info = document.createElement("div");
  info.className = "card-info";

  const title = document.createElement("h3");
  title.textContent = book.title;

  const author = document.createElement("p");
  author.textContent = book.year ? `${book.author} · ${book.year}` : book.author;

  info.append(title, author);
  return info;
}

function buildBuyLink(book) {
  const buyLink = document.createElement("a");
  buyLink.href = book.editionKey
    ? `https://openlibrary.org/books/${book.editionKey}`
    : `https://openlibrary.org${book.key}`;
  buyLink.target = "_blank";
  buyLink.rel = "noopener noreferrer";
  buyLink.className = "buy-link";
  buyLink.textContent = "Buy ↗";
  buyLink.setAttribute("aria-label", `Buy ${book.title} on Open Library`);
  return buyLink;
}

function renderHome() {
  const homeEl = document.querySelector("#home-rows");
  const scrollPositions = [...homeEl.querySelectorAll(".carousel")].map((el) => el.scrollLeft);
  homeEl.innerHTML = "";

  homeRows.forEach((row, i) => {
  	const section = document.createElement("div");
  	section.className = "row";

  	const header = document.createElement("div");
  	header.className = "row-header";

  	const heading = document.createElement("h2");
  	const num = document.createElement("span");
  	num.className = "row-num";
  	num.textContent = String(i + 1).padStart(2, "0");
  	heading.append(num, row.label);

  	const nav = document.createElement("div");
  	nav.className = "row-nav";

  	const prevBtn = document.createElement("button");
  	prevBtn.type = "button";
  	prevBtn.className = "row-prev";
  	prevBtn.setAttribute("aria-label", "Scroll left");
  	prevBtn.textContent = "‹";

  	const nextBtn = document.createElement("button");
  	nextBtn.type = "button";
  	nextBtn.className = "row-next";
  	nextBtn.setAttribute("aria-label", "Scroll right");
  	nextBtn.textContent = "›";

  	nav.append(prevBtn, nextBtn);
  	header.append(heading, nav);

  	const list = document.createElement("ul");
  	list.className = "carousel";
  	row.books.forEach((book) => list.appendChild(buildBookCard(book)));

  	section.append(header, list);
  	homeEl.appendChild(section);
  });

  renderSpotlight();

  requestAnimationFrame(() => {
  	homeEl.querySelectorAll(".carousel").forEach((el, i) => {
  		el.scrollLeft = scrollPositions[i] || 0;
  		updateFlow(el);
  	});
  });
}

// Cover-flow fallback. Browsers with scroll timelines do this in CSS (the
// `flow` keyframes); the rest get the same pose written as custom properties.
const needsFlowFallback = !CSS.supports("animation-timeline: view()");

function updateFlow(carousel) {
  if (!needsFlowFallback || reducedMotion.matches) return;
  const box = carousel.getBoundingClientRect();
  for (const card of carousel.children) {
  	const rect = card.getBoundingClientRect();
  	const progress = (box.right - rect.left) / (box.width + rect.width);
  	const pose = flowPose(progress);
  	card.style.setProperty("--flow-tilt", pose.tilt.toFixed(2));
  	card.style.setProperty("--flow-scale", pose.scale.toFixed(3));
  	card.style.setProperty("--flow-opacity", pose.opacity.toFixed(3));
  }
}

if (needsFlowFallback) {
  let flowFrame = 0;
  document.addEventListener("scroll", (event) => {
  	if (!event.target.matches?.(".carousel")) return;
  	cancelAnimationFrame(flowFrame);
  	flowFrame = requestAnimationFrame(() => updateFlow(event.target));
  }, { capture: true, passive: true });
  window.addEventListener("resize", () => {
  	document.querySelectorAll(".carousel").forEach(updateFlow);
  });
}

function renderHomeSkeleton() {
  const homeEl = document.querySelector("#home-rows");
  homeEl.innerHTML = "";

  for (let i = 0; i < 4; i++) {
  	const section = document.createElement("div");
  	section.className = "row";

  	const heading = document.createElement("div");
  	heading.className = "skeleton skeleton-heading";

  	const list = document.createElement("ul");
  	list.className = "carousel";
  	for (let j = 0; j < 5; j++) {
  		const card = document.createElement("li");
  		card.className = "card skeleton-card";

  		const img = document.createElement("div");
  		img.className = "skeleton skeleton-img";

  		const line1 = document.createElement("div");
  		line1.className = "skeleton skeleton-line";

  		const line2 = document.createElement("div");
  		line2.className = "skeleton skeleton-line short";

  		card.append(img, line1, line2);
  		list.appendChild(card);
  	}

  	section.append(heading, list);
  	homeEl.appendChild(section);
  }
}

function renderShelf() {
  shelfEl.innerHTML = "";

  const visible = shelfFilter === "all"
    ? shelf
    : shelf.filter((book) => book.status === shelfFilter);

  if (visible.length === 0) shelfEl.appendChild(buildShelfEmpty());

  visible.forEach((book) => {
  	const li = document.createElement("li");
  	li.className = "card";
  	if (book.status === "read") li.classList.add("read");
  	li.dataset.key = book.key;

  	const cover = buildCover(book);
  	const stamp = document.createElement("span");
  	stamp.className = "read-stamp";
  	stamp.textContent = "Read";
  	stamp.setAttribute("aria-hidden", "true");
  	cover.append(stamp);

  	const actions = document.createElement("div");
  	actions.className = "card-actions";

  	const readBtn = document.createElement("button");
  	readBtn.type = "button";
  	readBtn.className = "toggle-read";
  	readBtn.setAttribute("aria-pressed", String(book.status === "read"));
  	readBtn.textContent = book.status === "read" ? "✓ Read" : "Mark read";

  	const removeBtn = document.createElement("button");
  	removeBtn.type = "button";
  	removeBtn.className = "remove";
  	removeBtn.textContent = "Remove";

  	actions.append(readBtn, removeBtn);
  	li.append(cover, buildCardInfo(book), actions, buildBuyLink(book));
  	shelfEl.appendChild(li);
  });

  shelfCountEl.hidden = shelf.length === 0;
  shelfCountEl.textContent = shelf.length;
  saveShelf();
}

function buildShelfEmpty() {
  const empty = document.createElement("li");
  empty.className = "empty-state";

  if (shelf.length > 0) {
  	empty.classList.add("compact");
  	empty.textContent = shelfFilter === "read"
  	  ? "Nothing finished yet. Mark a book read when you close the last page."
  	  : "You've read everything you saved. Time to find more.";
  	return empty;
  }

  empty.innerHTML = `
  	<div class="empty-spines" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
  	<p class="empty-title">Your shelf is waiting.</p>
  	<p class="empty-body">Tap the bookmark on any cover to save it here, then mark it read when you finish.</p>
  	<div class="empty-actions">
  		<button type="button" class="btn-primary" data-open-search>Search books</button>
  		<a href="#/" class="btn-ghost">Browse trending</a>
  	</div>`;
  return empty;
}

function saveShelf() {
  localStorage.setItem("booksearch-shelf", JSON.stringify(shelf));
}

async function runSearch(query, { append = false } = {}) {
  searchEmptyEl.hidden = query !== "";
  if (query === "") {
  	results = [];
  	renderResults();
  	status.textContent = "";
  	loadMoreBtn.hidden = true;
  	return;
  }

  if (!append) {
  	page = 1;
  	lastQuery = query;
  }

  status.textContent = "Searching…";

  try {
  	const response = await fetch(searchUrl(query, page));
  	if (!response.ok) throw new Error(`request failed with status ${response.status}`);

  	const data = await response.json();
  	const newBooks = data.docs.map(normalizeBook);
  	results = append ? [...results, ...newBooks] : newBooks;
  	renderResults();

  	loadMoreBtn.hidden = results.length >= data.numFound;
  	status.textContent = results.length === 0 ? `No books found for "${query}".` : "";
  } catch (error) {
  	console.error(error);
  	if (!append) results = [];
  	renderResults();
  	status.textContent = "Something went wrong. Try again.";
  }
}

async function loadHome() {
  const statusEl = document.querySelector("#home-status");
  statusEl.textContent = "Loading…";
  renderHomeSkeleton();

  try {
  	// Genre rows use search sorted by what's trending in that subject, which
  	// returns recent books; the plain subject lists are mostly old classics.
  	// Each request asks for extra books so rows stay full after de-duplication.
  	const [trendingRes, ...genreLists] = await Promise.all([
  		fetch(`https://openlibrary.org/trending/daily.json?limit=${SPOTLIGHT_COUNT + HOME_ROW_SIZE + 5}`),
  		...HOME_GENRES.map(loadHomeGenre),
  	]);

  	const trendingData = await trendingRes.json();
  	const trending = trendingData.works.map(normalizeBook);

  	// The top trending books go to the hero (fan or picks); no row repeats them.
  	heroBooks = trending.slice(0, SPOTLIGHT_COUNT);
  	const rows = dedupeRows(
  		[trending.slice(SPOTLIGHT_COUNT), ...genreLists],
  		HOME_ROW_SIZE,
  		heroBooks
  	);
  	const labels = ["Trending", ...HOME_GENRES.map((g) => g.label)];
  	homeRows = rows.map((books, i) => ({ label: labels[i], books }));

  	statusEl.textContent = "";
  	renderHome();
  	renderHeroFan(heroBooks);
  } catch (error) {
  	console.error(error);
  	statusEl.textContent = "Couldn't load books right now. Refresh to try again.";
  	document.querySelector("#home-rows").innerHTML = "";
  }
}

// Phones get "Today's Picks" instead of the cover fan: the top Trending books
// as big swipeable cards you can buy or save from. styles.css decides which of
// the two shows, and hides these books from the Trending row on phones.
function renderSpotlight() {
  const picks = heroBooks;
  const scrollLeft = spotlightEl.scrollLeft;
  spotlightEl.innerHTML = "";
  spotlightDots.innerHTML = "";

  picks.forEach((book, i) => {
  	const pick = document.createElement("li");
  	pick.className = "pick";
  	pick.dataset.index = i;

  	const cover = buildCover(book, { eager: i === 0, tint: pick });

  	const info = document.createElement("div");
  	info.className = "pick-info";

  	const label = document.createElement("p");
  	label.className = "pick-label";
  	label.textContent = `Pick ${i + 1} / ${picks.length}`;

  	const title = document.createElement("h3");
  	title.textContent = book.title;

  	const author = document.createElement("p");
  	author.className = "pick-author";
  	author.textContent = book.author;

  	const actions = document.createElement("div");
  	actions.className = "pick-actions";

  	const buy = buildBuyLink(book);
  	buy.className = "pick-buy";
  	buy.textContent = "Buy ↗";

  	const saved = isOnShelf(shelf, book.key);
  	const save = document.createElement("button");
  	save.type = "button";
  	save.className = saved ? "pick-save add-to-shelf saved" : "pick-save add-to-shelf";
  	save.dataset.key = book.key;
  	save.setAttribute("aria-pressed", String(saved));
  	save.setAttribute("aria-label", saved ? `Remove ${book.title} from shelf` : `Save ${book.title} to shelf`);
  	save.innerHTML =
  	  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>';

  	actions.append(buy, save);
  	info.append(label, title, author, actions);
  	pick.append(cover, info);
  	spotlightEl.appendChild(pick);

  	const dot = document.createElement("button");
  	dot.type = "button";
  	dot.className = i === 0 ? "spotlight-dot active" : "spotlight-dot";
  	dot.dataset.index = i;
  	dot.setAttribute("aria-label", `Go to pick ${i + 1}`);
  	spotlightDots.appendChild(dot);
  });

  spotlightEl.scrollLeft = scrollLeft;
  if (picks.length) observeSpotlight();
}

let spotlightObserver = null;

// Lights the dot of whichever card is mostly in view.
function observeSpotlight() {
  spotlightObserver?.disconnect();
  spotlightObserver = new IntersectionObserver((entries) => {
  	for (const entry of entries) {
  	  // isIntersecting is true for the peeking card too, so check how much shows.
  	  if (entry.intersectionRatio < 0.6) continue;
  	  const index = entry.target.dataset.index;
  	  spotlightDots.querySelectorAll(".spotlight-dot").forEach((dot) => {
  	  	dot.classList.toggle("active", dot.dataset.index === index);
  	  });
  	}
  }, { root: spotlightEl, threshold: 0.6 });
  spotlightEl.querySelectorAll(".pick").forEach((pick) => spotlightObserver.observe(pick));
}

spotlightDots.addEventListener("click", (event) => {
  const dot = event.target.closest(".spotlight-dot");
  if (!dot) return;
  spotlightEl.children[dot.dataset.index]?.scrollIntoView({
  	inline: "start",
  	block: "nearest",
  	behavior: reducedMotion.matches ? "auto" : "smooth",
  });
});

function renderHeroFan(books) {
  heroFan.innerHTML = "";
  books
    .filter((b) => b.coverId)
    .slice(0, 5)
    .forEach((book, i) => {
    	const cover = buildCover(book, { eager: true });
    	cover.style.setProperty("--n", i);
    	heroFan.appendChild(cover);
    });
}

// `sort=trending` works on Open Library's search but isn't in its API docs, so
// if it ever stops working, fall back to the plain subject list for that row.
async function loadHomeGenre(genre) {
  const count = HOME_ROW_SIZE + 8;
  try {
  	const res = await fetch(`${API_URL}?q=subject:${genre.key}&sort=trending&limit=${count}&fields=${SEARCH_FIELDS}`);
  	if (!res.ok) throw new Error(`status ${res.status}`);
  	const docs = (await res.json()).docs;
  	if (docs?.length) return docs.map(normalizeBook);
  } catch (error) {
  	console.warn(`Trending search failed for ${genre.key}; using the subject list.`, error);
  }
  const res = await fetch(`https://openlibrary.org/subjects/${genre.key}.json?limit=${count}`);
  return (await res.json()).works.map(normalizeSubjectWork);
}

loadHome();

function renderGenreList() {
  genreListEl.innerHTML = "";
  ALL_GENRES.forEach((genre, i) => {
  	const tile = document.createElement("button");
  	tile.type = "button";
  	// Cycle the six spot inks (.spot-0 … .spot-5 in styles.css).
  	tile.className = `genre-tile spot-${i % 6}`;
  	tile.dataset.genre = genre.key;
  	tile.textContent = genre.label;
  	genreListEl.appendChild(tile);
  });
}

renderGenreList();

function renderGenreResults() {
  genreResultsEl.innerHTML = "";
  genreBooks.forEach((book) => genreResultsEl.appendChild(buildBookCard(book)));
}

async function loadGenreBooks() {
  try {
  	const response = await fetch(`https://openlibrary.org/subjects/${activeGenre.key}.json?limit=${GENRE_PAGE_SIZE}&offset=${genreOffset}`);
  	if (!response.ok) throw new Error(`request failed with status ${response.status}`);

  	const data = await response.json();
  	const newBooks = data.works.map(normalizeSubjectWork);
  	genreBooks = genreOffset === 0 ? newBooks : [...genreBooks, ...newBooks];
  	genreWorkCount = data.work_count || 0;
  	renderGenreResults();

  	genreLoadMoreBtn.hidden = genreBooks.length >= genreWorkCount;
  } catch (error) {
  	console.error(error);
  }
}

function openGenre(genreKey) {
  const genre = ALL_GENRES.find((g) => g.key === genreKey);
  if (!genre) return;

  activeGenre = genre;
  genreOffset = 0;
  genreWorkCount = 0;
  genreBooks = [];

  withTransition(() => {
  	genreDetailTitle.textContent = genre.label;
  	genreListView.hidden = true;
  	genreDetailView.hidden = false;
  	renderGenreResults();
  });

  loadGenreBooks();
}

function closeGenre() {
  activeGenre = null;
  withTransition(() => {
  	genreDetailView.hidden = true;
  	genreListView.hidden = false;
  });
}

genreListEl.addEventListener("click", (event) => {
  const tile = event.target.closest(".genre-tile");
  if (!tile) return;
  openGenre(tile.dataset.genre);
});

genreBackBtn.addEventListener("click", closeGenre);

genreLoadMoreBtn.addEventListener("click", () => {
  genreOffset += GENRE_PAGE_SIZE;
  loadGenreBooks();
});

loadMoreBtn.addEventListener("click", () => {
  page += 1;
  runSearch(lastQuery, { append: true });
});

document.addEventListener("click", (event) => {
  if (!event.target.matches(".row-prev, .row-next")) return;
  const carousel = event.target.closest(".row")?.querySelector(".carousel");
  if (!carousel) return;

  if (event.target.matches(".row-prev")) carousel.scrollBy({ left: -400, behavior: "smooth" });
  if (event.target.matches(".row-next")) carousel.scrollBy({ left: 400, behavior: "smooth" });
});

document.addEventListener("click", (event) => {
  if (!event.target.matches(".add-to-shelf")) return;
  const	key = event.target.dataset.key;
  const book =
    results.find((b) => b.key === key) ||
    homeRows.flatMap((row) => row.books).find((b) => b.key === key) ||
    heroBooks.find((b) => b.key === key) ||
    genreBooks.find((b) => b.key === key);
  if (!book) return;

  const adding = !isOnShelf(shelf, key);
  if (adding) {
  	flyToShelf(event.target.closest(".card-cover") || event.target.closest(".pick")?.querySelector(".card-cover"));
  	shelf = addToShelf(shelf, book, Date.now());
  	showToast(`Added "${book.title}" to shelf`);
  } else {
  	shelf = removeFromShelf(shelf, key);
  	showToast(`Removed "${book.title}" from shelf`);
  }

  const container = event.target.closest("ul");
  renderShelf();
  renderResults();
  renderHome();
  renderGenreResults();

  // The re-render replaced the button, so find its replacement and pop it.
  const fresh = (container?.isConnected ? container : document)
    .querySelector(`.add-to-shelf[data-key="${CSS.escape(key)}"]`);
  fresh?.classList.add(adding ? "pop" : "unpop");
});

// A copy of the cover arcs from the card to the Shelf tab, then the tab bumps.
function flyToShelf(coverEl) {
  if (!coverEl || reducedMotion.matches || !coverEl.animate) {
  	bumpShelfTab();
  	return;
  }
  const from = coverEl.getBoundingClientRect();
  const to = shelfTab.querySelector(".tab-icon").getBoundingClientRect();

  const ghost = coverEl.cloneNode(true);
  ghost.querySelector(".bookmark-btn")?.remove();
  ghost.classList.add("fly-ghost");
  Object.assign(ghost.style, {
  	left: `${from.left}px`,
  	top: `${from.top}px`,
  	width: `${from.width}px`,
  	height: `${from.height}px`,
  });
  // Inside the open search dialog, the ghost has to live in the dialog too,
  // or it would draw underneath the dialog's backdrop.
  (coverEl.closest("dialog[open]") || document.body).appendChild(ghost);

  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const scale = Math.max(to.width / from.width, 0.08);

  ghost.animate(
  	[
  	  { transform: "translate(0, 0) scale(1) rotate(0deg)", opacity: 1 },
  	  { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 80}px) scale(0.6) rotate(-8deg)`, opacity: 1, offset: 0.45 },
  	  { transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(4deg)`, opacity: 0.2 },
  	],
  	{ duration: 650, easing: "cubic-bezier(0.5, 0, 0.3, 1)" }
  ).finished.then(() => {
  	ghost.remove();
  	bumpShelfTab();
  });
}

function bumpShelfTab() {
  shelfTab.classList.remove("bump");
  void shelfTab.offsetWidth; // restart the animation if it's already running
  shelfTab.classList.add("bump");
}

shelfEl.addEventListener("click", (event) => {
  const li = event.target.closest("li");
  if (!li) return;
  const key = li.dataset.key;

  if (event.target.matches(".toggle-read")) {
  	shelf = toggleRead(shelf, key);
  	renderShelf();
  	const card = shelfEl.querySelector(`li[data-key="${CSS.escape(key)}"]`);
  	if (card?.classList.contains("read")) card.classList.add("just-read");
  }
  if (event.target.matches(".remove")) {
  	const removed = shelf.find((b) => b.key === key);
  	shelf = removeFromShelf(shelf, key);
  	renderShelf();
  	renderResults();
  	renderHome();
  	renderGenreResults();
  	if (removed) showToast(`Removed "${removed.title}" from shelf`);
  }
});

shelfFiltersEl.addEventListener("click", (event) => {
  if (!event.target.matches(".filter-btn")) return;
  shelfFilter = event.target.dataset.filter;
  shelfFiltersEl.querySelectorAll(".filter-btn").forEach((btn) => {
  	btn.classList.toggle("active", btn.dataset.filter === shelfFilter);
  });
  withTransition(renderShelf);
});

input.addEventListener("input", (event) => {
  clearSearchBtn.hidden = event.target.value === "";
  clearTimeout(debounceTimer);
  const query = event.target.value.trim();
  debounceTimer = setTimeout(() => runSearch(query), 300);
});

clearSearchBtn.addEventListener("click", () => {
  input.value = "";
  clearSearchBtn.hidden = true;
  clearTimeout(debounceTimer);
  runSearch("");
  input.focus();
});

searchTrigger.addEventListener("click", openSearchModal);

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-open-search]")) openSearchModal();
});

searchEmptyEl.addEventListener("click", (event) => {
  const chip = event.target.closest("[data-suggest]");
  if (!chip) return;
  input.value = chip.dataset.suggest;
  clearSearchBtn.hidden = false;
  clearTimeout(debounceTimer);
  runSearch(input.value);
});

searchModal.addEventListener("close", () => {
  searchTrigger.classList.remove("active");
});

searchModal.addEventListener("click", (event) => {
  if (event.target === searchModal) closeSearchModal();
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openSearchModal();
  }
});