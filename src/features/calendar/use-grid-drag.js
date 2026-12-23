"use client";

import { useEffect, useRef, useState } from "react";
import { haptics } from "@/lib/haptics";
import { DRAG_SLOP_PX, HOLD_MS, HOLD_SLOP_PX, drawSpan, edgeSpeed, shiftSpan, stretchSpan } from "@/features/dashboard/timeline-drag";
import { slotAt } from "./grid-maths";

const TOUCH_EDGE_PX = 14; // a finger this close to a card's top or bottom stretches it
const CLICK_QUIET_MS = 350; // the click that follows a drop means nothing

/**
 * Editing on the hour grid, with a mouse (after 4 px) or a finger (after a hold): draw a booking on free time, move
 * one to another hour, day or mechanic, stretch one by its top or bottom. Everything lands on the quarter of an hour;
 * Esc puts it back.
 *
 *   scroller, body  refs: what scrolls, and what holds the hours and the columns (its top is the first hour)
 *   geometry        { hours, hourPx, gutter, head, edges, across }: where each column starts after the gutter, and where
 *                   the last one ends; `across`: the hours go to the right and the "columns" are rows, one under another
 *   find(id)        the card's { appointment, column, start, end }, or null when it cannot be moved
 *   onStart()       something was picked up
 *   onCreate({ column, start, end }), onMove(appointment, { column, start, end })  let go, in minutes of the day
 *
 * → { drag, handlers }: what would happen now ({ kind, id, column, start, end }, or null), and the scroller's handlers.
 */
