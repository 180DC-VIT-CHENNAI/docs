import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import matter from "gray-matter";

const DOCS_DIR = path.join(process.cwd(), "src/content/docs");

function getAllProjects() {
  if (!fs.existsSync(DOCS_DIR)) return [];

  const entries = fs.readdirSync(DOCS_DIR, { withFileTypes: true });
  const projects: any[] = [];

  for (const entry of entries) {
    if (entry.isDirectory()) {
      const dirPath = path.join(DOCS_DIR, entry.name);
      const indexPath = path.join(dirPath, "index.md");
      if (fs.existsSync(indexPath)) {
        const raw = fs.readFileSync(indexPath, "utf-8");
        const { data } = matter(raw);
        const pages = fs.readdirSync(dirPath).filter(f => f.endsWith(".md") && f !== "index.md");
        projects.push({
          id: entry.name,
          slug: entry.name,
          title: data.title || entry.name,
          description: data.description || "",
          icon: data.icon || "BookOpen",
          departmentId: null,
          createdBy: "system",
          createdAt: data.date || new Date().toISOString(),
          updatedAt: data.date || new Date().toISOString(),
          isPublished: true,
          isPublic: true,
          pageCount: pages.length + 1,
        });
      }
    } else if (entry.name.endsWith(".md") && entry.name !== "index.md") {
      const filePath = path.join(DOCS_DIR, entry.name);
      const raw = fs.readFileSync(filePath, "utf-8");
      const { data } = matter(raw);
      const slug = entry.name.replace(/\.md$/, "");
      projects.push({
        id: slug,
        slug,
        title: data.title || slug,
        description: data.description || "",
        icon: data.icon || "FileText",
        departmentId: null,
        createdBy: "system",
        createdAt: data.date || new Date().toISOString(),
        updatedAt: data.date || new Date().toISOString(),
        isPublished: true,
        isPublic: true,
        pageCount: 1,
      });
    }
  }

  return projects.sort((a: any, b: any) => {
    const orderA = (a as any).projectOrder ?? 99;
    const orderB = (b as any).projectOrder ?? 99;
    return orderA - orderB;
  });
}

export async function GET() {
  const projects = getAllProjects();
  return NextResponse.json({ projects });
}
