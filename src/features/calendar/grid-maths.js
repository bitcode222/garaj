// Where things sit on the calendar's hour grid: the hours it shows, and bookings at the same time side by side.
// Minutes are minutes after midnight. Pure, so `npm test` loads it without the bundler.

const DAY_MIN = 24 * 60;
const floorHour = (minute) => Math.floor(minute / 60) * 60;
const ceilHour = (minute) => Math.ceil(minute / 60) * 60;

/**
 * The hours the grid shows, in whole hours: the shop's, `pad` minutes more on each side, and further where a
 * booking (`spans`: [{ start, end }]) sits outside them.
 */
export function shownHours({ open, close }, spans = [], pad = 0) {
	let start = floorHour(open) - pad;
	let end = ceilHour(close) + pad;
	for (const span of spans) {
		start = Math.min(start, floorHour(span.start));
		end = Math.max(end, ceilHour(span.end));
	}
	start = Math.max(0, start);
	return { start, end: Math.min(DAY_MIN, Math.max(end, start + 60)) };
}

/**
 * Bookings at the same time, side by side: each item ({ start, end, rank }) gets its `lane`, how many `lanes` its
 * group has, and its `span`, the lanes it may fill (it widens to the right until it meets one at the same time).
 * Items that start together keep the order of `rank` (the mechanics'), so a colour tends to stay on its side.
 */
export function placeEvents(items) {
	const sorted = [...items].sort((a, b) => a.start - b.start || (a.rank ?? 0) - (b.rank ?? 0) || b.end - a.end);
	const placed = [];
	let group = [];
	let groupEnd = -1;
	const close = () => {
		const lanes = group.reduce((most, item) => Math.max(most, item.lane + 1), 0);
		for (const item of group) {
			item.lanes = lanes;
			let next = item.lane + 1;
			const taken = (lane) => group.some((other) => other.lane === lane && other.start < item.end && item.start < other.end);
			while (next < lanes && !taken(next)) next += 1;
			item.span = next - item.lane;
		}
		group = [];
	};
	for (const item of sorted) {
		if (group.length && item.start >= groupEnd) {
			close();
			groupEnd = -1;
		}
		let lane = 0;
		while (group.some((other) => other.lane === lane && other.end > item.start)) lane += 1;
		const at = { ...item, lane, lanes: 1, span: 1 };
		group.push(at);
		placed.push(at);
		groupEnd = Math.max(groupEnd, item.end);
	}
	close();
	return placed;
}

/** The start of the `step`-minute slot that holds `minute`, inside the hours shown. */
export function slotAt(minute, hours, step = 30) {
	return Math.min(Math.max(Math.floor(minute / step) * step, hours.start), hours.end - step);
}
