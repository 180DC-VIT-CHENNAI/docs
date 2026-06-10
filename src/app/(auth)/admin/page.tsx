"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent } from "@/components/ui/card";
import { Shield, Users, FileText, Settings } from "lucide-react";

export default function AdminPage() {
  const { user, hasAccess } = useAuth();

  if (!user || !hasAccess(100)) {
    return (
      <div className="container max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="text-3xl font-bold mb-4">Access Denied</h1>
        <p className="text-muted-foreground mb-6">Board-level access required.</p>
        <Link href="/docs" className="text-primary hover:text-primary/80 font-medium">Browse docs</Link>
      </div>
    );
  }

  return (
    <main className="container max-w-5xl mx-auto px-4 py-16">
      <h1 className="text-4xl font-black tracking-tight mb-2 text-gradient">Admin Panel</h1>
      <p className="text-muted-foreground mb-12">Manage documentation settings, roles, and projects.</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {[
          { title: "Role Management", description: "Elevate member access levels for specific projects.", icon: Shield, href: "/admin/roles" },
          { title: "User Directory", description: "View all users and their current access levels.", icon: Users, href: "/admin/users" },
          { title: "Project Management", description: "Create, edit, and manage documentation projects.", icon: FileText, href: "/admin/projects" },
          { title: "Settings", description: "Configure documentation platform settings.", icon: Settings, href: "/admin/settings" },
        ].map((item) => (
          <Link key={item.title} href={item.href}>
            <Card className="h-full group hover:-translate-y-1 transition-all duration-300 hover:shadow-lg hover:border-primary/30">
              <CardContent className="p-8">
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform text-primary">
                  <item.icon className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold mb-3 group-hover:text-primary transition-colors">
                  {item.title}
                </h3>
                <p className="text-muted-foreground">{item.description}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </main>
  );
}
