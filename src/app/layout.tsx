import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Quiet Place — A Journal of Faith & Reflection",
  description: "A personal journal for sermons, SOP studies, Bible study and reflection."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
