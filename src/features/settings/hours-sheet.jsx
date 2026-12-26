"use client";

import { CalendarOff, CalendarPlus, Copy, Trash2 } from "lucide-react";
import { useState } from "react";
import { AdminGate } from "@/components/ds/admin-gate";
import { StatusDot } from "@/components/ds/blocks";
import { Banner } from "@/components/ds/data";
import { Field } from "@/components/ds/inputs";
import { Sheet } from "@/components/ds/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { dayOfInstant } from "@/domain/dates";
import { bookingsOutside, datesProblem, keepSpecial, missingHolidays, sortSpecial, timesProblem, weekRows, weekdayOf, withWeek } from "@/domain/shop-hours";
import { STATE } from "@/lib/colors";
import { fmtDate, fmtHours, fmtTime, plural } from "@/lib/format";
import { updateSettings } from "@/lib/store/actions";
import { useCollection, useSettings, useToday } from "@/lib/store/hooks";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

export const WEEKDAY = ["Duminică", "Luni", "Marți", "Miercuri", "Joi", "Vineri", "Sâmbătă"];
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const dates = ({ from, to }) => (from === to ? fmtDate(from, "EEE, d MMMM yyyy") : `${fmtDate(from, from.slice(0, 7) === to.slice(0, 7) ? "d" : from.slice(0, 4) === to.slice(0, 4) ? "d MMMM" : "d MMMM yyyy")} – ${fmtDate(to, "d MMMM yyyy")}`);

/** Two times side by side; `label` says whose, for a screen reader. */
function Times({ label, value, onChange, disabled, wrong }) {
	return (
		<div className="flex items-center gap-1.5">
			<Input type="time" aria-label={`${label}, deschidere`} className="w-[6.6rem]" disabled={disabled} aria-invalid={wrong || undefined} value={value.open} onChange={(e) => onChange({ open: e.target.value })} />
			<span aria-hidden className="text-muted-foreground">–</span>
			<Input type="time" aria-label={`${label}, închidere`} className="w-[6.6rem]" disabled={disabled} aria-invalid={wrong || undefined} value={value.close} onChange={(e) => onChange({ close: e.target.value })} />
		</div>
	);
}

/** The week: each day with its own hours, or closed. */
function Week({ rows, setRows, today }) {
	const set = (day, patch) => setRows(rows.map((row) => (row.day === day ? { ...row, ...patch } : row)));
	const first = rows.find((row) => row.on);
	const same = !first || rows.every((row) => !row.on || (row.open === first.open && row.close === first.close));
	const total = rows.reduce((sum, row) => sum + (row.on && !timesProblem(row) ? minutes(row.close) - minutes(row.open) : 0), 0);
	return (
		<section className="grid gap-3" aria-labelledby="hours-week">
			<div className="flex min-h-9 items-center justify-between gap-3">
				<h3 id="hours-week" className="text-base font-semibold">
					Săptămâna <span className="ml-1 text-sm font-normal text-muted-foreground tabular-nums">{fmtHours(total / 60)}</span>
				</h3>
				{!same && (
					<Button type="button" variant="ghost" size="sm" onClick={() => setRows(rows.map((row) => ({ ...row, open: first.open, close: first.close })))}>
						<Copy /> {first.open}–{first.close} în toate zilele
					</Button>
				)}
			</div>
			<ul className="divide-y rounded-xl border">
				{rows.map((row) => {
					const name = WEEKDAY[row.day];
					const problem = row.on ? timesProblem(row) : null;
					return (
						<li key={row.day} className="px-3.5 py-2">
							<div className="flex min-h-9 items-center gap-3">
								<Switch checked={row.on} onCheckedChange={(on) => set(row.day, { on })} aria-label={`${name}: deschis`} />
								<span className={cn("flex-1 text-sm font-medium", !row.on && "text-muted-foreground")}>
									{name}
									{today && weekdayOf(today) === row.day && <span className="ml-2 text-xs font-normal text-muted-foreground">azi</span>}
								</span>
								{row.on ? <Times label={name} value={row} onChange={(patch) => set(row.day, patch)} wrong={Boolean(problem)} /> : <span className="text-sm text-muted-foreground">Închis</span>}
							</div>
							{problem && (
								<p role="alert" className="pb-1 text-right text-xs text-destructive">
									{problem}
								</p>
							)}
						</li>
					);
				})}
			</ul>
		</section>
	);
}

