import { apiFetch } from "@/lib/api-client";
import Link from "next/link";
import { ArrowLeft, ChevronRight, FileText } from "lucide-react";
import type { DocProject, DocPage } from "@/types";

async function getProject(slug: string): Promise<{ project: DocProject; pages: DocPage[] } | null> {
  try {
    const data = await apiFetch(`/api/docs/public/projects/${slug}`);
    if (data.success) {
      return { project: data.project, pages: data.pages || [] };
    }
    return null;
  } catch {
    return null;
  }
}

export default async function ProjectPage({ params }: { params: Promise<{ projectSlug: string }> }) {
  const { projectSlug } = await params;
  const result = await getProject(projectSlug);

  if (!result) {
    return (
      <div className="container max-w-5xl mx-auto px-4 py-16 text-center">
        <h1 className="text-3xl font-bold mb-4">Project Not Found</h1>
        <p className="text-muted-foreground mb-6">This project may not exist or isn&apos;t public yet.</p>
        <Link href="/docs" className="text-primary hover:text-primary/80 font-medium">
          Browse all docs
        </Link>
      </div>
    );
  }

  const { project, pages } = result;

  return (
    <main className="container max-w-5xl mx-auto px-4 py-16">
      <Link
        href="/docs"
        className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-primary transition-colors mb-8"
      >
        <ArrowLeft className="w-4 h-4 mr-2" />
        All Projects
      </Link>

      <div className="mb-12">
        <h1 className="text-4xl font-black tracking-tight mb-4 text-gradient">
          {project.title}
        </h1>
        <p className="text-xl text-muted-foreground max-w-2xl">
          {project.description}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {pages.map((page) => (
          <Link
            key={page.id}
            href={`/docs/${projectSlug}/${page.slug}`}
            className="group flex items-start gap-4 rounded-xl border border-border/40 bg-background/60 p-6 shadow-sm transition-all hover:bg-muted/50 hover:shadow-md hover:border-primary/30"
          >
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform text-primary">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-lg group-hover:text-primary transition-colors mb-1">
                {page.title}
              </h3>
              <p className="text-sm text-muted-foreground line-clamp-2">
                {page.description}
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors shrink-0 mt-1" />
          </Link>
        ))}
      </div>
    </main>
  );
}
