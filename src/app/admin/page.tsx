import { AdminDashboard } from "@/components/admin/AdminDashboard";

export const metadata = {
  title: "Coordinator dashboard | Janki Ghat Seva",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return <AdminDashboard />;
}
