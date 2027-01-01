import type { ReactNode } from "react";
import { CheckCircleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Mark } from "../components/ui.tsx";

const button = "inline-flex h-12 items-center justify-center rounded-xl px-5 py-3 text-[16px] font-semibold";
const dark = `${button} bg-ink text-on-ink hover:bg-ink/90`;
const light = `${button} shadow-[inset_0_0_0_1px_var(--ink)] hover:bg-ink/5`;
const nav = [["/test", "Test"], ["/your-results", "Your results"], ["/agents", "Agents"]] as const;

// Each example is a real case from the Practice set.
const EXAMPLES = [
  {
    title: "Wrong merge", text: "Two Dana Kims at two companies called Apex.", fill: "bg-card shadow-[inset_0_0_0_1px_var(--line)]",
    records: [["Dana Kim", "dana@apexrobotics.example"], ["Dana Kim", "dana.kim@apexdental.example"]], answer: "Really two people",
  },
  {
    title: "Missed match", text: "Inês Duarte changed jobs, and the CRM never noticed.", fill: "bg-lilac",
    records: [["Inês Duarte", "Marketing Manager, Quillmark"], ["Ines Duarte", "VP Marketing, Tarnwell"]], answer: "Really the same person",
  },
  {
    title: "Sent to review", text: "J. Chen could be Jenny or Jason.", fill: "bg-ink text-white", onDark: true,
    records: [["J. Chen", "Brightloom"], ["Jenny Chen", "Designer, Brightloom"], ["Jason Chen", "Controller, Brightloom"]], answer: "Ask a person, don't guess",
  },
];

export function HomePage(): ReactNode {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="site min-h-dvh">
      <header className={`fixed left-1/2 z-10 flex -translate-x-1/2 items-center justify-between transition-[top,height,max-width] duration-200 ${scrolled ? "top-[15px] h-16 w-[calc(100%-24px)] max-w-[890px] rounded-full bg-(--bg) pr-2.5 pl-6 shadow-[0_8px_24px_-4px_rgb(44_0_42/.06)]" : "top-0 h-[120px] w-full max-w-full px-5 md:px-12"}`}>
        <Link to="/" className="flex flex-1 items-center gap-2 font-heading text-[18px] font-bold whitespace-nowrap"><Mark /> Match check</Link>
        <nav aria-label="Main" className="hidden gap-7 text-[13.3px] font-medium md:flex">
          {nav.map(([to, label]) => <Link key={to} to={to} className="rounded hover:text-ink-soft">{label}</Link>)}
        </nav>
        <div className="flex flex-1 justify-end"><Link to="/test" className="rounded-full bg-ink px-4 py-2.5 text-[13.3px] font-semibold whitespace-nowrap text-on-ink hover:bg-ink/90">Run the test</Link></div>
      </header>

      <main className="px-5 pt-[150px] md:px-8 md:pt-[190px]">
        <section className="mx-auto max-w-[1000px] text-center">
          <p className="mb-5 inline-block rounded-full bg-(--butter) px-3 py-1 text-[13px] font-medium">Unofficial prototype</p>
          <h1 className="text-[40px] leading-[.95] font-semibold tracking-[-.03em] [font-stretch:85%] md:text-[56px]">Who is who in your data?</h1>
          <p className="mx-auto mt-6 max-w-[640px] text-[19px] leading-[1.5] text-ink-soft">
            One wrong match and an agent emails the wrong person. This test shows how often a matcher joins two people into one, and how often it misses that two records are the same.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/test" className={dark}>Run the test</Link>
            <Link to="/agents" className={light}>Connect an agent</Link>
          </div>
        </section>

        <section className="mx-auto max-w-[1160px] pt-24 pb-20 md:pt-32">
          <h2 className="mb-10 text-center text-[38px] leading-none font-semibold tracking-[-.03em] [font-stretch:85%] md:text-[57px]">Three things a matcher can do</h2>
          <div className="grid gap-5 md:grid-cols-3">
            {EXAMPLES.map((e) => (
              <article key={e.title} className={`flex flex-col rounded-3xl p-[30px] ${e.fill}`}>
                <h3 className="text-[26px] leading-tight font-semibold tracking-[-.02em] [font-stretch:85%]">{e.title}</h3>
                <p className="mt-2 text-[16px] leading-6">{e.text}</p>
                <ul className="my-6 space-y-2">
                  {e.records.map(([name, detail]) => (
                    <li key={detail} className={`rounded-xl px-4 py-3 text-[14px] ${e.onDark ? "bg-white/10" : "bg-white/70 shadow-[inset_0_0_0_1px_var(--line)]"}`}>
                      <span className="block font-semibold">{name}</span>
                      <span className={`[overflow-wrap:anywhere] ${e.onDark ? "text-white/80" : "text-ink-soft"}`}>{detail}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-auto flex items-center gap-2 text-[15px] font-medium"><CheckCircleIcon size={20} weight="fill" aria-hidden className={e.onDark ? "text-[#68cea7]" : "text-green"} /> {e.answer}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="flex flex-col items-center gap-3 border-t border-line px-5 py-8 text-center text-[13.3px] text-ink-soft">
        <nav aria-label="Footer" className="flex gap-6 font-medium text-ink md:hidden">{nav.map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}</nav>
        <p>Unofficial prototype. Not affiliated with Pancake. Every person and company here is made up.</p>
      </footer>
    </div>
  );
}
