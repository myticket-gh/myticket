import { RouteBehavior } from "@/components/account/RouteBehavior";
import "@/styles/gate-wave5d.css";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RouteBehavior fallback="/account/settings" />
      {children}
    </>
  );
}
