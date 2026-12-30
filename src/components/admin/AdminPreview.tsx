import "@/styles/gate-wave5d.css";
import { AdminScreenView } from "@/components/admin/AdminScreens";
import { adminScreenFromFrame, type AdminFrameId } from "@/lib/admin/model";
import "@/styles/admin.css";

export function AdminPreview({ id }: { id: AdminFrameId }) {
  return <AdminScreenView screen={adminScreenFromFrame(id)} preview />;
}
