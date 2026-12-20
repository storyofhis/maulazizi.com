import Link from "next/link";
import { Mail, Download } from "lucide-react";
import { GitHubIcon, LinkedInIcon, WhatsAppIcon } from "@/components/icons/social-icons";
import AboutHero from "@/components/about/about-hero";
import { getAllPosts } from "@/lib/blog-data";
import AboutExperience from "@/components/about/about-experience";
import AboutValues from "@/components/about/about-values";
import AboutTechStack from "@/components/about/about-tech-stack";
import { GlassCard, CardArrow } from "@/components/atoms/glass-card";
import { GlassButton } from "@/components/liquid-glass/glass-button";


const educations = [
  {
    institution: "Institut Teknologi Sepuluh Nopember (ITS)",
    degree: "Bachelor of Computer Science",
    period: "2020 – 2024",
    description:
      "Focused on software engineering, algorithms, and system design. Graduated with honors and completed a thesis on scalable system applications.",
  },
  // {
  //   institution: "Apple Developer Academy @ BINUS, Tangerang",
  //   degree: "Apple Certified Product Engineer",
  //   period: "March 2026 – Present",
  //   description:
  //     "Intensive program covering iOS development, Swift, UI/UX design, and app deployment. Currently building a capstone social networking app for local communities.",
  // },
];

const experiences = [
  {
    title: "iOS Product Engineer",
    company: "Apple Developer Academy @ BINUS, Tangerang",
    period: "Mar 2026 – Present",
    desc: "Shifted focus from backend systems to product engineering on Apple platforms, building iOS apps from concept to App Store. Deep dive into Swift, SwiftUI, and Apple's Human Interface Guidelines.",
    technologies: ["Swift", "SwiftUI", "Xcode", "Foundation Models", "UIKit"],
    highlights: [
      "Building a capstone social networking app for local communities on iOS",
      "Studying Apple Foundation Models framework for on-device AI integration",
      "Practicing full product cycle: ideation, design system, implementation, and user testing",
      "Applying HIG principles and Apple design language across all projects",
    ],
  },
  {
    title: "Software Engineer",
    company: "Bayarind Artha Internusa",
    period: "Oct 2024 – Feb 2026",
    desc: "Specialized in backend development including payment gateway integration and microservices. Developed SNAP-standard payment services using Go, NATS, and PostgreSQL.",
    technologies: ["Go", "NATS", "PostgreSQL", "Redis", "gRPC", "ElasticSearch"],
    highlights: [
      "Built payment gateway integrated with Faspay using SNAP API standardization",
      "Created messaging listener system to track transactions via NATS + ElasticSearch",
      "Maintained authentication service with gRPC-based encrypted communication",
      "Migrated payment integration codebase from PHP to Go",
    ],
  },
  {
    title: "Frontend Software Engineer",
    company: "Dinas Pendidikan Kota Surabaya",
    period: "Jan 2022 – Jul 2023",
    desc: "Built modern web applications with a focus on performance using React, Next.js, TypeScript, and Redux.",
    technologies: ["React", "Next.js", "TypeScript", "Redux"],
    highlights: [
      "Developed responsive web applications across multiple projects",
      "Managed design systems and resolved frontend bugs",
      "Collaborated with design and backend teams on large-scale software",
    ],
  },
  {
    title: "Backend Engineer Intern",
    company: "Lingotalk",
    period: "Oct 2022 – Dec 2022",
    desc: "Focused on backend development and system design for high-performance applications using Node.js and FaunaDB.",
    technologies: ["Node.js", "TypeScript", "FaunaDB", "Docker"],
    highlights: [
      "Built gamification service APIs and deployment tooling",
      "Designed scalable microservices architecture",
      "Diagnosed and resolved backend bugs to optimize code efficiency",
    ],
  },
];

// const milestones = [
//   { tag: "Foundation", period: "2020 – 2024" },
//   { tag: "Frontend", period: "2022 – 2023" },
//   { tag: "Backend", period: "2022 – Now" },
//   { tag: "Product, AI, DevOps, Design", period: "Now" },
// ];

