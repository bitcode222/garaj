import { BrandingPage } from "@/features/branding/branding-page";
import { Guide } from "@/features/branding/guide";

export const metadata = {
	title: "Branding",
	description: "Logo, culori, litere și materiale de campanie NC Motors.",
};

export default function Page() {
	return (
		<BrandingPage>
			<Guide />
		</BrandingPage>
	);
}
