"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth-provider";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";

export default function AdminRolesPage() {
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
    <main className="container max-w-5xl mx-auto px-4 py-12">
      <Link href="/admin" className="inline-flex items-center text-sm text-muted-foreground hover:text-primary mb-8">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to Admin
      </Link>
      <h1 className="text-3xl font-bold mb-8">Role Management</h1>
      <Card>
        <CardContent className="p-8 text-center text-muted-foreground">
          <p>Role management UI will be built here. This will allow board members to elevate member access levels for specific documentation projects.</p>
        </CardContent>
      </Card>
    </main>
  );
}
