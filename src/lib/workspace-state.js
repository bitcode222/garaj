"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useMediaQuery, writeQuery } from "./hooks";

// Typing needs an immediate controlled value. Next follows replaceState in a transition.
// Restore from the address on mount, Back and links into another scope on this same page.
export function useListSearch(save = (q) => writeQuery({ q })) {
	const urlValue = useSearchParams().get("q") ?? "";
	const [text, setText] = useState(urlValue);
	const [last, setLast] = useState(urlValue);
	// What was typed and is not in the address yet: an older letter arriving late must not replace a newer one.
	const [sent, setSent] = useState(null);
	if (sent !== null && urlValue === sent) setSent(null);
	if (urlValue !== last) {
		setLast(urlValue);
		if (sent === null) setText(urlValue);
	}
	return [text, (q) => {
		setText(q);
		setSent(q);
		save(q);
	}];
}

/** Short-lived choices travel with this history entry. Existing phone and sheet controls stay local. */
export function useWorkspaceChoice(key, choices, fallback, enabled = true) {
	const desktop = useMediaQuery("(min-width: 768px)");
	const raw = useSearchParams().get(key);
	const [local, setLocal] = useState(fallback);
	if (!desktop || !enabled) return [local, setLocal];
	return [choices.includes(raw) ? raw : fallback, (value) => writeQuery({ [key]: value }, { [key]: fallback })];
}
