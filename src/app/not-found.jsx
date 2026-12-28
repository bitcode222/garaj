import Link from "next/link";
import { SearchX } from "lucide-react";
import { EmptyState } from "@/components/ds/data";
import { WorkspacePage } from "@/components/ds/workspace";
import { Button } from "@/components/ui/button";

export default function NotFound() {
	return (
		<WorkspacePage>
			<EmptyState
				icon={SearchX}
				heading="h1"
				title="Pagina nu există"
				description="Linkul este greșit sau pagina a fost mutată."
				action={
					<div className="flex gap-2">
						<Button asChild className="max-md:hidden">
							<Link href="/search/">Caută în NC Motors</Link>
						</Button>
						<Button asChild className="md:border md:bg-card md:text-foreground md:hover:bg-accent">
							<Link href="/">Înapoi la Azi</Link>
						</Button>
					</div>
				}
			/>
		</WorkspacePage>
	);
}
