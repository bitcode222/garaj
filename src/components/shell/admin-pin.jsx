"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Initials } from "@/components/ds/data";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ADMIN_AREAS, PIN_LENGTH } from "@/domain/access";
import { closeAdminRequest, useAccess, useAdminRequest } from "@/lib/access";
import { cn } from "@/lib/utils";

// The one PIN dialog (src/lib/access.js): from the account menu when an administrator is picked, and from any locked
// area's "Intră ca administrator". Five wrong PINs in a row wait 30 seconds.

const TRIES = 5;
const WAIT_MS = 30_000;

export function AdminPinDialog() {
	const request = useAdminRequest();
	return <Dialog open={Boolean(request)} onOpenChange={(open) => !open && closeAdminRequest()}>{request && <PinForm key={request.at} request={request} />}</Dialog>;
}

function PinForm({ request }) {
	const { admins, signIn } = useAccess();
	const [who, setWho] = useState(() => admins.find((a) => a.id === request.memberId)?.id ?? (admins.length === 1 ? admins[0].id : null));
	const [pin, setPin] = useState("");
	const [error, setError] = useState("");
	const [wrong, setWrong] = useState(0);
	const [waitUntil, setWaitUntil] = useState(0);
	const member = admins.find((a) => a.id === who);

	const submit = async (event) => {
		event.preventDefault();
		if (!member) return setError("Alege administratorul.");
		if (Date.now() < waitUntil) return setError("Prea multe încercări. Așteaptă puțin.");
		if (await signIn(member, pin)) return closeAdminRequest();
		const tries = wrong + 1;
		setWrong(tries);
		setPin("");
		if (tries >= TRIES) {
			setWaitUntil(Date.now() + WAIT_MS);
			setWrong(0);
			setError("PIN greșit de prea multe ori. Mai încearcă peste 30 de secunde.");
		} else setError("PIN greșit.");
	};

	return (
		<DialogContent className="sm:max-w-sm">
			<div className="flex items-center gap-2.5">
				<ShieldCheck className="size-5 text-muted-foreground" aria-hidden />
				<DialogTitle>Intră ca administrator</DialogTitle>
			</div>
			<DialogDescription>{request.area ? `${ADMIN_AREAS[request.area]}: doar pentru administrator.` : "Scrie PIN-ul ca să continui."}</DialogDescription>
			<form onSubmit={submit} className="grid gap-4">
				{admins.length > 1 && (
					<div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Administrator">
						{admins.map((a) => (
							<button
								key={a.id}
								type="button"
								role="radio"
								aria-checked={a.id === who}
								onClick={() => {
									setWho(a.id);
									setError("");
								}}
								className={cn("flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm", a.id === who && "border-foreground bg-muted")}
							>
								<Initials name={a.name} tone={a.color} size="sm" /> {a.name}
							</button>
						))}
					</div>
				)}
				{admins.length === 1 && member && (
					<p className="flex items-center gap-2 text-sm">
						<Initials name={member.name} tone={member.color} size="sm" /> {member.name}
					</p>
				)}
				<Input
					autoFocus
					type="password"
					inputMode="numeric"
					autoComplete="off"
					aria-label="PIN"
					placeholder="PIN"
					maxLength={PIN_LENGTH.max}
					value={pin}
					onChange={(e) => {
						setPin(e.target.value.replace(/\D/g, ""));
						setError("");
					}}
					className="text-center text-lg tracking-[0.5em]"
				/>
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				)}
				<div className="flex justify-end gap-2">
					<Button type="button" variant="outline" onClick={closeAdminRequest}>
						Renunță
					</Button>
					<Button type="submit" disabled={pin.length < PIN_LENGTH.min}>
						Intră
					</Button>
				</div>
			</form>
		</DialogContent>
	);
}
