import { apiFetch } from "@/lib/api-client";
import { notFound } from "next/navigation";
import { MDXContent } from "@/components/mdx-components";
import { TableOfContents } from "@/components/toc";
import { Feedback } from "@/components/feedback";
import { format, parseISO } from "date-fns";
import Link from "next/link";
import { ArrowLeft, BookOpen, Clock, ChevronRight, FileText, FolderOpen, Calendar, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";
import type { DocProject, DocPage } from "@/types";

interface PageParams {
  projectSlug: string;
  pageSlug: string;
}

async function getDocPage(projectSlug: string, pageSlug: string): Promise<{ project: DocProject; page: DocPage; allPages: DocPage[] } | null> {
  try {
    const data = await apiFetch(`/api/docs/public/projects/${projectSlug}/pages/${pageSlug}`);
    if (data.success) {
      return { project: data.project, page: data.page, allPages: data.allPages || [] };
    }
    return null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<PageParams> }): Promise<Metadata> {
  const { projectSlug, pageSlug } = await params;
  const result = await getDocPage(projectSlug, pageSlug);
  if (!result) return {};
  return {
    title: `${result.page.title} | 180DC Docs`,
    description: result.page.description,
    openGraph: { title: result.page.title, description: result.page.description },
  };
}

export default async function DocPageView({ params }: { params: Promise<PageParams> }) {
  const { projectSlug, pageSlug } = await params;
  const result = await getDocPage(projectSlug, pageSlug);

  if (!result) {
    notFound();
  }

  const { project, page, allPages } = result;

  return (
    <div className="container max-w-[1400px] mx-auto px-4 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Left Sidebar */}
        <aside className="w-full lg:w-64 flex-shrink-0 order-2 lg:order-1 mt-8 lg:mt-0">
          <div className="sticky top-24 space-y-6">
            <Link
              href="/docs"
              className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              All docs
            </Link>

            <nav className="glassmorphism rounded-xl p-5 space-y-5">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2 flex items-center">
                  <FolderOpen className="w-4 h-4 mr-1.5" />
                  {project.title}
                </h3>
                <p className="text-sm text-muted-foreground/70 leading-relaxed">
                  {project.description}
                </p>
                <div className="flex items-center text-xs text-muted-foreground/60 mt-2">
                  <Clock className="w-3 h-3 mr-1" />
                  {format(parseISO(project.updatedAt), "MMM d, yyyy")}
                </div>
              </div>

              <div className="border-t border-border/30 pt-3">
                <h4 className="text-xs font-semibold text-muted-foreground mb-1 px-3">
                  Pages
                </h4>
                <ul className="space-y-0.5">
                  {allPages.map((p) => {
                    const isActive = p.slug === pageSlug;
                    return (
                      <li key={p.id}>
                        <Link
                          href={`/docs/${projectSlug}/${p.slug}`}
                          className={cn(
                            "flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-colors",
                            isActive
                              ? "bg-primary/10 text-primary font-medium"
                              : "text-muted-foreground/80 hover:text-foreground hover:bg-muted/40"
                          )}
                        >
                          <FileText className="w-4 h-4 flex-shrink-0" />
                          <span className="truncate">{p.title}</span>
                          {isActive && <ChevronRight className="w-3.5 h-3.5 ml-auto flex-shrink-0" />}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </nav>
          </div>
        </aside>

        {/* Center Content */}
        <main className="flex-1 min-w-0 order-1 lg:order-2 max-w-3xl mx-auto w-full">
          <article className="prose prose-invert prose-lg max-w-none prose-headings:font-bold prose-headings:scroll-m-24 prose-a:text-primary hover:prose-a:text-primary/80 pb-24">
            <div className="mb-10 not-prose border-b border-border/50 pb-6">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3">
                <Link href="/docs" className="hover:text-primary transition-colors font-medium">
                  Docs
                </Link>
                <ChevronRight className="w-3 h-3" />
                <Link href={`/docs/${project.slug}`} className="hover:text-primary transition-colors font-medium">
                  {project.title}
                </Link>
                {allPages.length > 1 && (
                  <>
                    <ChevronRight className="w-3 h-3" />
                    <span className="text-foreground">{page.title}</span>
                  </>
                )}
              </div>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-gradient">
                    {page.title}
                  </h1>
                  <p className="text-base text-muted-foreground mt-2">{page.description}</p>
                </div>
                <Link
                  href={`/editor/${projectSlug}/${pageSlug}`}
                  className="shrink-0 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors border border-border rounded-lg px-3 py-1.5 hover:bg-muted/50"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </Link>
              </div>
              <div className="flex items-center gap-4 text-xs text-muted-foreground mt-3">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  Last updated: {format(parseISO(page.updatedAt), "MMMM d, yyyy")}
                </span>
              </div>
            </div>

            <MDXContent source={page.content} />
            <Feedback />
          </article>
        </main>

        {/* Right Sidebar: TOC */}
        <aside className="hidden xl:block w-56 flex-shrink-0 order-3">
          <div className="sticky top-24">
            <div className="glassmorphism rounded-xl p-4">
              <TableOfContents markdown={page.content} />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
