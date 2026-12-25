"use client";

import { useRef, useState } from "react";

const GAP = 7; // px between the cards (job-page.module.css .list)

/**
 * Cards of one column put in another order: dragged by a grip (mouse, pen or finger), the others making room, or moved
 * with the arrow keys on it. Spread `grip(id, index)` on the grip and `style(id, index)` on the card ([data-operation]);
 * `onMove(id, to)` hears where it was let go. Escape puts it back.
 */
export function useReorder(onMove) {
	const [drag, setDrag] = useState(null);
	const start = useRef(null);
	const end = () => {
		start.current = null;
		setDrag(null);
	};
	const grip = (id, index) => ({
		onPointerDown(event) {
			if (event.button !== 0) return;
			const list = event.currentTarget.closest("ul");
			const top = list.getBoundingClientRect().top;
			const boxes = [...list.querySelectorAll("[data-operation]")].map((card) => {
				const box = card.getBoundingClientRect();
				return { top: box.top - top, height: box.height };
			});
			event.currentTarget.setPointerCapture(event.pointerId);
			start.current = { list, y: event.clientY - top, boxes };
		},
		onPointerMove(event) {
			if (!start.current) return;
			const { list, y, boxes } = start.current;
			const own = boxes[index];
			const last = boxes.at(-1);
			const moved = event.clientY - list.getBoundingClientRect().top - y;
			if (!drag && Math.abs(moved) < 3) return;
			const dy = Math.max(-own.top, Math.min(last.top + last.height - own.top - own.height, moved));
			// Another card makes room once the edge moving towards it passes its middle, however tall either is.
			const passed = (box, i) => box.top + box.height / 2 < own.top + dy + (i > index ? own.height : 0);
			const to = boxes.filter((box, i) => i !== index && passed(box, i)).length;
			setDrag({ id, from: index, to, dy, room: own.height + GAP });
		},
		onPointerUp() {
			if (drag && drag.to !== drag.from) onMove(id, drag.to);
			end();
		},
		onPointerCancel: end,
		onKeyDown(event) {
			if (event.key === "Escape" && drag) return end();
			const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
			if (!by || drag) return;
			event.preventDefault();
			const list = event.currentTarget.closest("ul");
			onMove(id, index + by);
			// Moved in the page, the grip loses the focus the next arrow needs.
			requestAnimationFrame(() => list.querySelector(`[data-operation="${id}"] [data-grip]`)?.focus());
		},
	});
	const style = (id, index) => {
		if (!drag) return undefined;
		if (id === drag.id) return { transform: `translateY(${drag.dy}px)`, zIndex: 5 };
		const shift = index > drag.from && index <= drag.to ? -drag.room : index < drag.from && index >= drag.to ? drag.room : 0;
		return { transform: `translateY(${shift}px)`, transition: "transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)" };
	};
	return { dragging: drag?.id ?? null, grip, style };
}
