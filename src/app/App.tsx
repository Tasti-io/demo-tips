import { Footer, Hero, TopBar } from "../ui/Frame";
import { delay } from "../ui/motion";
import { HowItWorks } from "./HowItWorks";
import { LawLink } from "./Law";
import { Tool } from "./Tool";

const SOURCE = "https://github.com/Tasti-io/demo-tips";

export function App() {
  return (
    <>
      <a
        href="#tool"
        className="sr-only z-50 rounded-lg bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to the tool
      </a>
      <TopBar name="Tips" source={SOURCE} />
      <main id="top">
        <Hero
          kicker="Tips · a working demo"
          title={
            <>
              A week of tips, split <span className="text-accent-text">to the cent</span>.
            </>
          }
          lead="Four rooms, one pay week, card and cash. Anything the clock and the till leave open waits for a person to decide. Then the pool is split by a written policy, signed off room by room, exported for payroll, and explained to every person who shares in it."
        />
        <section
          id="tool"
          aria-label="The tips tool"
          className="relative z-[1] mx-auto max-w-[1180px] scroll-mt-20 px-3 sm:px-5"
        >
          <div className="card-float fade-up p-4 sm:p-7" style={delay(180)}>
            <Tool />
          </div>
        </section>
        <HowItWorks />
      </main>
      <Footer source={SOURCE}>
        <p className="mt-3 text-[13px] text-muted">
          Not legal advice. Built on British Columbia&rsquo;s Employment Standards Act <LawLink section="s.30.3" /> and{" "}
          <LawLink section="s.30.4" />.
        </p>
      </Footer>
    </>
  );
}
