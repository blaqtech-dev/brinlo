import { createClient } from "@/lib/supabase/server";
import { connection } from "next/server";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  FileText,
  GraduationCap,
  Layers3,
  Lightbulb,
  Menu,
  MessageCircle,
  Play,
  Sparkles,
  Target,
  Upload,
  Zap,
} from "lucide-react";
import { Suspense } from "react";

const features = [
  {
    icon: FileText,
    title: "PDF to learning materials",
    description:
      "Transform lengthy lecture notes into organised chapters, summaries, definitions and key concepts.",
    href: "/library",
    color: "bg-indigo-50 text-indigo-700",
  },
  {
    icon: BrainCircuit,
    title: "AI Tutor",
    description:
      "Ask questions about your learning materials and get simple, personalised explanations.",
    href: "/library",
    color: "bg-violet-50 text-violet-700",
  },
  {
    icon: BookOpen,
    title: "AI Notes",
    description:
      "Upload handwritten or typed notes, understand difficult topics and create useful study summaries.",
    href: "/notes",
    color: "bg-emerald-50 text-emerald-700",
  },
  {
    icon: Layers3,
    title: "Smart flashcards",
    description:
      "Practise important concepts with interactive flashcards and improve your recall.",
    href: "/flashcards",
    color: "bg-blue-50 text-blue-700",
  },
  {
    icon: Target,
    title: "Interactive quizzes",
    description:
      "Test your knowledge, get instant feedback and track your learning progress.",
    href: "/quizzes",
    color: "bg-purple-50 text-purple-700",
  },
  {
    icon: GraduationCap,
    title: "Game Arena",
    description:
      "Challenge other students, answer questions and compete for a place on the leaderboard.",
    href: "/game-arena",
    color: "bg-amber-50 text-amber-700",
  },
];

const steps = [
  {
    number: "01",
    title: "Upload your PDF",
    description:
      "Upload your lecture notes, textbooks or academic materials.",
    icon: Upload,
  },
  {
    number: "02",
    title: "Let BRINLO organise it",
    description:
      "Our AI transforms your document into structured learning materials.",
    icon: Sparkles,
  },
  {
    number: "03",
    title: "Learn and practise",
    description:
      "Explore explanations, flashcards and quizzes at your own pace.",
    icon: GraduationCap,
  },
];

