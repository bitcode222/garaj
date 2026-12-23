// Which operation (labor line) of a job a part was used for. A part line keeps it as `operationId`: the id of a labor
// line of the same job, null for "no operation" (chosen), or nothing when nobody said. With a single operation there is
// nothing to choose: its parts are the ones nobody placed. Only jobs use it; it is not part of what is billed.

/** The operations a part can belong to: the job's labor lines the client did not refuse. */
export const operationLines = (lines) => (lines ?? []).filter((l) => l.kind === "labor" && !l.refused);

/** The operation of a part line, or null. An operation that was deleted or refused no longer counts. */
export function partOperation(part, lines) {
	if (part.operationId === null) return null;
	const operations = operationLines(lines);
	return operations.find((l) => l.id === part.operationId) ?? (operations.length === 1 ? operations[0] : null);
}

/** Four spark plugs are four parts; five litres of oil are one. */
const COUNTED = ["buc", "set"];
const pieceCount = (line) => (COUNTED.includes(line.unit ?? "buc") ? Math.max(1, Math.round(Number(line.qty) || 0)) : 1);

/** A job's operations, each with how many parts it has, and how many parts have no operation. Refused lines are left out. */
export function partsByOperation(lines) {
	const operations = operationLines(lines).map((line) => ({ line, parts: 0 }));
	let loose = 0;
	for (const part of lines ?? []) {
		if (part.kind !== "part" || part.refused) continue;
		const owner = partOperation(part, lines);
		if (owner) operations.find((o) => o.line === owner).parts += pieceCount(part);
		else loose += pieceCount(part);
	}
	return { operations, loose };
}
