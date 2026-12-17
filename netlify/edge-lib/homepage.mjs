// Markdown representation of the homepage, served by the edge function when a
// client sends Accept: text/markdown. Keep in sync with /index.md; the test in
// test/negotiate.test.mjs fails if the two drift.

export const HOMEPAGE_MARKDOWN = `# Ilyaas Kapadia

I like neural networks. Currently learning about them with CS231N and then learning CUDA via PMPP (I like computers too).

I create (fast) reinforcement learning environments for minGRUs and evals for LLMs.

I interned at Kernel (YC S25), working on browser infrastructure for AI agents.

Before this, I was a mountain biker, a salesperson, and a businessperson. I write about what I'm learning.

## Projects

- [CUDA RL](https://ilya.as/cuda-rl/) - a formally verified Blackwell (\`sm_120\`) CUDA kernel-optimization RL environment in Harbor 1.4, calibrated to 25.0% pass@1 on NVIDIA Nemotron-3.5 with a 2.0B-step real \`brotato-rl\` training parity proof (1.215x faster), Z3/Lean 4/Kani proofs, 42/42 live Docker red-team defenses, and interactive ATIF trajectories
- [Mario Eval](https://ilya.as/mario-eval/) - a benchmark that gives AI coding agents 24 hours to make Super Mario 64 run faster on an original 4 MB Nintendo 64 without changing the game
- [NES Eval](https://ilya.as/nes-eval/) - a benchmark that gives AI coding agents 24 hours to write an NES emulator, graded frame by frame against a reference; a port of Mechanize's GBA Eval
- [NES Harbor](https://ilya.as/nes-harbor/) - four 100-200 step verifiable 6502/NES systems-engineering RL environments in Harbor 1.0 (bringup + TAS planner, 4P CoW rollback netplay, basic-block JIT, time-travel crash hotpatcher), calibrated to 33.3% pass@1 / 100% pass@3 with interactive ATIF trajectories
- [Brotato](https://ilya.as/brotato/) - a C/CUDA simulator and 100B-step reinforcement-learning policy playing Demon Danger 5 Endless, evaluated in the retail game and live in your browser
- [Monocopter](https://ilya.as/monocopter/) - a reinforcement-learning policy flying a simulated single-propeller drone, live in your browser
- [Self-rising robot](https://ilya.as/self-rising-robot/) - a two-servo robot that learned to stand up from any fall, simulated in MuJoCo in your browser
- [Others](https://ilya.as/others/) - the 2026 Forbes 400 re-ranked by the wealth each person created for everyone else instead of the wealth they kept

## Internship @Kernel (YC S25)

- Cut the server CI workflow from **17m33s to 7m29s** - [PR #299](https://github.com/kernel/kernel-images/pull/299)
- Slimmed the Chromium runtime images by up to **366 MB**; headful cold build 347s to 268s - [PR #274](https://github.com/kernel/kernel-images/pull/274)
- [terraform-provider-kernel](https://github.com/kernel/terraform-provider-kernel) - Terraform provider for Kernel's browser infrastructure

## Contact

I love meeting new people, and reply to every human-written email. Say [hello](mailto:kapadiiy@mail.uc.edu).

## More

- [About](https://ilya.as/about)
- [Contact](https://ilya.as/contact)
- [Privacy](https://ilya.as/privacy)
- [Writing archive](https://ilya.as/blog/)
- [llms.txt](https://ilya.as/llms.txt): what this site is and when to use it
- [Sitemap](https://ilya.as/sitemap.xml)
`;
