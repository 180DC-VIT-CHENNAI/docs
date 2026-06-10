import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import matter from "gray-matter";

const DOCS_DIR = path.join(process.cwd(), "src/content/docs");

function getDocPage(projectSlug: string, pageSlug: string) {
  const dirPath = path.join(DOCS_DIR, projectSlug);
  if (!fs.existsSync(dirPath)) return null;

  // Try exact page file first
  let pagePath = path.join(dirPath, `${pageSlug}.md`);
  let isIndex = false;

  if (!fs.existsSync(pagePath)) {
    // Try index.md inside a subdirectory
    pagePath = path.join(dirPath, pageSlug, "index.md");
    if (fs.existsSync(pagePath)) {
      isIndex = true;
    } else {
      return null;
    }
  }

  const pageRaw = fs.readFileSync(pagePath, "utf-8");
  const { data: pageData, content } = matter(pageRaw);

  // Get project info
  const indexPath = path.join(dirPath, "index.md");
  let projectData: any = {};
  if (fs.existsSync(indexPath)) {
    const indexRaw = fs.readFileSync(indexPath, "utf-8");
    const { data } = matter(indexRaw);
    projectData = data;
  }

  // Get all pages for sidebar
  const allPageFiles = fs.readdirSync(dirPath).filter(f => f.endsWith(".md") && f !== "index.md");
  const allPages = allPageFiles.map(f => {
    const pRaw = fs.readFileSync(path.join(dirPath, f), "utf-8");
    const { data: pData } = matter(pRaw);
    return {
      id: `${projectSlug}/${f.replace(/\.md$/, "")}`,
      slug: f.replace(/\.md$/, ""),
      projectId: projectSlug,
      title: pData.title || f.replace(/\.md$/, ""),
      description: pData.description || "",
      content: "",
      pageOrder: pData.pageOrder ?? 99,
      createdBy: "system",
      createdAt: pData.date || new Date().toISOString(),
      updatedAt: pData.date || new Date().toISOString(),
      isPublished: true,
    };
  }).sort((a: any, b: any) => (a.pageOrder ?? 99) - (b.pageOrder ?? 99));

  return {
    project: {
      id: projectSlug,
      slug: projectSlug,
      title: projectData.title || projectSlug,
      description: projectData.description || "",
      icon: projectData.icon || "BookOpen",
      departmentId: null,
      createdBy: "system",
      createdAt: projectData.date || new Date().toISOString(),
      updatedAt: projectData.date || new Date().toISOString(),
      isPublished: true,
      isPublic: true,
      pageCount: allPages.length + 1,
    },
    page: {
      id: `${projectSlug}/${pageSlug}`,
      slug: pageSlug,
      projectId: projectSlug,
      title: pageData.title || pageSlug,
      description: pageData.description || "",
      content,
      pageOrder: pageData.pageOrder ?? 99,
      createdBy: "system",
      createdAt: pageData.date || new Date().toISOString(),
      updatedAt: pageData.date || new Date().toISOString(),
      isPublished: true,
    },
    allPages,
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string; pageSlug: string }> }
) {
  const { slug, pageSlug } = await params;
  const result = getDocPage(slug, pageSlug);

  if (!result) {
    return NextResponse.json({ success: false, error: "Page not found" }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    project: result.project,
    page: result.page,
    allPages: result.allPages,
  });
}
