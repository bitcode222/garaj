"use client";

import { Component, createRef } from "react";

const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)"; // Azi's one curve (dashboard/today-motion.js)

const cardsOf = (box) => [...box.querySelectorAll("[data-key]")];

function placesOf(box) {
	const from = box.getBoundingClientRect();
	const at = (card) => {
		const { left, top } = card.getBoundingClientRect();
		return [card.dataset.key, { left: left - from.left, top: top - from.top }];
	};
	return { width: from.width, at: new Map(cardsOf(box).map(at)) };
}

/**
 * A box whose cards ([data-key]) glide to their new places when something moves them, so a car can be followed from one
 * stage or lift to the next; new ones come up in place. A class, because only a class is told right before React moves
 * its elements, whatever the change came from (a button, a menu, an undo). `still`: a card is being dragged, so nothing glides.
 */
export class Glide extends Component {
	box = createRef();

	getSnapshotBeforeUpdate() {
		return placesOf(this.box.current);
	}

	componentDidUpdate(props, state, before) {
		const box = this.box.current;
		if (this.props.still || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const cards = cardsOf(box);
		for (const card of cards) for (const animation of card.getAnimations()) if (animation.id === "glide") animation.cancel();
		const now = placesOf(box);
		if (now.width !== before.width) return; // the window was resized
		for (const card of cards) {
			const was = before.at.get(card.dataset.key);
			const is = now.at.get(card.dataset.key);
			const x = was ? was.left - is.left : 0;
			const y = was ? was.top - is.top : 0;
			if (!was || Math.abs(y) > window.innerHeight) {
				card.animate([{ opacity: 0, scale: 0.97 }, { opacity: 1, scale: 1 }], { id: "glide", duration: 260, easing: EASE });
			} else if (Math.abs(x) > 1 || Math.abs(y) > 1) {
				card.animate([{ translate: `${x}px ${y}px`, zIndex: 1 }, { translate: "0 0", zIndex: 1 }], { id: "glide", duration: 300, easing: EASE });
			}
		}
	}

	render() {
		return (
			<div ref={this.box} className={this.props.className}>
				{this.props.children}
			</div>
		);
	}
}
