"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Droplets,
  FileWarning,
  Menu,
  Moon,
  PackageCheck,
  ScanLine,
  ShieldCheck,
  Shirt,
  Sparkles,
  Sun,
  WashingMachine,
  X,
} from "lucide-react";
import LaundryDashboard from "@/components/laundry-dashboard";

const IMAGES = {
  hero: "https://images.unsplash.com/photo-1545173168-9f1947eebb7f?auto=format&fit=crop&w=1200&q=84",
  laundryRoom: "https://images.unsplash.com/photo-1517677208171-0bc6725a3e60?auto=format&fit=crop&w=1000&q=84",
};

const TRACKING_STEPS = [
  { id: "request", number: "01", label: "Request", title: "Start with one simple request.", body: "Add every item, quantity, care note, and collection window in one tidy place.", hint: "Your collection window is confirmed.", status: "Request placed", icon: ClipboardCheck, color: "mint" },
  { id: "tag", number: "02", label: "Tag", title: "Your bag gets a clear identity.", body: "A unique batch tag stays with your laundry, so everyone is looking at the same record.", hint: "Batch WD-2601 is at the laundry desk.", status: "Collected", icon: ScanLine, color: "sky" },
  { id: "track", number: "03", label: "Track", title: "See the progress without asking.", body: "Follow the batch from washing to drying to ready, with an ETA you can actually plan around.", hint: "Freshly washed and drying now.", status: "Drying", icon: WashingMachine, color: "sun" },
  { id: "return", number: "04", label: "Return", title: "Pick up when it is ready.", body: "Know when to walk to the desk and keep a paper trail if something needs attention.", hint: "Ready for pickup at 6:00 PM.", status: "Ready for pickup", icon: PackageCheck, color: "lilac" },
];

const SERVICES = [
  { eyebrow: "FOR STUDENTS", title: "One request, zero guesswork.", text: "Plan a collection, list every item, and see the next step before you make the walk downstairs.", icon: Shirt, tone: "mint" },
  { eyebrow: "FOR LAUNDRY TEAMS", title: "A calmer queue, at a glance.", text: "Keep every batch, status, and issue in one shared operations view built for a busy laundry desk.", icon: WashingMachine, tone: "sky" },
  { eyebrow: "FOR EVERY HANDOFF", title: "A proper record of what happened.", text: "Unique tags and linked reports make missing or damaged-item follow-up clear and fair.", icon: ShieldCheck, tone: "sun" },
];

const ROLE_CONTENT = {
  student: { eyebrow: "YOUR SIDE OF THE STORY", title: "A laundry dashboard that feels like a helpful note from the desk.", text: "Keep your requests, ETAs, and reports together. No more remembering which day you dropped off the bag.", bullets: ["Create itemised requests in under a minute", "See your live batch status and expected return", "Report an issue against the right batch"], badge: "Student view" },
  staff: { eyebrow: "THE DESK’S SIDE OF THE STORY", title: "A clean operating picture for every bag in the room.", text: "Move batches through the queue, keep updates attached to the right student, and close the loop on reports.", bullets: ["See every active batch in one queue", "Update stages with a single click", "Resolve missing or damaged-item reports"], badge: "Staff view" },
};

const FAQS = [
  ["Do I need an account to explore Washday?", "No. You can browse the landing page freely. Sign in when you are ready to create a collection request or view your laundry records."],
  ["How do I know when my clothes are ready?", "Your laundry batch moves through six simple stages. The dashboard shows the current stage and the expected completion time."],
  ["Can I add different clothing types to one request?", "Yes. Add as many item types and quantities as you need, plus optional care notes for the laundry team."],
  ["What happens if an item is missing or damaged?", "Open Reports & help from your dashboard and submit an issue linked to the right batch. Staff can investigate and leave updates there."],
];

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function scrollToSection(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
}

function Photo({ src, alt, className = "" }) {
  const [failed, setFailed] = useState(false);
  return <div className={`site-photo ${className}`}><div className="site-photo-fallback" aria-hidden="true"><span /><span /><span /></div>{!failed && <img src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />}</div>;
}

