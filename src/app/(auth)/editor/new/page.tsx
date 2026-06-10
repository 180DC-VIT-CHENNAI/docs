"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/components/auth-provider";

export default function NewDocPage() {
  const { user, hasAccess } = useAuth();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectSlug, setProjectSlug] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!user || !hasAccess(10)) {
    return (
      <div className="container max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="text-3xl font-bold mb-4">Access Denied</h1>
        <p className="text-muted-foreground mb-6">You need member access to create documentation.</p>
        <Link href="/docs" className="text-primary hover:text-primary/80 font-medium">
          Browse docs
        </Link>
      </div>
    );
  }

  const generateSlug = (text: string) => {
    return text
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .trim();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !projectSlug.trim()) return;
    setLoading(true);
    setError("");
    try {
      const pageSlug = generateSlug(title);
      await apiFetch(`/api/docs/projects/${projectSlug.trim()}/pages`, {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          slug: pageSlug,
          description: description.trim(),
          content: `# ${title.trim()}\n\nStart writing your documentation here.`,
        }),
      });
      router.push(`/docs/${projectSlug.trim()}/${pageSlug}`);
    } catch (err: any) {
      setError(err.message || "Failed to create document");
    }
    setLoading(false);
  };

  return (
    <div className="container max-w-3xl mx-auto px-4 py-12">
      <Link
        href="/docs"
        className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-primary transition-colors mb-8"
      >
        <ArrowLeft className="w-4 h-4 mr-2" />
        Back to Docs
      </Link>

      <h1 className="text-3xl font-bold mb-8">Create New Document</h1>

      <Card>
        <CardContent className="p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Project Slug</label>
              <Input
                placeholder="e.g. new-member-guide"
                value={projectSlug}
                onChange={(e) => setProjectSlug(e.target.value)}
                required
                className="font-mono"
              />
              <p className="text-xs text-muted-foreground mt-1">
                The project this doc belongs to. Use an existing slug or create a new one.
              </p>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Title</label>
              <Input
                placeholder="e.g. Getting Started with 180DC"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Description</label>
              <Textarea
                placeholder="Brief description of this document..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end">
              <Button type="submit" disabled={loading}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Create Document
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
