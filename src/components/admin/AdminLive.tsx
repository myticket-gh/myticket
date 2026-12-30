import "@/styles/gate-wave5d.css";
import { AdminScreenView } from "@/components/admin/AdminScreens";
import type { AdminScreen } from "@/lib/admin/model";
import "@/styles/admin.css";

export function AdminLive({ screen }: { screen: AdminScreen }) {
  return <AdminScreenView screen={screen} preview={false} />;
}
