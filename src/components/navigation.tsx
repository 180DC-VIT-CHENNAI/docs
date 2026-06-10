"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, BookOpen, LogIn, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Search } from "@/components/search";
import { useAuth } from "@/components/auth-provider";
import { cn } from "@/lib/utils";

const publicLinks: { href: string; label: string; minPower?: number }[] = [
  { href: "/docs", label: "Docs" },
];

const authLinks: { href: string; label: string; minPower?: number }[] = [
  { href: "/docs", label: "Docs" },
  { href: "/editor/new", label: "New Doc", minPower: 10 },
  { href: "/admin", label: "Admin", minPower: 100 },
];

export function Navigation() {
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const pathname = usePathname();
  const { user, logout, hasAccess } = useAuth();

  const navLinks = user ? authLinks : publicLinks;

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  return (
    <header
      className={cn(
        "fixed top-0 w-full z-50 transition-all duration-300",
        isScrolled
          ? "bg-background/80 backdrop-blur-md border-b border-border shadow-sm"
          : "bg-transparent"
      )}
    >
      <nav className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link
            href="/"
            className="group flex items-center space-x-2 font-bold text-xl text-foreground hover:text-primary transition-all duration-300 rounded-lg px-2 py-1 shrink-0"
          >
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center group-hover:rotate-12 transition-transform duration-300">
              <BookOpen className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="hidden sm:block">180DC Docs</span>
            <span className="sm:hidden">DC</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-0.5">
            {navLinks
              .filter((link) => !link.minPower || hasAccess(link.minPower))
              .map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "relative px-2 lg:px-3 py-2 text-sm font-medium rounded-lg transition-all duration-300 hover:bg-muted/50 focus-ring whitespace-nowrap",
                    pathname === link.href
                      ? "text-primary bg-primary/10"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {link.label}
                  {pathname === link.href && (
                    <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2 w-1 h-1 bg-primary rounded-full"></div>
                  )}
                </Link>
              ))}
            <div className="flex items-center gap-1 shrink-0 ml-2 pl-2 border-l border-border">
              <Search />
              <ThemeToggle />
              {user ? (
                <Button variant="ghost" size="sm" onClick={logout} className="gap-1.5">
                  <LogOut className="h-4 w-4" />
                  <span className="hidden lg:inline">Sign Out</span>
                </Button>
              ) : (
                <Link href="/login">
                  <Button variant="ghost" size="sm" className="gap-1.5">
                    <LogIn className="h-4 w-4" />
                    <span className="hidden lg:inline">Sign In</span>
                  </Button>
                </Link>
              )}
            </div>
          </div>

          {/* Mobile menu button */}
          <div className="md:hidden flex items-center space-x-2">
            <ThemeToggle />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsOpen(!isOpen)}
              className="focus-ring"
            >
              <div className="relative w-5 h-5">
                <Menu
                  className={cn(
                    "absolute inset-0 transition-all duration-300",
                    isOpen ? "rotate-180 opacity-0" : "rotate-0 opacity-100"
                  )}
                />
                <X
                  className={cn(
                    "absolute inset-0 transition-all duration-300",
                    isOpen ? "rotate-0 opacity-100" : "-rotate-180 opacity-0"
                  )}
                />
              </div>
            </Button>
          </div>
        </div>

        {/* Mobile Navigation */}
        <div className={cn(
          "md:hidden transition-all duration-300 overflow-hidden",
          isOpen
            ? "max-h-[32rem] opacity-100 pb-4"
            : "max-h-0 opacity-0"
        )}>
          <div className="glass rounded-xl border border-border mt-2 p-2 space-y-1">
            {navLinks
              .filter((link) => !link.minPower || hasAccess(link.minPower))
              .map((link, index) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "block px-4 py-3 text-base font-medium rounded-lg transition-all duration-300 hover:bg-muted/50 focus-ring",
                    pathname === link.href
                      ? "text-primary bg-primary/10"
                      : "text-foreground",
                    isOpen && "animate-fade-in"
                  )}
                  style={{
                    animationDelay: `${index * 50}ms`,
                  }}
                >
                  {link.label}
                </Link>
              ))}
            {user ? (
              <button
                onClick={logout}
                className="block w-full text-left px-4 py-3 text-base font-medium rounded-lg transition-all duration-300 hover:bg-muted/50 text-foreground"
              >
                Sign Out
              </button>
            ) : (
              <Link
                href="/login"
                className={cn(
                  "block px-4 py-3 text-base font-medium rounded-lg transition-all duration-300 hover:bg-muted/50 text-foreground",
                  isOpen && "animate-fade-in"
                )}
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </nav>
    </header>
  );
}