export function useGridDrag({ scroller, body, geometry, find, onStart, onCreate, onMove }) {
	const [drag, setDrag] = useState(null);
	const gesture = useRef(null); // from the press to the release; only its preview is state
	const quiet = useRef(false);
	const creep = useRef({ frame: 0, x: 0, y: 0 });
	const live = useRef(null); // this render's functions, for the hold timer, the creep and the window's keys

	const pointAt = ({ x, y }) => {
		const { hours, hourPx, gutter, edges, across } = geometry;
		const box = body.current.getBoundingClientRect();
		const [side, along] = across ? [y - box.top, x - box.left - gutter] : [x - box.left - gutter, y - box.top];
		const after = edges.findIndex((edge, i) => i > 0 && side < edge);
		return {
			column: after < 0 ? edges.length - 2 : after - 1,
			minute: Math.min(Math.max(hours.start + (along / hourPx) * 60, hours.start), hours.end),
		};
	};

	const previewOf = (g) => {
		const { column, minute } = pointAt(g.last);
		const base = { kind: g.kind, id: g.id };
		if (g.kind === "create") return { ...base, column: g.column, ...drawSpan(g.anchor, minute, geometry.hours) };
		if (g.kind === "move") return { ...base, column, ...shiftSpan(g.span, minute - g.grab, geometry.hours) };
		return { ...base, column: g.column, ...stretchSpan(g.span, g.kind, minute, geometry.hours) };
	};

	const show = (g) => {
		const next = previewOf(g);
		const previous = g.preview;
		if (previous && previous.column === next.column && previous.start === next.start && previous.end === next.end) return;
		if (previous && g.touch) haptics.selection();
		g.preview = next;
		setDrag(next);
	};

	const lift = () => {
		const g = gesture.current;
		if (!g || g.active) return;
		g.active = true;
		clearTimeout(g.timer);
		try {
			scroller.current?.setPointerCapture(g.pointerId);
		} catch {
			// the pointer is already gone; its release ends the gesture
		}
		quiet.current = true;
		if (g.touch) haptics.thud();
		onStart?.();
		show(g);
	};

	// Held near an edge of the grid: it scrolls by itself.
	const creepOn = () => {
		const g = gesture.current;
		const el = scroller.current;
		if (!g?.active || !el || (!creep.current.x && !creep.current.y)) {
			creep.current.frame = 0;
			return;
		}
		el.scrollBy(creep.current.x, creep.current.y);
		show(g);
		creep.current.frame = requestAnimationFrame(() => live.current?.creepOn());
	};

	const finish = (save) => {
		const g = gesture.current;
		if (!g) return;
		gesture.current = null;
		clearTimeout(g.timer);
		cancelAnimationFrame(creep.current.frame);
		creep.current = { frame: 0, x: 0, y: 0 };
		if (!g.active) return; // a click or a tap: the card or the free time handles it
		try {
			scroller.current?.releasePointerCapture(g.pointerId);
		} catch {
			// already released
		}
		setTimeout(() => (quiet.current = false), CLICK_QUIET_MS);
		setDrag(null);
		const at = g.preview;
		if (!save || !at) return;
		const drop = { column: at.column, start: at.start, end: at.end };
		if (g.kind === "create") {
			haptics.tap();
			onCreate(drop);
			return;
		}
		// The booking as it is now: one deleted or finished while it was held is left alone.
		const current = find(g.id);
		if (!current || (at.column === g.column && at.start === g.span.start && at.end === g.span.end)) return;
		haptics.tap();
		onMove(current.appointment, drop);
	};

	useEffect(() => {
		live.current = { lift, creepOn, finish };
	});

	// Once something is held, the finger drags it instead of scrolling.
	useEffect(() => {
		const el = scroller.current;
		if (!el) return undefined;
		const hold = (event) => gesture.current?.active && event.preventDefault();
		const edge = creep.current;
		el.addEventListener("touchmove", hold, { passive: false });
		return () => {
			el.removeEventListener("touchmove", hold);
			clearTimeout(gesture.current?.timer);
			cancelAnimationFrame(edge.frame);
		};
	}, [scroller]);

	const dragging = Boolean(drag);
	useEffect(() => {
		if (!dragging) return undefined;
		const onKey = (event) => {
			if (event.key !== "Escape") return;
			event.stopPropagation();
			event.preventDefault();
			live.current?.finish(false);
		};
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [dragging]);

	const onPointerDown = (event) => {
		if (gesture.current?.active || (event.pointerType === "mouse" && event.button !== 0)) return;
		clearTimeout(gesture.current?.timer);
		gesture.current = null;
		const touch = event.pointerType !== "mouse";
		const at = { x: event.clientX, y: event.clientY };
		const press = { pointerId: event.pointerId, touch, from: at, last: at, active: false, preview: null, timer: 0 };
		const card = event.target.closest("[data-appt]");
		if (card) {
			const found = find(card.dataset.appt);
			if (!found || !onMove) return;
			const box = card.getBoundingClientRect();
			const [size, from, to] = geometry.across ? [box.width, at.x - box.left, box.right - at.x] : [box.height, at.y - box.top, box.bottom - at.y];
			const side = size < 3 * TOUCH_EDGE_PX ? null : from <= TOUCH_EDGE_PX ? "start" : to <= TOUCH_EDGE_PX ? "end" : null;
			const kind = (touch ? side : event.target.closest("[data-edge]")?.dataset.edge) ?? "move";
			const span = { start: found.start, end: found.end };
			gesture.current = { ...press, kind, id: found.appointment.id, column: found.column, span, grab: pointAt(at).minute - span.start };
		} else if (onCreate && event.target.dataset.col != null) {
			const { column, minute } = pointAt(at);
			gesture.current = { ...press, kind: "create", id: null, column, anchor: slotAt(minute, geometry.hours, 15) };
		} else return;
		if (touch) gesture.current.timer = setTimeout(() => live.current?.lift(), HOLD_MS);
	};

	const onPointerMove = (event) => {
		const g = gesture.current;
		if (!g || event.pointerId !== g.pointerId) return;
		g.last = { x: event.clientX, y: event.clientY };
		if (!g.active) {
			const travelled = Math.hypot(g.last.x - g.from.x, g.last.y - g.from.y);
			if (g.touch) {
				if (travelled > HOLD_SLOP_PX) finish(false); // moved before the hold was up: it is scrolling
			} else if (travelled > DRAG_SLOP_PX) lift();
			return;
		}
		show(g);
		const el = scroller.current;
		const box = el.getBoundingClientRect();
		creep.current.x = (g.kind === "move" || geometry.across) && el.scrollWidth > el.clientWidth ? edgeSpeed(g.last.x - box.left - geometry.gutter, box.width - geometry.gutter, 36, 10) : 0;
		creep.current.y = el.scrollHeight > el.clientHeight ? edgeSpeed(g.last.y - box.top - geometry.head, box.height - geometry.head, 40, 10) : 0;
		if ((creep.current.x || creep.current.y) && !creep.current.frame) creep.current.frame = requestAnimationFrame(() => live.current?.creepOn());
	};

	const onPointerEnd = (event) => {
		if (gesture.current && event.pointerId === gesture.current.pointerId) finish(event.type === "pointerup");
	};

	const handlers = {
		onPointerDown,
		onPointerMove,
		onPointerUp: onPointerEnd,
		onPointerCancel: onPointerEnd,
		onContextMenu: (event) => gesture.current && event.preventDefault(),
		onClickCapture: (event) => {
			if (!quiet.current) return;
			quiet.current = false;
			event.stopPropagation();
			event.preventDefault();
		},
	};
	return { drag, handlers };
}
