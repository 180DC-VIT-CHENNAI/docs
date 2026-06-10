import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import matter from "gray-matter";

const DOCS_DIR = path.join(process.cwd(), "src/content/docs");

function getProject(slug: string) {
  const dirPath = path.join(DOCS_DIR, slug);
  if (!fs.existsSync(dirPath)) return null;

  const indexPath = path.join(dirPath, "index.md");
  if (!fs.existsSync(indexPath)) return null;

  const raw = fs.readFileSync(indexPath, "utf-8");
  const { data, content } = matter(raw);

  const pageFiles = fs.readdirSync(dirPath).filter(f => f.endsWith(".md") && f !== "index.md");
  const pages = pageFiles.map(f => {
    const pageRaw = fs.readFileSync(path.join(dirPath, f), "utf-8");
    const { data: pageData } = matter(pageRaw);
    return {
      id: `${slug}/${f.replace(/\.md$/, "")}`,
      slug: f.replace(/\.md$/, ""),
      projectId: slug,
      title: pageData.title || f.replace(/\.md$/, ""),
      description: pageData.description || "",
      content: "",
      pageOrder: pageData.pageOrder ?? 99,
      createdBy: "system",
      createdAt: pageData.date || data.date || new Date().toISOString(),
      updatedAt: pageData.date || data.date || new Date().toISOString(),
      isPublished: true,
    };
  }).sort((a: any, b: any) => (a.pageOrder ?? 99) - (b.pageOrder ?? 99));

  return {
    project: {
      id: slug,
      slug,
      title: data.title || slug,
      description: data.description || "",
      icon: data.icon || "BookOpen",
      departmentId: null,
      createdBy: "system",
      createdAt: data.date || new Date().toISOString(),
      updatedAt: data.date || new Date().toISOString(),
      isPublished: true,
      isPublic: true,
      pageCount: pages.length + 1,
    },
    pages,
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const result = getProject(slug);

  if (!result) {
    return NextResponse.json({ success: false, error: "Project not found" }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    project: result.project,
    pages: result.pages,
  });
}
