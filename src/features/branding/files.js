// Turning what the guide draws into files: SVG to PNG, photos to JPG, and a zip made in the browser.

export function save(content, name, type = "text/plain") {
	const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
	Object.assign(document.createElement("a"), { href: url, download: name }).click();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function copyText(text) {
	try {
		await navigator.clipboard.writeText(text);
	} catch {
		// Without https (the shop's Mac opened from another device) the clipboard needs a selected field.
		const field = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
		field.style.cssText = "position:fixed;opacity:0";
		(document.querySelector("dialog[open]") ?? document.body).append(field);
		field.select();
		document.execCommand("copy");
		field.remove();
	}
}

const picture = (src) =>
	new Promise((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error(`Nu se poate citi imaginea ${src.slice(0, 80)}`));
		image.src = src;
	});
const seen = new Map();
/** A photo, read once. */
export const loadPhoto = (src) => seen.get(src) ?? seen.set(src, picture(src)).get(src);

export const newCanvas = (width, height) => Object.assign(document.createElement("canvas"), { width: Math.round(width), height: Math.round(height) });
export const toBlob = (canvas, type = "image/png", quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

/** An SVG drawn as a transparent PNG, `long` pixels on its longer side. */
export async function svgToPng({ src, w, h }, long = 3000) {
	const scale = long / Math.max(w, h);
	const canvas = newCanvas(w * scale, h * scale);
	const sized = src.replace("<svg ", `<svg width="${canvas.width}" height="${canvas.height}" `);
	const url = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml" }));
	try {
		canvas.getContext("2d").drawImage(await picture(url), 0, 0, canvas.width, canvas.height);
	} finally {
		URL.revokeObjectURL(url);
	}
	return toBlob(canvas);
}

export async function photoToJpg(src, paint) {
	const image = await loadPhoto(src);
	const canvas = newCanvas(image.naturalWidth, image.naturalHeight);
	const ctx = canvas.getContext("2d");
	ctx.drawImage(image, 0, 0);
	paint?.(ctx, canvas);
	return toBlob(canvas, "image/jpeg", 0.92);
}

// ── zip, stored without compression: PNG and fonts are already packed ──────
const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
	for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
	return n >>> 0;
});
const crc32 = (bytes) => {
	let c = 0xffffffff;
	for (const byte of bytes) c = CRC[(c ^ byte) & 255] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
};
const fields = (list) => {
	const view = new DataView(new ArrayBuffer(list.reduce((sum, [size]) => sum + size, 0)));
	let at = 0;
	for (const [size, value] of list) {
		view[size === 2 ? "setUint16" : "setUint32"](at, value, true);
		at += size;
	}
	return new Uint8Array(view.buffer);
};

/** files: [path, text, bytes or Blob]. */
export async function zip(files, when = new Date()) {
	const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
	const day = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
	const body = [];
	const index = [];
	let offset = 0;
	for (const [path, content] of files) {
		const name = new TextEncoder().encode(path);
		const data = typeof content === "string" ? new TextEncoder().encode(content) : content instanceof Blob ? new Uint8Array(await content.arrayBuffer()) : content;
		// The same block in both headers: version 2.0, names in UTF-8, stored, time, date, check, sizes, name, no extra.
		const about = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, day], [4, crc32(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
		body.push(fields([[4, 0x04034b50], ...about]), name, data);
		index.push(fields([[4, 0x02014b50], [2, 20], ...about, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name);
		offset += 30 + name.length + data.length;
	}
	const size = index.reduce((sum, part) => sum + part.length, 0);
	return new Blob([...body, ...index, fields([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]])], { type: "application/zip" });
}
