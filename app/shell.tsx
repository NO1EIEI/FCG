"use client";

import { Menu, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandMark } from "../components/BrandMark";
import { LanguageToggle, useLanguage } from "./language";

export function Brand() {
  const t = useLanguage();
  return <a className="brand" href="/"><BrandMark /><span><b>FCG</b><small>{t.tagline}</small></span></a>;
}

export function AppShell({ sidebar, children }: { sidebar: React.ReactNode; children: React.ReactNode }) {
  const t = useLanguage();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  return <div className="app" data-open={open}>
    <aside className="sidebar" id="sidebar" onClick={event => {
      if ((event.target as HTMLElement).closest("a, [data-close]")) setOpen(false);
    }}>{sidebar}</aside>
    <button type="button" className="scrim" tabIndex={-1} aria-label={t.closeMenu} onClick={() => setOpen(false)} />
    <div className="frame">
      <header className="topbar">
        <button type="button" className="btn btn-ghost" aria-label={t.menu} aria-expanded={open} aria-controls="sidebar"
          onClick={() => setOpen(true)}><Menu className="icon" aria-hidden="true" /></button>
        <Brand />
      </header>
      <main className="content"><div className="page">{children}</div></main>
    </div>
  </div>;
}

export function SidebarFoot({ status, children }: { status?: React.ReactNode; children?: React.ReactNode }) {
  return <div className="sidebar-foot">
    {children}
    <div className="foot-row">{status}<LanguageToggle /></div>
  </div>;
}

export function StaticSidebar({ title, rival }: { title: string; rival: string }) {
  const t = useLanguage();
  return <>
    <Brand />
    <a className="btn btn-primary" href="/"><Plus className="icon" aria-hidden="true" />{t.newRun}</a>
    <nav className="history" aria-label={t.savedExample}>
      <h2>{t.savedExample}</h2>
      <a className="history-item" href="/demo" aria-current="page">
        <b>{title}</b><span>{t.versus(rival)}</span>
        <small><i className="dot" data-tone="ok" aria-hidden="true" /><span className="sr-only">{t.tone.ok}</span></small>
      </a>
    </nav>
    <SidebarFoot status={<span className="connection"><i className="dot" aria-hidden="true" />{t.notLive}</span>} />
  </>;
}
