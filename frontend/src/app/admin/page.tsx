import type { Metadata } from "next";
import AdminDashboard from "@/components/screens/AdminDashboard";

export const metadata: Metadata = {
  title: "Admin Dashboard | BackdoorCity",
  description:
    "Review and approve community spot edit/delete requests and user messages for BackdoorCity.",
};

export default function AdminPage() {
  return <AdminDashboard />;
}