function Reveal({ children, className = "", delay = 0 }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
      setVisible(true);
      return undefined;
    }
    const node = ref.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.12 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [delay]);
  return <div ref={ref} data-reveal-delay={delay} className={`site-reveal ${visible ? "site-reveal-visible" : ""} ${className}`} style={{ "--reveal-delay": `${delay}ms` }}>{children}</div>;
}

function Brand() {
  return <span className="site-brand"><span className="site-brand-mark"><Droplets size={18} /></span><span>washday<span className="site-brand-dot">.</span></span></span>;
}

function WashdayLanding({ onGetStarted, onLogin, theme = "day", onThemeToggle }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeStep, setActiveStep] = useState(2);
  const [role, setRole] = useState("student");
  const [faqOpen, setFaqOpen] = useState(0);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const timer = window.setInterval(() => setActiveStep((step) => (step + 1) % TRACKING_STEPS.length), 4600);
    return () => window.clearInterval(timer);
  }, []);

  const currentStep = TRACKING_STEPS[activeStep];
  const CurrentStepIcon = currentStep.icon;
  const RoleIcon = role === "student" ? Shirt : WashingMachine;
  const auth = (handler) => () => {
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "auto" });
    handler?.();
  };
  const jump = (id) => () => {
    setMenuOpen(false);
    scrollToSection(id);
  };

  return <div className={`site-landing ${theme === "night" ? "site-night" : ""}`} id="top">
    <header className={`site-header ${scrolled ? "site-header-scrolled" : ""}`}>
      <div className="site-container site-header-inner">
        <a className="site-brand-link" href="#top" aria-label="Washday home" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" }); }}><Brand /></a>
        <nav className={`site-nav ${menuOpen ? "site-nav-open" : ""}`} id="site-navigation" aria-label="Primary navigation">
          <button type="button" onClick={jump("services")}>Why Washday</button><button type="button" onClick={jump("journey")}>How it works</button><button type="button" onClick={jump("roles")}>For teams</button><button type="button" onClick={jump("faq")}>FAQ</button><button type="button" className="site-mobile-login" onClick={auth(onLogin)}>Sign in</button>
        </nav>
        <div className="site-header-actions">
          <button type="button" className="site-theme-toggle" onClick={onThemeToggle} aria-label={`Switch to ${theme === "night" ? "light" : "night"} mode`} aria-pressed={theme === "night"}>{theme === "night" ? <Sun size={15} /> : <Moon size={15} />}<span>{theme === "night" ? "Light" : "Night"}</span></button><button type="button" className="site-signin site-hide-mobile" onClick={auth(onLogin)}>Sign in</button><button type="button" className="site-button site-button-primary site-hide-mobile" onClick={auth(onGetStarted)}>Get started <ArrowRight size={16} /></button><button type="button" className="site-menu-button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-controls="site-navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
      </div>
    </header>

    <main>
      <section className="site-hero">
        <div className="site-hero-orb site-hero-orb-one" aria-hidden="true" /><div className="site-hero-orb site-hero-orb-two" aria-hidden="true" />
        <div className="site-container site-hero-grid">
          <div className="site-hero-copy"><Reveal className="site-hero-kicker"><span className="site-status-dot" /> Laundry, but finally in sync.</Reveal><Reveal className="site-hero-title" delay={70}><h1>Laundry day, with a little more <em>certainty.</em></h1></Reveal><Reveal delay={140}><p className="site-hero-lead">Drop off your bag, follow its progress, and know when it is ready—without chasing the laundry desk.</p></Reveal><Reveal className="site-hero-buttons" delay={210}><button type="button" className="site-button site-button-primary site-button-large" onClick={auth(onGetStarted)}>Start a request <ArrowRight size={17} /></button><button type="button" className="site-button site-button-quiet site-button-large" onClick={jump("journey")}>See how it works <ChevronRight size={17} /></button></Reveal><Reveal className="site-hero-proof" delay={280}><span><Check size={14} /> Itemised requests</span><span><Check size={14} /> Live batch status</span><span><Check size={14} /> Clear return times</span></Reveal></div>
          <Reveal className="site-hero-visual" delay={120}><div className="site-hero-photo-wrap"><Photo src={IMAGES.hero} alt="Neatly folded clothes ready for pickup" className="site-hero-photo" /><div className="site-photo-label"><span className="site-status-dot" /> Fresh thinking for laundry day</div></div><div className="site-floating-card site-floating-batch"><span className="site-card-icon site-icon-mint"><BadgeCheck size={17} /></span><span><small>Batch tag</small><strong>WD-2601</strong></span><b>Active</b></div><div className="site-floating-card site-floating-eta"><span className="site-card-icon site-icon-sun"><Clock3 size={17} /></span><span><small>Expected back</small><strong>Today, 6:00 PM</strong></span></div><div className="site-hero-sticker"><Sparkles size={17} /><span>Less waiting.<br /><strong>More living.</strong></span></div></Reveal>
        </div>
        <div className="site-scroll-cue" aria-hidden="true"><span /> Scroll to explore</div>
      </section>

      <section className="site-proof-strip" aria-label="Washday at a glance"><div className="site-container site-proof-grid"><div><strong>6</strong><span>tracked stages</span></div><div><strong>1</strong><span>tag per batch</span></div><div><strong>2</strong><span>clear user roles</span></div><div className="site-proof-note"><ShieldCheck size={18} /><span><strong>Built for shared laundry rooms</strong><small>Simple enough for every handoff.</small></span></div></div></section>

      <section className="site-section site-services" id="services"><div className="site-container"><Reveal className="site-section-heading"><span className="site-eyebrow">WHY WASHDAY</span><h2>Less friction at every handoff.</h2><p>Washday keeps the small details moving, so the people using the laundry room do not have to.</p></Reveal><div className="site-service-grid">{SERVICES.map(({ eyebrow, title, text, icon: Icon, tone }, index) => <Reveal className={`site-service site-service-${tone}`} delay={index * 90} key={title}><div className="site-service-top"><span className="site-service-icon"><Icon size={21} /></span><span className="site-service-index">0{index + 1}</span></div><span className="site-service-eyebrow">{eyebrow}</span><h3>{title}</h3><p>{text}</p><button type="button" onClick={jump("journey")} className="site-inline-link">See the flow <ArrowRight size={14} /></button></Reveal>)}</div></div></section>

      <section className="site-section site-journey" id="journey"><div className="site-container"><Reveal className="site-section-heading site-heading-wide"><span className="site-eyebrow">HOW IT WORKS</span><h2>Every batch has a story. You get to see it.</h2><p>Tap through a typical laundry journey. The preview updates as the batch moves through the room.</p></Reveal><div className="site-journey-layout"><div className="site-journey-tabs" role="tablist" aria-label="Laundry journey steps">{TRACKING_STEPS.map(({ id, number, label, title, icon: Icon }, index) => <button key={id} type="button" role="tab" aria-selected={index === activeStep} className={`site-journey-tab ${index === activeStep ? "site-journey-tab-active" : ""}`} onClick={() => setActiveStep(index)}><span className="site-journey-number">{number}</span><span className="site-journey-tab-icon"><Icon size={18} /></span><span><strong>{label}</strong><small>{title}</small></span><ChevronRight size={16} /></button>)}</div><div className="site-tracking-card" aria-live="polite"><div className="site-tracking-card-top"><div><span className="site-card-kicker">YOUR BATCH</span><strong>WD-2601</strong></div><span className="site-status-pill"><i />{currentStep.status}</span></div><div className="site-tracking-progress"><div className="site-tracking-progress-line"><span style={{ width: `${((activeStep + 1) / TRACKING_STEPS.length) * 100}%` }} /></div>{TRACKING_STEPS.map((item, index) => <span key={item.id} className={`site-progress-step ${index <= activeStep ? "is-done" : ""} ${index === activeStep ? "is-current" : ""}`}><i /><small>{item.label}</small></span>)}</div><div className="site-tracking-body"><div><span className={`site-large-icon site-large-icon-${currentStep.color}`}><CurrentStepIcon size={23} /></span><span className="site-card-kicker">NEXT UPDATE</span><h3>{currentStep.title}</h3><p>{currentStep.body}</p></div><Photo src={IMAGES.laundryRoom} alt="Modern laundry room with washing machines" className="site-tracking-photo" /></div><div className="site-tracking-footer"><span><i className="site-status-dot" />{currentStep.hint}</span><span className="site-tracking-items"><Shirt size={14} /> 7 items</span></div></div></div></div></section>

      <section className="site-section site-roles" id="roles"><div className="site-container site-roles-grid"><Reveal className="site-role-copy"><span className="site-eyebrow">ONE SPACE, TWO PERSPECTIVES</span><h2>Useful for the person dropping off, and the person running the room.</h2><p>{ROLE_CONTENT[role].text}</p><div className="site-role-switcher" role="tablist" aria-label="Choose a Washday perspective"><button type="button" className={role === "student" ? "is-active" : ""} onClick={() => setRole("student")}><Shirt size={16} /> Student</button><button type="button" className={role === "staff" ? "is-active" : ""} onClick={() => setRole("staff")}><WashingMachine size={16} /> Laundry team</button></div><ul className="site-role-list">{ROLE_CONTENT[role].bullets.map((item) => <li key={item}><span><Check size={14} /></span>{item}</li>)}</ul></Reveal><Reveal className="site-role-mockup" delay={120}><div className="site-mockup-top"><span><i /> {ROLE_CONTENT[role].badge}</span><span className="site-mockup-dots">•••</span></div><div className="site-mockup-heading"><div><span className="site-card-kicker">{ROLE_CONTENT[role].eyebrow}</span><h3>{role === "student" ? "Your laundry, sorted" : "Operations overview"}</h3></div><span className="site-mockup-avatar"><RoleIcon size={16} /></span></div><div className="site-mockup-stats"><span><small>{role === "student" ? "Active batches" : "In progress"}</small><strong>{role === "student" ? "02" : "18"}</strong></span><span><small>{role === "student" ? "Ready today" : "Ready for pickup"}</small><strong>{role === "student" ? "01" : "07"}</strong></span></div><div className="site-mockup-list"><div><span className="site-mockup-icon site-icon-mint"><Shirt size={16} /></span><span><strong>{role === "student" ? "Weekly wash" : "WD-2601 · Room 204"}</strong><small>{role === "student" ? "7 items · drying now" : "Drying · updated just now"}</small></span><em>Active</em></div><div><span className="site-mockup-icon site-icon-sun"><PackageCheck size={16} /></span><span><strong>{role === "student" ? "Bed linen" : "WD-2598 · Room 118"}</strong><small>{role === "student" ? "Ready for pickup" : "Ready · 6:00 PM"}</small></span><em className="site-mockup-ready">Ready</em></div></div><div className="site-mockup-bottom"><span><ShieldCheck size={14} /> Tagged and traceable</span><ArrowRight size={15} /></div></Reveal></div></section>

      <section className="site-section site-faq" id="faq"><div className="site-container site-faq-grid"><Reveal className="site-faq-intro"><span className="site-eyebrow">GOOD TO KNOW</span><h2>Questions, answered.</h2><p>Everything important before your next laundry day.</p><div className="site-faq-callout"><FileWarning size={18} /><span><strong>Something not quite right?</strong><small>Reports stay linked to the batch that matters.</small></span></div></Reveal><Reveal className="site-faq-list" delay={100}>{FAQS.map(([question, answer], index) => <div className={`site-faq-item ${faqOpen === index ? "is-open" : ""}`} key={question}><button type="button" aria-expanded={faqOpen === index} onClick={() => setFaqOpen(faqOpen === index ? -1 : index)}><span>{question}</span><ChevronDown size={18} /></button>{faqOpen === index && <p>{answer}</p>}</div>)}</Reveal></div></section>

      <section className="site-cta"><div className="site-container"><Reveal className="site-cta-card"><div><span className="site-eyebrow site-eyebrow-light">READY WHEN YOU ARE</span><h2>Make laundry day one less thing to think about.</h2><p>Start with a clearer request and keep every update in one place.</p></div><div className="site-cta-actions"><button type="button" className="site-button site-button-light site-button-large" onClick={auth(onGetStarted)}>Get started <ArrowRight size={17} /></button><button type="button" className="site-button site-button-outline-light site-button-large" onClick={auth(onLogin)}>Sign in</button></div></Reveal></div></section>
    </main>

    <footer className="site-footer"><div className="site-container site-footer-inner"><Brand /><span>Hostel laundry, without the guesswork.</span><div><button type="button" onClick={jump("services")}>Why Washday</button><button type="button" onClick={jump("faq")}>FAQ</button></div></div></footer>
  </div>;
}

export default function Home() {
  return <LaundryDashboard landing={WashdayLanding} />;
}