export default function AboutPage() {
  const retrospectivePosts = getAllPosts().filter((p) =>
    p.tags.includes("Retrospective")
  );

  return (
    <div className="min-h-screen">
      <div aria-hidden="true" className="page-ambient pointer-events-none fixed inset-0 -z-10" />
      <main className="max-w-[1120px] mx-auto px-6 pt-16 pb-32">
        <AboutHero />

        <AboutValues />

        <AboutTechStack />

        {/* Notes / Retrospectives */}
        {retrospectivePosts.length > 0 && (
          <section id="retro" className="mb-16 md:mb-32">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16">
              <div className="lg:col-span-4">
                <p className="font-mono text-[1.375rem] font-semibold uppercase tracking-wide text-ink-primary dark:text-ink-inverse">
                  Retro
                </p>
              </div>
              <div className="lg:col-span-8 space-y-4">
                {retrospectivePosts.map((post) => {
                  const year = post.date.split(" ").at(-1) ?? post.date.slice(-4);
                  return (
                    <Link key={post.slug} href={`/about/${post.slug}`} className="group block">
                      <GlassCard className="flex items-start gap-6 p-6">
                        <div className="hidden sm:flex flex-col justify-center min-w-[52px]">
                          <span className="font-display text-display-lg font-black tracking-tighter text-border-default dark:text-border-strong group-hover:text-accent dark:group-hover:text-accent-dark transition-colors duration-150 leading-none">
                            {year}
                          </span>
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="font-mono text-mono-sm text-ink-tertiary mb-2">
                            {post.readTime}
                          </div>
                          <h3 className="font-display text-display-sm leading-snug tracking-tight text-ink-primary dark:text-ink-inverse group-hover:text-accent dark:group-hover:text-accent-dark transition-colors duration-150 mb-1.5">
                            {post.title}
                          </h3>
                          <p className="text-body-sm text-ink-secondary dark:text-ink-tertiary leading-relaxed line-clamp-2">
                            {post.description}
                          </p>
                        </div>

                        <CardArrow />
                      </GlassCard>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        <div className="pb-4 md:pb-8">
          <AboutExperience experiences={experiences} educations={educations} />
        </div>

        {/* Contact */}
        <section>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16">
            <div className="lg:col-span-4">
              <p className="font-mono text-[1.375rem] font-semibold uppercase tracking-wide text-ink-primary dark:text-ink-inverse">
                Contact
              </p>
            </div>
            <GlassCard className="lg:col-span-8 p-8 md:p-12">
              <h2 className="relative font-display text-display-lg leading-[1.15] tracking-tight text-ink-primary dark:text-ink-inverse mb-10 text-balance">
                Let&apos;s build something{" "}
                <span className="text-accent dark:text-accent-dark italic">worth building</span>.
              </h2>

              <div className="relative flex flex-wrap gap-3 mb-12">
                <GlassButton material="tinted" className="bg-accent text-ink-inverse" icon={<Mail size={15} />} iconPosition="start" asChild>
                  <a href="mailto:azizi.maula@gmail.com">Get in touch</a>
                </GlassButton>
                <GlassButton icon={<WhatsAppIcon size={15} />} iconPosition="start" asChild>
                  <a
                    href="https://wa.me/6287829718757?text=Hi%20Maula%2C%20I%20saw%20your%20portfolio%20and%20would%20like%20to%20chat."
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Chat on WhatsApp
                  </a>
                </GlassButton>
                <GlassButton icon={<Download size={15} />} iconPosition="start" asChild>
                  <a href="/CV%20Maula%20Azizi.pdf" download="CV Maula Azizi.pdf">
                    Download CV
                  </a>
                </GlassButton>
              </div>

              <div className="relative flex items-center gap-8">
                <Link
                  href="/"
                  className="font-mono text-mono-sm text-ink-secondary dark:text-ink-tertiary hover:text-ink-primary dark:hover:text-ink-inverse transition-colors duration-150"
                >
                  Home
                </Link>
                <Link
                  href="/blog"
                  className="font-mono text-mono-sm text-ink-secondary dark:text-ink-tertiary hover:text-ink-primary dark:hover:text-ink-inverse transition-colors duration-150"
                >
                  Writing
                </Link>
                <div className="h-4 w-px bg-black/10 dark:bg-white/12" />
                <a
                  href="https://github.com/storyofhis"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="GitHub"
                  className="text-ink-secondary dark:text-ink-tertiary hover:text-ink-primary dark:hover:text-ink-inverse transition-colors duration-150"
                >
                  <GitHubIcon size={16} />
                </a>
                <a
                  href="https://linkedin.com/in/mauladev"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn"
                  className="text-ink-secondary dark:text-ink-tertiary hover:text-ink-primary dark:hover:text-ink-inverse transition-colors duration-150"
                >
                  <LinkedInIcon size={16} />
                </a>
              </div>
            </GlassCard>
          </div>
        </section>
      </main>
    </div>
  );
}
