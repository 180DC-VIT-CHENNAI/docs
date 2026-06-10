import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/components/auth-provider";
import { Navigation } from "@/components/navigation";
import { BackToTop } from "@/components/back-to-top";

export const metadata: Metadata = {
  title: "180DC Documentation",
  description: "Documentation platform for 180 Degrees Consulting VIT Chennai",
  icons: {
    icon: "https://180dc.org/wp-content/uploads/2023/10/cropped-180dc-logo_71590_png-32x32.png",
  },
  openGraph: {
    title: "180DC Documentation",
    description: "Documentation platform for 180 Degrees Consulting VIT Chennai",
    url: "https://docs.180dc.shop",
    siteName: "180DC Documentation",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans antialiased text-foreground selection:bg-primary selection:text-primary-foreground">
        <ThemeProvider defaultTheme="system" storageKey="180dc-docs-theme">
          <AuthProvider>
            <div className="relative flex min-h-screen flex-col">
              <Navigation />
              <main className="flex-1 pt-16">{children}</main>
              <BackToTop />
            </div>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