/** A new special day: one date or several, closed or with its own hours. */
function NewSpecial({ today, usual, onAdd }) {
	const blank = { from: today, to: "", name: "", closed: true, open: usual.open, close: usual.close };
	const [form, setForm] = useState(blank);
	const [tried, setTried] = useState(false);
	const set = (patch) => setForm((f) => ({ ...f, ...patch }));
	const to = form.to || form.from;
	const problem = datesProblem({ from: form.from, to }) ?? (form.closed ? null : timesProblem(form));
	const add = () => {
		if (problem) return setTried(true);
		onAdd({ from: form.from, to, name: form.name.trim(), ...(!form.closed && { open: form.open, close: form.close }) });
		setForm(blank);
		setTried(false);
	};
	return (
		<div className="grid gap-3 rounded-xl border p-3.5">
			<div className="grid grid-cols-2 gap-3">
				<Field label="Din">{(id) => <Input id={id} type="date" min={today} value={form.from} onChange={(e) => set({ from: e.target.value })} />}</Field>
				<Field label="Până în (opțional)">{(id) => <Input id={id} type="date" min={form.from || today} value={form.to} onChange={(e) => set({ to: e.target.value })} />}</Field>
			</div>
			<Field label="Motiv (opțional)">{(id) => <Input id={id} value={form.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} placeholder="ex. Concediu" />}</Field>
			<div className="flex min-h-9 items-center justify-between gap-3">
				<label className="flex items-center gap-2.5 text-sm font-medium">
					<Switch checked={form.closed} onCheckedChange={(closed) => set({ closed })} /> Închis
				</label>
				{!form.closed && <Times label="Ziua specială" value={form} onChange={set} />}
			</div>
			{tried && problem && (
				<p role="alert" className="text-sm text-destructive">
					{problem}
				</p>
			)}
			<Button type="button" variant="outline" onClick={add}>
				<CalendarPlus /> Adaugă ziua
			</Button>
		</div>
	);
}

/** The dates with their own hours: days off, a holiday, a shorter day. */
function Special({ special, setSpecial, today, usual }) {
	const ahead = special.filter(({ to }) => to >= today);
	const holidays = missingHolidays(special, today);
	return (
		<section className="grid gap-3" aria-labelledby="hours-special">
			<div className="flex min-h-9 items-center justify-between gap-3">
				<h3 id="hours-special" className="text-base font-semibold">
					Zile speciale
				</h3>
				{holidays.length > 0 && (
					<Button type="button" variant="ghost" size="sm" onClick={() => setSpecial(sortSpecial([...special, ...holidays]))}>
						<CalendarOff /> Adaugă sărbătorile legale
					</Button>
				)}
			</div>
			<NewSpecial today={today} usual={usual} onAdd={(item) => setSpecial(sortSpecial([...special.filter((other) => other.from !== item.from || other.to !== item.to), item]))} />
			{ahead.length > 0 && (
				<ul className="divide-y rounded-xl border">
					{ahead.map((item) => (
						<li key={`${item.from}|${item.to}`} className="flex items-center gap-3 py-2 pr-2 pl-3.5">
							<span className="min-w-0 flex-1">
								<span className="block truncate text-sm font-medium">{item.name || dates(item)}</span>
								{item.name && <span className="block text-xs text-muted-foreground">{dates(item)}</span>}
							</span>
							<StatusDot color={item.open ? STATE.ok : STATE.late} className="tabular-nums">
								{item.open ? `${item.open}–${item.close}` : "Închis"}
							</StatusDot>
							<Button type="button" variant="ghost" size="icon" aria-label={`Șterge ${item.name || dates(item)}`} onClick={() => setSpecial(special.filter((other) => other !== item))}>
								<Trash2 />
							</Button>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

function HoursForm({ hours, today, onDone }) {
	const [rows, setRows] = useState(() => weekRows(hours));
	const [special, setSpecial] = useState(() => hours.special ?? []);
	const appointments = useCollection("appointments");
	const [now] = useState(() => new Date().toISOString());
	const next = { ...withWeek(hours, rows), special: keepSpecial(special, today) };
	const wrong = rows.some((row) => row.on && timesProblem(row));
	// Only what this change leaves out: a booking already outside the hours is the calendar's to warn about.
	const list = Object.values(appointments);
	const before = new Set(bookingsOutside(list, { now, hours }).map(({ id }) => id));
	const outside = wrong ? [] : bookingsOutside(list, { now, hours: next }).filter(({ id }) => !before.has(id));
	const save = (event) => {
		event.preventDefault();
		if (wrong) return;
		updateSettings({ hours: next });
		toast.success("Programul a fost salvat.");
		onDone();
	};
	return (
		<form id="hours-form" onSubmit={save} className="grid gap-8">
			<Week rows={rows} setRows={setRows} today={today} />
			<Special special={special} setSpecial={setSpecial} today={today} usual={next} />
			{outside.length > 0 && (
				<Banner tone="amber" title={`${plural(outside.length, "programare rămâne", "programări rămân", "de programări rămân")} în afara programului`}>
					{outside
						.slice(0, 4)
						.map((a) => `${fmtDate(dayOfInstant(a.start), "EEE, d MMM")} ${fmtTime(a.start)}`)
						.join(" · ")}
					{outside.length > 4 && ` și încă ${outside.length - 4}`}. Nu se mută singure: le găsești în Agendă.
				</Banner>
			)}
		</form>
	);
}

/** The whole schedule (owner, 26 Dec 2026): today, the week day by day, special days and the legal holidays. */
export default function HoursSheet({ open, onOpenChange }) {
	const { hours } = useSettings();
	const today = useToday();
	const close = () => onOpenChange(false);
	return (
		<Sheet
			open={open}
			onOpenChange={onOpenChange}
			title="Program"
			description={today ? `Azi, ${fmtDate(today, "EEEE, d MMMM yyyy")}` : undefined}
			footer={
				<>
					<Button variant="outline" className="max-md:h-11" onClick={close}>
						Renunță
					</Button>
					<Button type="submit" form="hours-form" className="max-md:h-11">
						Salvează
					</Button>
				</>
			}
		>
			<AdminGate area="settings">{today && <HoursForm hours={hours} today={today} onDone={close} />}</AdminGate>
		</Sheet>
	);
}
