// The logo's animation: the N is written, the bridge reaches out, the C closes around the nut and tightens it, the name
// rises. Every step is a Web Animation on one clock, so that it can be played, slowed down or dragged by hand.

import { hex } from "./brand.js";
import { EDGE, METAL } from "./logo.js";
import { ring } from "./shapes.js";
import { $, $$, calm, fileButton, onDo, onLogo, slider } from "./ui.js";

const LONG = 2600;
const SPRING = "linear(0, .281 6.7%, .723 12.9%, 1.017, 1.121, 1.163, 1.129 32.8%, 1.017 43.1%, .974 53.8%, .997 69.8%, 1)";

export function motion(el) {
	el.innerHTML = `<div class="stage"><svg role="img" aria-label="Logo-ul care se desenează"></svg></div><div class="set">${fileButton("play", "Din nou", "again")}${fileButton("slow", "Încet", "again")}${slider("time", "Trage de timp", 0, 100, 100, "%")}</div>`;
	const svg = $("svg", el);
	const bar = $("input", el);
	const said = $("output", el);
	let steps = [];
	let watching = 0;

	const draw = (logo) => {
		const { m, k, d, box, nut } = logo;
		const { at, Nw } = m;
		const w = m.w;
		const e = EDGE;
		const [left, right] = [Math.min(box.mark.x, box.below.x) - e, Math.max(box.mark.x + box.mark.w, box.below.x + box.below.w) + e];
		svg.setAttribute("viewBox", `${left} ${-e - 2} ${right - left} ${box.below.y + box.below.h + 2 * e + 6}`);
		const lean = `matrix(1 0 ${-k} 1 0 0)`;
		// Thick lines that grow over the letters and uncover them: up the first stem of the N, along its tilt, down between
		// the two, up the second; across the bridge; then two half turns around the middle of the C, from its back to its tips.
		const line = (name, to, width) => `<path data-step="${name}" pathLength="1" fill="none" stroke="#fff" stroke-width="${width}" stroke-dasharray="1 1" stroke-dashoffset="1" d="${to}"/>`;
		const down = (name, from, to, way) => line(name, `M${(from + to) / 2} ${way > 0 ? -12 : 112}V${way > 0 ? 112 : -12}`, to - from);
		const [foot, head] = [at.leg(112), at.leg(-12)]; // where the first stem starts and ends, each from left to right
		const wide = foot[1] - foot[0] + 20;
		const stem = `M${foot[1] - wide / 2} 112L${head[1] - wide / 2} -12`;
		const beside = Math.min(at.leg(0)[1], at.leg(100)[1]) - 0.3;
		const [cx, cy] = [(m.x0 + m.width) / 2, at.mid];
		const r = Math.hypot(m.width - cx, 50) * 0.55;
		const half = (sweep) => `M${cx - r} ${cy + (sweep ? 0.6 : -0.6)}A${r} ${r} 0 0 ${sweep} ${cx + r} ${cy}`;
		svg.innerHTML = `<defs>
				<linearGradient id="motion-metal" x1="0" y1="0" x2="1" y2="1">${METAL}</linearGradient>
				<clipPath id="motion-c"><path d="M${m.x0} -20H400V120H${m.x0}Z"/></clipPath>
				<mask id="motion-mask" maskUnits="userSpaceOnUse" x="-60" y="-20" width="460" height="160"><g transform="${lean}">
					${line("up", stem, wide * Math.cos(Math.atan2(head[0] - foot[0], 124)))}${down("across", beside, Nw - w - 0.1, 1)}${down("last", Nw - w - 0.6, Nw + 0.3, -1)}
					${line("link", `M${Nw} ${m.yMid}H${m.x0 + 8}`, m.t + 2 * at.r + 6)}
					<g clip-path="url(#motion-c)">${line("c", half(1), 2 * r)}${line("c", half(0), 2 * r)}</g>
				</g></mask>
			</defs>
			<path data-step="edge" fill="url(#motion-metal)" stroke="url(#motion-metal)" stroke-width="${2 * e}" stroke-linejoin="round" d="${d.mark}" opacity="0"/>
			<g mask="url(#motion-mask)"><path fill="${hex.orange}" d="${d.mark}"/></g>
			<g transform="${lean}"><g transform="translate(${nut.x} ${nut.y})"><g data-step="nut" opacity="0"><path data-step="turn" fill="${hex.steel}" fill-rule="evenodd" d="${ring(0, 0, nut.snug, nut.turn)}"/></g></g></g>
			<g transform="translate(0 ${e})">${d.letters.map((letter) => `<path data-step="name" fill="${hex.steel}" opacity="0" d="${letter}"/>`).join("")}</g>`;
		const step = (name, frames, from, to, easing, delay = 0) =>
			$$(`[data-step="${name}"]`, svg).map((part, i) => part.animate(frames, { delay: from + i * delay, duration: to - from, easing, fill: "both" }));
		steps = [
			...step("up", { strokeDashoffset: [1, 0] }, 0, 340, "cubic-bezier(.5, 0, .75, .6)"),
			...step("across", { strokeDashoffset: [1, 0] }, 300, 580, "linear"),
			...step("last", { strokeDashoffset: [1, 0] }, 540, 860, "cubic-bezier(.25, .4, .3, 1)"),
			...step("link", { strokeDashoffset: [1, 0] }, 780, 920, "ease-in"),
			...step("c", { strokeDashoffset: [1, 0] }, 900, 1340, "cubic-bezier(.3, .3, .1, 1)"),
			...step("nut", { opacity: [0, 1, 1], translate: ["46px 0", "20px 0", "0 0"] }, 1180, 1480, "cubic-bezier(.3, 0, .2, 1)"),
			...step("turn", { rotate: ["-120deg", "0deg"] }, 1420, 2150, SPRING),
			...step("edge", { opacity: [0, 1] }, 1560, 2000, "ease-out"),
			...step("name", { opacity: [0, 1], translate: ["0 14px", "0 0"] }, 1500, 1900, "cubic-bezier(.2, .8, .2, 1)", 55),
		];
		for (const one of steps) one.pause();
		seek(LONG);
	};
	const seek = (time) => {
		for (const one of steps) one.currentTime = time;
	};
	const show = (time) => {
		bar.value = (time / LONG) * 100;
		bar.style.setProperty("--v", time / LONG);
		said.textContent = `${Math.round((time / LONG) * 100)}%`;
	};
	const play = (speed) => {
		const mine = ++watching;
		const start = performance.now();
		const tick = () => {
			if (mine !== watching) return;
			const time = Math.min(LONG, (performance.now() - start) * speed);
			seek(time);
			show(time);
			if (time < LONG) requestAnimationFrame(tick);
		};
		tick();
	};
	bar.addEventListener("input", () => {
		watching++;
		seek((bar.value / 100) * LONG);
	});
	onDo(el, { play: () => play(1), slow: () => play(0.25) });
	onLogo(draw);
	// Once, when it is first seen.
	new IntersectionObserver((entries, observer) => {
		if (!entries[0].isIntersecting) return;
		observer.disconnect();
		if (!calm.matches) play(1);
	}, { threshold: 0.6 }).observe(svg);
}
