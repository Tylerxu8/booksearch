import { titleHue, pickCoverColor } from "./books.js";

// Cover art for every card: the Open Library image when there is one, a
// generated typographic cover when there isn't, and the cover's main color
// written to --cover so the card's glow and tint can follow it.

const colorCache = new Map();
const sampler = document.createElement("canvas");
sampler.width = sampler.height = 24;
const samplerCtx = sampler.getContext("2d", { willReadFrequently: true });

function coverUrl(coverId, size = "M") {
  return `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg`;
}

function setColor(els, color) {
  if (!color) return;
  for (const el of els) el?.style.setProperty("--cover", `rgb(${color.r} ${color.g} ${color.b})`);
}

function sampleColor(img) {
  try {
  	samplerCtx.clearRect(0, 0, 24, 24);
  	samplerCtx.drawImage(img, 0, 0, 24, 24);
  	return pickCoverColor(samplerCtx.getImageData(0, 0, 24, 24).data);
  } catch {
  	// The image loaded without CORS permission, so its pixels can't be read.
  	return null;
  }
}

// Matches the .spot-0 … .spot-5 classes in styles.css.
const SPOT_NAMES = ["blue", "pink", "yellow", "green", "orange", "purple"];

function spotIndex(book) {
  return titleHue(book.title) % SPOT_NAMES.length;
}

function buildFallback(book) {
  const art = document.createElement("div");
  art.className = `cover-fallback spot-${spotIndex(book)}`;

  const title = document.createElement("span");
  title.className = "cover-fallback-title";
  title.textContent = book.title;

  const author = document.createElement("span");
  author.className = "cover-fallback-author";
  author.textContent = book.author;

  art.append(title, author);
  return art;
}

function showFallback(cover, book, tint) {
  cover.querySelector("img")?.remove();
  cover.prepend(buildFallback(book));
  cover.classList.add("is-fallback");
  for (const el of [cover, tint]) {
  	el?.style.setProperty("--cover", `var(--spot-${SPOT_NAMES[spotIndex(book)]})`);
  }
}

// Returns the .card-cover element. `eager` is for covers above the fold.
// `tint` is another element that should also get the cover's --cover color.
export function buildCover(book, { eager = false, size = "M", tint = null } = {}) {
  const cover = document.createElement("div");
  cover.className = "card-cover";

  if (!book.coverId) {
  	showFallback(cover, book, tint);
  	return cover;
  }

  const img = document.createElement("img");
  img.alt = "";
  img.decoding = "async";
  img.loading = eager ? "eager" : "lazy";
  img.crossOrigin = "anonymous";
  img.src = coverUrl(book.coverId, size);

  const cached = colorCache.get(book.coverId);
  if (cached) setColor([cover, tint], cached);

  img.addEventListener("load", () => {
  	// Open Library answers a missing cover with a 1×1 image instead of an error.
  	if (img.naturalWidth < 5) {
  	  showFallback(cover, book, tint);
  	  return;
  	}
  	cover.classList.add("is-loaded");
  	// The same cover often appears twice on a page (a pick and its Trending
  	// card), so every copy applies the color, but it's only sampled once.
  	if (!colorCache.has(book.coverId)) colorCache.set(book.coverId, sampleColor(img));
  	setColor([cover, tint], colorCache.get(book.coverId));
  });

  img.addEventListener("error", () => {
  	// If the CORS request failed, try once more as a plain image (no color).
  	if (img.crossOrigin) {
  	  img.removeAttribute("crossorigin");
  	  colorCache.set(book.coverId, null);
  	  img.src = coverUrl(book.coverId, size);
  	  return;
  	}
  	showFallback(cover, book, tint);
  });

  cover.append(img);
  return cover;
}
