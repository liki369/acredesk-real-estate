import DashboardLayout from "@/components/DashboardLayout";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Member Portal | AcreDesk",
  robots: {
    index: false,
    follow: false,
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DashboardLayout>{children}</DashboardLayout>;
}
