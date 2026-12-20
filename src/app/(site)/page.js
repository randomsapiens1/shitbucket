import LandingCta from "./LandingCta";

export const metadata = {
  title: { absolute: "ShitBucket | Dump it" },
  description: "Dump your unfinished thoughts, shower ideas, and browser tabs. ShitBucket is the place for things that don't have a home yet.",
};

const STEPS = [
  { n: "01", title: "Dump it",   desc: "Tasks, links, half-baked ideas. The bucket doesn't judge." },
  { n: "02", title: "Let it sit", desc: "Add thoughts, tasks and links over time, as the idea grows." },
  { n: "03", title: "Find it",   desc: "Search, filter by tag, sort. Future-you knows where to look." },
  { n: "04", title: "Or forget it", desc: "Set an expiry. If it hasn't grown legs by then, it's gone." },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "ShitBucket",
  operatingSystem: "Web",
  applicationCategory: "ProductivityApplication",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  description: "A minimalist place to dump your ideas, let them sit, and find what actually matters.",
  screenshot: "https://shitbucket.io/screenshot_1.jpeg",
};

export default function LandingPage() {
  return (
    <main
      className="min-h-screen bg-[#FFFFFF] text-[#0A0A0A] flex flex-col"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <header className="max-w-5xl w-full mx-auto px-6 py-5 flex items-center gap-3">
        <img src="/logo-shitBucket-day.png" alt="" className="w-9 h-9 object-contain" />
        <span className="font-semibold text-lg tracking-tight">ShitBucket</span>
        <div className="flex-1" />
        <LandingCta compact />
      </header>

      <section className="max-w-5xl w-full mx-auto px-6 pt-10 pb-14 sm:pt-20 sm:pb-20 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-black/40 mb-5">
          A bucket for loose thoughts
        </p>
        <h1 className="font-semibold uppercase tracking-tighter leading-[0.88] text-[clamp(44px,10vw,104px)]">
          Dump it.<br />
          <span className="text-[#FF6A00]">Sort it later.</span>
        </h1>
        <p className="mt-7 max-w-xl text-base sm:text-lg font-medium leading-relaxed text-black/65">
          Unfinished thoughts, shower ideas, links, to-dos, shopping lists. Throw them in before
          they&apos;re gone. No mandatory structure, no system to learn.
        </p>
        <div className="mt-9">
          <LandingCta />
        </div>
      </section>

      <section className="border-t border-black/10 bg-white">
        <ol className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <li key={s.n} className="px-6 py-7 border-b sm:border-b-0 lg:border-r last:border-r-0 border-black/10">
              <span className="text-[11px] font-semibold tracking-[0.2em] text-[#FF6A00]">{s.n}</span>
              <h2 className="mt-2 font-semibold uppercase text-lg tracking-tight">{s.title}</h2>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-black/60">{s.desc}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="border-t border-black/10">
        <div className="max-w-5xl mx-auto px-6 py-5 flex flex-wrap gap-x-6 gap-y-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-black/40">
          <span>Free. Works in your browser. Installable as an app.</span>
          <div className="flex-1" />
          <a href="/about" className="hover:text-black">About</a>
          <a href="https://github.com/randomsapiens1" className="hover:text-black">GitHub</a>
          <a href="mailto:rajkumaryhere@gmail.com" className="hover:text-black">Contact</a>
        </div>
      </footer>
    </main>
  );
}
