import { AdminGate } from "@/components/ds/admin-gate";

// An admin area (domain/access.js): locked behind the administrator's PIN once the shop has one.
export default function Layout({ children }) {
	return <AdminGate area="storefront">{children}</AdminGate>;
}
