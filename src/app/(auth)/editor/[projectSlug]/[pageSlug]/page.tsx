"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Eye, Pencil, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MDXContent } from "@/components/mdx-components";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/components/auth-provider";

export default function EditDocPage({ params }: { params: Promise<{ projectSlug: string; pageSlug: string }> }) {
  const { user, hasAccess } = useAuth();
  const router = useRouter();
  const [content, setContent] = useState("");
  const [originalContent, setOriginalContent] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<"markdown" | "preview">("markdown");

  const loadDoc = useCallback(async () => {
    const { projectSlug, pageSlug } = await params;
    try {
      const data = await apiFetch(`/api/docs/projects/${projectSlug}/pages/${pageSlug}`);
      if (data.success) {
        setContent(data.page.content);
        setOriginalContent(data.page.content);
        setTitle(data.page.title);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load document");
    }
    setLoading(false);
  }, [params]);

  useEffect(() => {
    loadDoc();
  }, [loadDoc]);

  if (!user || !hasAccess(10)) {
    return (
      <div className="container max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="text-3xl font-bold mb-4">Access Denied</h1>
        <p className="text-muted-foreground mb-6">You need member access to edit documentation.</p>
        <Link href="/docs" className="text-primary hover:text-primary/80 font-medium">Browse docs</Link>
      </div>
    );
  }

  const handleSave = async () => {
    const { projectSlug, pageSlug } = await params;
    setSaving(true);
    setError("");
    try {
      await apiFetch(`/api/docs/projects/${projectSlug}/pages/${pageSlug}`, {
        method: "PUT",
        body: JSON.stringify({ content }),
      });
      setOriginalContent(content);
    } catch (err: any) {
      setError(err.message || "Failed to save");
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="container max-w-6xl mx-auto px-4 py-16 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="container max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Link
            href={`/docs`}
            className="text-sm text-muted-foreground hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="text-xl font-bold">{title}</h1>
          <span className="text-xs text-muted-foreground">
            {content !== originalContent ? "Unsaved changes" : "Saved"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex border border-border rounded-lg overflow-hidden mr-4">
            <button
              onClick={() => setMode("markdown")}
              className={`px-3 py-1.5 text-sm font-medium transition-colors ${
                mode === "markdown" ? "bg-primary text-primary-foreground" : "hover:bg-muted/50"
              }`}
            >
              <Pencil className="w-3.5 h-3.5 mr-1 inline" />
              Markdown
            </button>
            <button
              onClick={() => setMode("preview")}
              className={`px-3 py-1.5 text-sm font-medium transition-colors ${
                mode === "preview" ? "bg-primary text-primary-foreground" : "hover:bg-muted/50"
              }`}
            >
              <Eye className="w-3.5 h-3.5 mr-1 inline" />
              Preview
            </button>
          </div>
          <Button
            onClick={handleSave}
            disabled={saving || content === originalContent}
            size="sm"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Save className="w-4 h-4 mr-1" />}
            Save
          </Button>
        </div>
      </div>

      {error && <p className="text-sm text-destructive mb-4">{error}</p>}

      {mode === "markdown" ? (
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-full min-h-[70vh] bg-background border border-border rounded-xl p-6 font-mono text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary"
          spellCheck={false}
        />
      ) : (
        <Card className="min-h-[70vh]">
          <CardContent className="p-8">
            <MDXContent source={content} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
