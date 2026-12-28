import { useMediaQuery } from "@/lib/hooks";

export function useChoiceKeys() {
	const desktop = useMediaQuery("(min-width: 768px)");
	return desktop ? moveChoice : undefined;
}

// One Tab stop per single-choice control. Keep focus and selection in sync, including in scrolling tab lists.
function moveChoice(event) {
	if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
	if (event.currentTarget.role === "tablist" && (event.key === "ArrowUp" || event.key === "ArrowDown")) return;
	const items = [...event.currentTarget.querySelectorAll("button:not(:disabled)")];
	const current = items.indexOf(event.target);
	if (current === -1) return;
	const next = {
		ArrowRight: current + 1,
		ArrowLeft: current - 1,
		ArrowDown: current + 1,
		ArrowUp: current - 1,
		Home: 0,
		End: items.length - 1,
	}[event.key];
	if (next === undefined) return;
	event.preventDefault();
	const button = items[(next + items.length) % items.length];
	button.focus();
	if (button !== event.target) button.click();
}
