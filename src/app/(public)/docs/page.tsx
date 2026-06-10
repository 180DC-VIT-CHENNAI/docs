import { apiFetch } from "@/lib/api-client";
import Link from "next/link";
import { ArrowRight, BookOpen, FileText } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { DocProject } from "@/types";

async function getPublicProjects(): Promise<DocProject[]> {
  try {
    const data = await apiFetch("/api/docs/public/projects");
    return data.projects || [];
  } catch {
    return [];
  }
}

export default async function DocsIndex() {
  const projects = await getPublicProjects();

  return (
    <main className="container max-w-7xl mx-auto px-4 py-16">
      <div className="mb-16 text-center">
        <h1 className="text-4xl sm:text-6xl font-black tracking-tight mb-6 text-gradient">
          Documentation Hub
        </h1>
        <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
          Explore comprehensive guides, references, and manuals for 180DC projects.
        </p>
      </div>

      {projects.length === 0 ? (
        <div className="text-center py-20">
          <BookOpen className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
          <h3 className="text-xl font-semibold mb-2">No Documentation Yet</h3>
          <p className="text-muted-foreground mb-6">
            Public documentation will appear here once published by admins.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-primary/80 transition-colors"
          >
            Sign in to create docs
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {projects.map((project) => (
            <Link key={project.slug} href={`/docs/${project.slug}`}>
              <Card className="h-full group hover:-translate-y-2 transition-all duration-300 hover:shadow-primary/20 hover:border-primary/50 cursor-pointer overflow-hidden relative">
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-3xl group-hover:bg-primary/20 transition-all"></div>
                <CardContent className="p-8 flex flex-col h-full relative z-10">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform text-primary">
                    <BookOpen className="w-6 h-6" />
                  </div>
                  <h3 className="text-2xl font-bold mb-3 group-hover:text-primary transition-colors">
                    {project.title}
                  </h3>
                  <p className="text-muted-foreground mb-4 flex-grow">
                    {project.description}
                  </p>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
                    <FileText className="w-4 h-4" />
                    <span>{project.pageCount ?? project.pages?.length ?? 0} {(project.pageCount ?? project.pages?.length ?? 0) === 1 ? "page" : "pages"}</span>
                  </div>
                  <div className="flex items-center text-sm font-semibold text-primary mt-auto">
                    View Documentation
                    <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
