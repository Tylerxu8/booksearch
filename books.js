export function normalizeBook(doc) {
  return {
  	key: doc.key,
  	title: doc.title || "Untitled",
  	author: doc.author_name ? doc.author_name[0] : "Unknown author",
  	year: doc.first_publish_year || null,
  	coverId: doc.cover_i || null,
  	editionKey: doc.cover_edition_key || null,
  };
}

export function normalizeSubjectWork(work) {
  return {
  	key: work.key,
  	title: work.title || "Untitled",
  	author: work.authors && work.authors[0] ? work.authors[0].name : "Unknown author",
  	year: work.first_publish_year || null,
  	coverId: work.cover_id || null,
  	editionKey: work.cover_edition_key || null,
  };
}

export function addToShelf(shelf, book, savedAt) {
  if (shelf.some((b) => b.key === book.key)) return shelf;
  return [...shelf, { ...book, status: "want", savedAt }];
}

export function removeFromShelf(shelf, key) {
  return shelf.filter((b) => b.key !== key);
}

export function toggleRead(shelf, key) {
  return shelf.map((b) =>
  	b.key === key ? { ...b, status: b.status === "read" ? "want" : "read" } : b
  );
}

export function isOnShelf(shelf, key) {
  return shelf.some((b) => b.key === key);
}
// A stable hue (0–359) for a title, so a book with no cover always gets the same
// generated cover color.
export function titleHue(title) {
  let hash = 0;
  for (const ch of String(title)) {
  	hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  }
  return hash % 360;
}

// Takes raw RGBA pixel data (from a canvas) and returns the cover's most
// characteristic color. Vivid, mid-brightness pixels count most, so a cover with
// a bright red title on white paper comes back red rather than pale pink.
export function pickCoverColor(pixels) {
  let r = 0, g = 0, b = 0, weight = 0;
  let plainR = 0, plainG = 0, plainB = 0, count = 0;

  for (let i = 0; i < pixels.length; i += 4) {
  	if (pixels[i + 3] < 128) continue;
  	const pr = pixels[i], pg = pixels[i + 1], pb = pixels[i + 2];
  	plainR += pr; plainG += pg; plainB += pb; count += 1;

  	const max = Math.max(pr, pg, pb);
  	const min = Math.min(pr, pg, pb);
  	const saturation = max === 0 ? 0 : (max - min) / max;
  	const lightness = (max + min) / 510;
  	const w = saturation * saturation * (1 - Math.abs(lightness - 0.5) * 1.6);
  	if (w <= 0) continue;
  	r += pr * w; g += pg * w; b += pb * w; weight += w;
  }

  if (count === 0) return null;
  if (weight < count * 0.02) {
  	return { r: Math.round(plainR / count), g: Math.round(plainG / count), b: Math.round(plainB / count) };
  }
  return { r: Math.round(r / weight), g: Math.round(g / weight), b: Math.round(b / weight) };
}

// The cover-flow pose for a book at `progress` across its row: 0 just entering
// on the right, 1 just leaving on the left. Mirrors the `flow` keyframes in
// styles.css, for browsers that can't run them from scroll position.
export function flowPose(progress) {
  const p = Math.min(Math.max(progress, 0), 1);
  const edge = p < 0.35 ? (0.35 - p) / 0.35 : p > 0.65 ? (p - 0.65) / 0.35 : 0;
  const side = p < 0.5 ? -1 : 1;
  return {
  	tilt: side * 28 * edge,
  	scale: 1 - 0.14 * edge,
  	opacity: 1 - 0.3 * edge,
  };
}

// Keeps each book in only the first row it appears in, then trims every row to
// `perRow` books. `rows` is an array of book arrays, highest on the page first;
// `alreadyShown` holds books placed elsewhere (like the hero) that no row repeats.
export function dedupeRows(rows, perRow, alreadyShown = []) {
  const seen = new Set(alreadyShown.map((b) => b.key));
  return rows.map((books) => {
  	const kept = [];
  	for (const book of books) {
  	  if (kept.length === perRow) break;
  	  if (seen.has(book.key)) continue;
  	  seen.add(book.key);
  	  kept.push(book);
  	}
  	return kept;
  });
}