async function HomeContent() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isLoggedIn = !!user;

  
  return (
    <main className="min-h-screen overflow-hidden bg-[#FAFAFC] pt-[76px] text-[#17172B]">
     
   {/* Navigation */}

<header className="fixed inset-x-0 top-0 z-50 w-full border-b border-slate-200/70 bg-white/95 backdrop-blur-xl">
  <div className="mx-auto flex h-[76px] w-full max-w-7xl items-center justify-between px-5 sm:px-8">

    {/* Logo */}
    <Link href="/" className="flex shrink-0 items-center gap-2.5">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#302B85] text-xl font-bold text-white shadow-lg shadow-indigo-200">
        B<span className="text-violet-300">.</span>
      </div>
      <span className="text-2xl font-extrabold tracking-tight text-[#25215F]">
        BRINLO
      </span>
    </Link>

    {/* Desktop navigation */}
    <nav className="hidden items-center gap-9 text-sm font-medium text-slate-600 md:flex">
      <a href="#features" className="transition hover:text-indigo-700">
        Features
      </a>
      <a href="#how-it-works" className="transition hover:text-indigo-700">
        How it works
      </a>
      <a href="#why-brinlo" className="transition hover:text-indigo-700">
        Why BRINLO
      </a>
    </nav>

    {/* Desktop account actions */}
    <div className="hidden shrink-0 items-center gap-3 md:flex">
      {isLoggedIn ? (
        <>
          <Link
            href="/library"
            className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            My learning space
          </Link>
          <Link
            href="/dashboard"
            className="rounded-xl bg-[#302B85] px-5 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-200 transition hover:-translate-y-0.5 hover:bg-[#25216D]"
          >
            Dashboard
          </Link>
        </>
      ) : (
        <>
          <Link
            href="/login"
            className="rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 transition hover:text-indigo-700"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="rounded-xl bg-[#302B85] px-5 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-200 transition hover:-translate-y-0.5 hover:bg-[#25216D]"
          >
            Get started →
          </Link>
        </>
      )}
    </div>

    {/* Mobile navigation */}
    <details className="group relative md:hidden">
      <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-xl border border-slate-200 text-slate-700">
        <Menu size={21} />
      </summary>

      <div className="absolute right-0 top-12 z-50 w-60 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
        <a href="#features" className="block rounded-lg px-3 py-3 text-sm text-slate-600 hover:bg-indigo-50">
          Features
        </a>
        <a href="#how-it-works" className="block rounded-lg px-3 py-3 text-sm text-slate-600 hover:bg-indigo-50">
          How it works
        </a>
        <a href="#why-brinlo" className="block rounded-lg px-3 py-3 text-sm text-slate-600 hover:bg-indigo-50">
          Why BRINLO
        </a>

        <div className="my-2 border-t border-slate-100" />

        {isLoggedIn ? (
          <>
            <Link href="/library" className="block rounded-lg px-3 py-3 text-sm font-medium text-slate-700 hover:bg-indigo-50">
              My learning space
            </Link>
            <Link href="/dashboard" className="block rounded-lg bg-[#302B85] px-3 py-3 text-center text-sm font-semibold text-white hover:bg-[#25216D]">
              Dashboard
            </Link>
          </>
        ) : (
          <>
            <Link href="/login" className="block rounded-lg px-3 py-3 text-sm font-medium text-slate-700 hover:bg-indigo-50">
              Log in
            </Link>
            <Link href="/signup" className="block rounded-lg bg-[#302B85] px-3 py-3 text-center text-sm font-semibold text-white hover:bg-[#25216D]">
              Get started →
            </Link>
          </>
        )}
      </div>
    </details>

  </div>
</header>


      {/* Hero */}
      <section className="relative px-5 pb-20 pt-20 sm:px-8 sm:pt-28">
        <div className="absolute left-1/2 top-10 -z-0 h-[450px] w-[650px] -translate-x-1/2 rounded-full bg-violet-100/50 blur-[110px]" />

        <div className="relative z-10 mx-auto max-w-7xl">
          <div className="grid items-center gap-16 lg:grid-cols-2">
            <div>
              <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white px-4 py-2 text-xs font-semibold text-indigo-800 shadow-sm">
                <Sparkles size={15} className="text-violet-600" />
                A smarter way to learn
                <ArrowUpRight size={14} />
              </div>

              <h1 className="max-w-2xl text-5xl font-extrabold leading-[1.12] tracking-tight text-[#191844] sm:text-6xl lg:text-[68px]">
                Don't just study.
                <span className="mt-2 block text-[#6354D9]">
                  Understand more.
                </span>
              </h1>

              <p className="mt-7 max-w-xl text-base leading-8 text-slate-600 sm:text-lg">
                Turn your lecture notes and PDF documents into summaries,
                flashcards, quizzes and personalised AI explanations.
                Everything you need to study smarter, in one place.
              </p>

              <div className="mt-9 flex flex-col gap-4 sm:flex-row">
                <Link
               href={isLoggedIn ? "/dashboard" : "/signup"}
                  className="inline-flex items-center justify-center gap-3 rounded-xl bg-[#302B85] px-7 py-4 font-semibold text-white shadow-xl shadow-indigo-200 transition hover:-translate-y-1 hover:bg-[#25216D]"
                >
                {isLoggedIn ? "Go to your dashboard" : "Start learning for free"}
                  <ArrowRight size={18} />
                </Link>

                <a
                  href="#how-it-works"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-7 py-4 font-semibold text-slate-700 transition hover:border-indigo-200 hover:text-indigo-700"
                >
                  <Play size={17} />
                  See how it works
                </a>
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-slate-500">
                <span className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600" />
                  AI-powered learning
                </span>
                <span className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600" />
                  Learn at your pace
                </span>
              </div>
            </div>

            {/* Product preview */}
            <div className="relative mx-auto w-full max-w-[560px]">
              <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-violet-200/50 blur-3xl" />

              <div className="relative rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl shadow-indigo-100/70 sm:p-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                      <BookOpen size={17} />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-800">
                        My Learning Space
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Your personal study workspace
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-semibold text-emerald-700">
                    Learning
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-[1fr_1.15fr] gap-3">
                  <div className="rounded-xl bg-[#F7F7FC] p-3">
                    <p className="mb-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Your materials
                    </p>
                    <div className="space-y-3">
                      {["Introduction", "Chapter One", "Chapter Two", "Chapter Three"].map(
                        (item, index) => (
                          <div
                            key={item}
                            className={`rounded-lg px-2 py-2 text-[10px] font-medium ${
                              index === 1
                                ? "bg-indigo-100 text-indigo-800"
                                : "text-slate-500"
                            }`}
                          >
                            <span className="mr-2">▤</span>
                            {item}
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 p-3">
                    <div className="flex items-center gap-2">
                      <Sparkles size={14} className="text-violet-600" />
                      <span className="text-[10px] font-bold text-indigo-800">
                        AI EXPLANATION
                      </span>
                    </div>
                    <h3 className="mt-4 text-sm font-bold text-slate-800">
                      Understanding the basics
                    </h3>
                    <p className="mt-2 text-[10px] leading-5 text-slate-500">
                      Let's break this topic into simple concepts so you can
                      understand it better.
                    </p>
                    <div className="mt-4 rounded-lg bg-violet-50 p-3">
                      <p className="text-[10px] font-bold text-violet-800">
                        Key concept
                      </p>
                      <p className="mt-1 text-[10px] leading-4 text-slate-600">
                        Learning becomes easier when complex ideas are
                        organised into smaller sections.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2">
                  {[
                    { icon: FileText, label: "Summaries" },
                    { icon: Layers3, label: "Flashcards" },
                    { icon: Target, label: "Quizzes" },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-100 bg-white p-3 text-center"
                    >
                      <item.icon className="mx-auto text-indigo-600" size={18} />
                      <p className="mt-2 text-[10px] font-semibold text-slate-600">
                        {item.label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="absolute -bottom-7 -left-5 hidden items-center gap-3 rounded-xl border border-slate-100 bg-white p-4 shadow-xl sm:flex">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 size={22} />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Study smarter
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Every topic, made clearer
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Intro strip */}
      <section className="border-y border-slate-100 bg-white px-5 py-9 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 text-center md:flex-row md:text-left">
          <p className="max-w-md text-sm font-semibold leading-6 text-slate-600">
            Everything you need to turn your study materials into a better
            learning experience.
          </p>
          <div className="flex flex-wrap justify-center gap-6 text-sm font-semibold text-slate-400">
            <span>PDF learning</span>
            <span>AI tutoring</span>
            <span>Smart revision</span>
            <span>Knowledge building</span>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="px-5 py-24 sm:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">
              Everything in one place
            </span>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-[#191844] sm:text-5xl">
              Meet your new study companion.
            </h2>
            <p className="mt-5 text-base leading-7 text-slate-500">
              BRINLO brings powerful learning tools together to make your
              academic journey more organised and productive.
            </p>
          </div>

          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
           {features.map((feature) => (
  <Link
    key={feature.title}
    href={isLoggedIn ? feature.href : "/login"}
    className="group rounded-2xl border border-gray-200 bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-lg"
  >
    <div
      className={`flex h-12 w-12 items-center justify-center rounded-xl ${feature.color}`}
    >
      <feature.icon size={23} />
    </div>

    <h3 className="mt-5 text-lg font-bold text-gray-900">
      {feature.title}
    </h3>

    <p className="mt-3 text-sm leading-6 text-gray-600">
      {feature.description}
    </p>

    <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-[#302B85]">
      Explore feature
      <ArrowRight
        size={15}
        className="transition-transform group-hover:translate-x-1"
      />
    </div>
  </Link>
))}
          </div>
        </div>
      </section>

      {/* Why BRINLO */}
      <section id="why-brinlo" className="bg-[#F1F0FB] px-5 py-24 sm:px-8">
        <div className="mx-auto grid max-w-7xl items-center gap-16 lg:grid-cols-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-700">
              More than just studying
            </span>
            <h2 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-[#191844] sm:text-5xl">
              Make every study session count.
            </h2>
            <p className="mt-6 max-w-lg leading-8 text-slate-600">
              Reading pages of lecture notes doesn't always mean understanding
              them. BRINLO helps you engage with your materials, ask questions
              and practise what you've learned.
            </p>

            <div className="mt-9 space-y-5">
              {[
                ["Understand difficult topics", "Get explanations that make complex ideas easier to follow."],
                ["Stay organised", "Keep your learning documents together in one personal library."],
                ["Prepare with confidence", "Use practice questions and flashcards to test your knowledge."],
              ].map(([title, description]) => (
                <div key={title} className="flex gap-4">
                  <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-indigo-700 shadow-sm">
                    <CheckCircle2 size={17} />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800">{title}</h3>
                    <p className="mt-1 text-sm leading-6 text-slate-500">
                      {description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative rounded-3xl border border-white bg-white p-6 shadow-xl shadow-indigo-100/60 sm:p-9">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Your learning journey
                </p>
                <h3 className="mt-2 text-xl font-bold text-[#191844]">
                  Learn with purpose.
                </h3>
              </div>
              <div className="rounded-xl bg-indigo-50 p-3 text-indigo-700">
                <GraduationCap size={24} />
              </div>
            </div>

            <div className="mt-8 space-y-4">
              <div className="rounded-xl border border-slate-100 p-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-indigo-50 p-2 text-indigo-700">
                    <Lightbulb size={19} />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">
                      Understand concepts
                    </p>
                    <p className="text-xs text-slate-400">
                      Learn at your own pace
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 p-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-violet-50 p-2 text-violet-700">
                    <BrainCircuit size={19} />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">
                      Ask your AI tutor
                    </p>
                    <p className="text-xs text-slate-400">
                      Get help when you need it
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 p-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
                    <Zap size={19} />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">
                      Practise and improve
                    </p>
                    <p className="text-xs text-slate-400">
                      Build confidence through revision
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 rounded-xl bg-[#302B85] p-5 text-white">
              <p className="text-sm font-semibold">
                Your next learning breakthrough starts here.
              </p>
              <p className="mt-1 text-xs text-indigo-200">
                One document. More ways to understand.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="px-5 py-24 sm:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">
              Simple process
            </span>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-[#191844] sm:text-5xl">
              Three steps. A smarter way to learn.
            </h2>
            <p className="mt-5 leading-7 text-slate-500">
              Getting started with BRINLO is simple. Bring your study materials
              and let us help you learn from them.
            </p>
          </div>

          <div className="mt-16 grid gap-10 md:grid-cols-3">
            {steps.map((step) => (
              <div key={step.number} className="relative text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700">
                  <step.icon size={27} />
                </div>
                <p className="mt-6 text-xs font-bold tracking-widest text-violet-600">
                  STEP {step.number}
                </p>
                <h3 className="mt-3 text-xl font-bold text-slate-800">
                  {step.title}
                </h3>
                <p className="mx-auto mt-3 max-w-xs text-sm leading-7 text-slate-500">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-5 pb-24 sm:px-8">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-3xl bg-[#29246F] px-6 py-16 text-center sm:px-12 sm:py-20">
          <div className="absolute -left-20 -top-24 h-72 w-72 rounded-full bg-violet-500/20 blur-3xl" />
          <div className="absolute -bottom-32 -right-20 h-72 w-72 rounded-full bg-indigo-400/20 blur-3xl" />

          <div className="relative">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-violet-200">
              <BrainCircuit size={29} />
            </div>
            <h2 className="mx-auto mt-7 max-w-3xl text-3xl font-extrabold leading-tight text-white sm:text-5xl">
              Your next level of learning starts here.
            </h2>
            <p className="mx-auto mt-5 max-w-xl leading-7 text-indigo-200">
              Make your study materials work harder for you. Discover a
              smarter way to understand, practise and learn.
            </p>
            <Link
        href={isLoggedIn ? "/dashboard" : "/signup"}
              className="mt-9 inline-flex items-center gap-3 rounded-xl bg-white px-7 py-4 font-bold text-[#302B85] shadow-lg transition hover:-translate-y-1 hover:bg-indigo-50"
            >
           {isLoggedIn ? "Continue learning with BRINLO" : "Get started with BRINLO"}
              <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white px-5 py-12 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-9 md:flex-row">
          <div className="max-w-sm">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#302B85] text-lg font-bold text-white">
                B<span className="text-violet-300">.</span>
              </div>
              <span className="text-xl font-extrabold tracking-tight text-[#25215F]">
                BRINLO
              </span>
            </Link>
            <p className="mt-4 text-sm leading-7 text-slate-500">
              A smarter learning experience designed to help students
              understand more, practise better and achieve more.
            </p>
          </div>

          <div className="flex gap-16">
            <div>
              <p className="text-sm font-bold text-slate-800">Platform</p>
              <div className="mt-4 space-y-3 text-sm text-slate-500">
                <a href="#features" className="block hover:text-indigo-700">Features</a>
                <a href="#how-it-works" className="block hover:text-indigo-700">How it works</a>
                <Link href="/pricing" className="block hover:text-indigo-700">Pricing</Link>
              </div>
            </div>
       <div>
  <p className="text-sm font-bold text-slate-800">Account</p>

  <div className="mt-4 space-y-3 text-sm text-slate-500">
    <Link
      href={isLoggedIn ? "/dashboard" : "/login"}
      className="block hover:text-indigo-700"
    >
      {isLoggedIn ? "Dashboard" : "Log in"}
    </Link>

    <Link
      href={isLoggedIn ? "/library" : "/signup"}
      className="block hover:text-indigo-700"
    >
      {isLoggedIn ? "My learning space" : "Sign up"}
    </Link>
  </div>
</div>
          </div>
        </div>

        <div className="mx-auto mt-12 max-w-7xl border-t border-slate-100 pt-6 text-center text-xs text-slate-400 sm:text-left">
      © 2026 BRINLO. All rights reserved.
        </div>
      </footer>
    </main>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#FAFAFC]">
          <p className="text-sm font-medium text-[#302B85]">
            Loading BRINLO...
          </p>
        </main>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
