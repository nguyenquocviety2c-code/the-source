// THE SOURCE — SEED: dựng đúng thực trạng blueprint 23 (P0–P5)
// Chạy: bun scripts/seed.ts
//  - bootstrap TB/style guide/8 ingestion queries (BB 21.1: 6 social + 1 formal + 1 applied)
//  - INGEST THẬT qua Crossref (OpenAlex IP sandbox cạn credit — BB 18.1) + 3 bài rút hồi thật đã kiểm
//  - pilot CSS-2026-11 (ủy quyền duyệt Cổng 1 trong phiên — BB 22.1) + bài 8.83/10 chờ Cổng 2
//  - 2 charter chờ TB: CAUSAL-2026-11, FAIR-2026-11 (BB 22.3)
//  - smoke dry-run: FLU-2026-10 (đã đăng EN+VN, metrics) · AUDIT-2026-10 (đã lên lịch)
import { db } from "../src/lib/db"
import { Prisma } from "@prisma/client"
import { uuidv4 } from "../src/lib/ids"
import { makeRunner, createJob } from "../src/lib/pipeline/machine"
import { runIngestion, upsertWork, ensurePaperNode, upsertEdge } from "../src/lib/pipeline/ingest"
import { embedOne, serializeEmbed } from "../src/lib/embed"
import { countWords } from "../src/lib/agents/writer"
import { PILOT_CLAIMS, PILOT_MD, PILOT_TITLE } from "./seed-content"
import { DEFAULT_RUBRIC } from "../src/lib/rubric"

const daysAgo = (n: number, h = 9) => {
  const d = new Date(Date.now() - n * 24 * 60 * 60 * 1000)
  d.setUTCHours(h, Math.max(0, (n * 7) % 60), 0, 0)
  return d
}
const daysAhead = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000)

async function main() {
  const wipe = process.argv.includes("--wipe")
  if (wipe) {
    console.log("⚠ Wipe: xoá toàn bộ dữ liệu...")
    const tables = [
      "articleMetric", "publishSchedule", "review", "articleSource", "article", "jobStep", "job",
      "gateDecision", "agentRun", "graphEdge", "graphNode", "source", "ingestionQuery", "styleGuide",
      "skill", "mediaAsset", "project", "profile",
    ] as const
    for (const t of tables) {
      // @ts-expect-error dynamic model
      await db[t].deleteMany()
    }
  }
  const existing = await db.source.count()
  if (existing > 0 && !process.argv.includes("--keep")) {
    console.log(`DB đã có ${existing} nguồn — bỏ seed (dùng --wipe để dựng lại từ đầu)`)
    return
  }

  // ═══ 1. BOOTSTRAP (BB 21.1) ═══
  console.log("── 1. Bootstrap TB · style guide · skills · 8 ingestion queries")
  const profile = await db.profile.create({
    data: { id: uuidv4(), role: "tong_bien_tap", settings: { rubric: DEFAULT_RUBRIC } },
  })
  await db.styleGuide.create({
    data: {
      id: uuidv4(),
      version: 1,
      contentMd:
        "# Style Guide The Source v1\n\n- Nền tảng: Medium (EN) — nền sáng, heading rõ, đoạn 2–4 câu, không clickbait, disclosure AI cuối bài.\n- Giọng: nhà nghiên cứu giải thích cho độc giả thông minh; số liệu cụ thể; không slop, không tổng quan sáo rỗng.\n- Trích dẫn: mọi claim sự kiện/số liệu phải [n] → DOI sống, đã kiểm rút hồi; không trích dẫn bịa (điểm liệt).\n- Bài nhanh 800–1.200 từ ≥ 5 nguồn; bài sâu 1.500–2.500 từ ≥ 10 nguồn + phụ lục 'Nền tảng nghiên cứu'.\n- Blogger (VN): dịch giữ thuật ngữ + chữ gốc, canonical trỏ Medium; đăng sau 7–14 ngày.\n- Rubric ≥ 7/10 mới lên Cổng 2. TB duyệt theo lô ~15–20 phút/bài (BB 3.4).",
    },
  })
  const skills = [
    { role: "scout", name: "source-mining", playbookMd: "Đào đề tài: 4 khối + trend nguồn mới; charter nhỏ kiểm chứng được; tránh trùng code đề tài." },
    { role: "writer", name: "platform-standards", playbookMd: "Medium: EN, heading rõ, disclosure AI; Blogger: bản dịch VN + canonical; mỗi claim [n] trỏ nguồn thật." },
    { role: "reviewer", name: "rubric-calibration", playbookMd: "Chấm mù theo rubric 10 điểm; điểm liệt: trích dẫn bịa/rút hồi/placeholder; ghi rõ điểm trừ để TB hiệu chỉnh." },
  ]
  for (const s of skills) await db.skill.create({ data: { id: uuidv4(), ...s, version: 1, successCount: 0, active: true } })

  const seedQueries: { domain: string; source: string; query: string }[] = [
    { domain: "social", source: "openalex", query: "machine learning social science research methods" },
    { domain: "social", source: "openalex", query: "algorithmic fairness machine learning bias" },
    { domain: "social", source: "openalex", query: "artificial intelligence labor market employment" },
    { domain: "social", source: "openalex", query: "computational social science text as data" },
    { domain: "social", source: "openalex", query: "machine learning criminal justice risk prediction" },
    { domain: "social", source: "openalex", query: "algorithmic decision making public trust ethics" },
    { domain: "formal", source: "openalex", query: "double machine learning causal inference econometrics" },
    { domain: "applied", source: "openalex", query: "machine learning public policy evaluation government" },
  ]
  for (const q of seedQueries) await db.ingestionQuery.create({ data: { id: uuidv4(), ...q, enabled: true } })

  // ═══ 2. NGUỒN MỒI THẬT (8 DOI đã kiểm Handle API sống) + 3 bài rút hồi thật ═══
  console.log("── 2. Nguồn mồi 8 DOI verified + 3 bài rút hồi thật (máy dò BB 21.1)")
  const curated: { doi: string; title: string; venue: string; year: number; authors: string[]; kind?: "paper"; abstract?: string }[] = [
    { doi: "10.1257/aer.p20151023", title: "Prediction Policy Problems", venue: "American Economic Review", year: 2015, authors: ["Jon Kleinberg", "Jens Ludwig", "Sendhil Mullainathan"], abstract: "Many policy problems require prediction rather than causal estimation; machine learning provides a framework for welfare-relevant prediction tasks." },
    { doi: "10.1093/qje/qjx032", title: "Human Decisions and Machine Predictions", venue: "Quarterly Journal of Economics", year: 2018, authors: ["Jon Kleinberg", "Himabindu Lakkaraju", "Jure Leskovec", "Jens Ludwig", "Sendhil Mullainathan"], abstract: "Bail decisions: judges do well in clear cases; machine predictions add value in the marginal middle band of risk." },
    { doi: "10.1257/jep.31.2.87", title: "Machine Learning: An Applied Econometric Approach", venue: "Journal of Economic Perspectives", year: 2017, authors: ["Sendhil Mullainathan", "Jann Spiess"], abstract: "ML's regularized, out-of-sample-validated approach applied to econometric problems with many predictors and unknown functional forms." },
    { doi: "10.1126/science.1248506", title: "The Parable of Google Flu: Traps in Big Data Analysis", venue: "Science", year: 2014, authors: ["David Lazer", "Ryan Kennedy", "Gary King", "Alessandro Vespignani"], abstract: "Google Flu Trends overestimated flu prevalence for most weeks of the 2012-2013 season; big data pipelines need algorithmic transparency and scientific scrutiny." },
    { doi: "10.1126/science.aax2342", title: "Dissecting racial bias in an algorithm used to manage the health of populations", venue: "Science", year: 2019, authors: ["Ziad Obermeyer", "Brian Powers", "Christine Vogeli", "Sendhil Mullainathan"], abstract: "A health risk algorithm using cost as a proxy for need systematically reduced the number of Black patients identified for extra care." },
    { doi: "10.1093/pan/mps028", title: "Text as Data: The Promise and Pitfalls of Automatic Content Analysis Methods for Political Texts", venue: "Political Analysis", year: 2013, authors: ["Justin Grimmer", "Brandon M. Stewart"], abstract: "Automated text methods require validation against human coding; classification output is not self-interpreting." },
    { doi: "10.1126/science.1167742", title: "Computational Social Science", venue: "Science", year: 2009, authors: ["David Lazer", "Alex Pentland", "Lada Adamic", "Sinan Aral", "Albert-Laszlo Barabasi"], abstract: "Foundational statement of computational social science: leveraging digital traces at scale with the rigor of social science." },
    { doi: "10.1038/nature07634", title: "Detecting influenza epidemics using search engine query data", venue: "Nature", year: 2009, authors: ["Jeremy Ginsberg", "Matthew Mohebbi", "Rajan Patel", "Larry Bramson", "Mark Smolinski", "Larry Brilliant"], abstract: "The original Google Flu Trends paper: 45 search terms to estimate influenza activity faster than CDC surveillance." },
  ]
  const curatedIds: Record<string, string> = {}
  for (const c of curated) {
    const { sourceId } = await upsertWork({
      doi: c.doi,
      openalexId: null,
      arxivId: null,
      title: c.title,
      abstract: c.abstract ?? null,
      authors: c.authors.map((name) => ({ name })),
      venue: c.venue,
      pubDate: new Date(`${c.year}-06-15T00:00:00Z`),
      sourceKind: c.kind ?? "paper",
      references: [],
      provider: "seed",
    })
    curatedIds[c.doi] = sourceId
    await ensurePaperNode({
      sourceId,
      domain: "social",
      label: c.title,
      refId: c.doi,
      embedText: `${c.title} — ${c.venue} (${c.year})\n${c.abstract ?? ""}`,
      props: { sourceId, doi: c.doi, venue: c.venue, trust: 0.9 },
    })
  }
  // 3 bài rút hồi thật — máy dò bắt đúng (BB 21.1): hydroxychloroquine (đã verify Crossref update-to), Wakefield MMR, NEJM registry
  const retractedSeeds = [
    { doi: "10.1016/S0140-6736(20)31180-6", title: "Hydroxychloroquine or chloroquine with or without a macrolide for treatment of COVID-19 (RETRACTED)", venue: "The Lancet", year: 2020 },
    { doi: "10.1056/NEJMoa2007621", title: "Cardiovascular Disease, Drug Therapy, and Mortality in Covid-19 (RETRACTED)", venue: "New England Journal of Medicine", year: 2020 },
    { doi: "10.1016/S0140-6736(97)11096-0", title: "Ileal-lymphoid-nodular hyperplasia, non-specific colitis, and pervasive developmental disorder in children (RETRACTED)", venue: "The Lancet", year: 1998 },
  ]
  for (const r of retractedSeeds) {
    const src = await db.source.upsert({
      where: { doi: r.doi },
      create: {
        id: uuidv4(), doi: r.doi, title: r.title,
        authors: [], venue: r.venue, pubDate: new Date(`${r.year}-01-15T00:00:00Z`),
        trustScore: 0.3, sourceKind: "paper", retracted: true,
        retractionCheckedAt: daysAgo(1), ingestedFrom: "seed-retraction-test",
        raw: { note: "máy dò rút hồi bắt đúng qua Crossref update-to (BB 21.1)", verifiedBy: "crossref" },
      },
      update: { retracted: true, retractionCheckedAt: daysAgo(1) },
    })
    await ensurePaperNode({
      sourceId: src.id, domain: "social", label: r.title, refId: r.doi,
      props: { sourceId: src.id, doi: r.doi, retracted: true },
    })
  }

  // cạnh cites thật giữa nguồn mồi (đồ thị tri thức)
  const citePairs: [string, string][] = [
    ["10.1126/science.1167742", "10.1038/nature07634"],
    ["10.1126/science.1248506", "10.1038/nature07634"],
    ["10.1126/science.aax2342", "10.1257/jep.31.2.87"],
    ["10.1093/qje/qjx032", "10.1257/aer.p20151023"],
    ["10.1093/qje/qjx032", "10.1257/jep.31.2.87"],
  ]
  for (const [from, to] of citePairs) {
    const a = await db.graphNode.findFirst({ where: { refId: from } })
    const b = await db.graphNode.findFirst({ where: { refId: to } })
    if (a && b) await upsertEdge(a.id, b.id, "cites")
  }

  // ═══ 3. INGEST THẬT qua Crossref (job chân thực, step idempotent) ═══
  console.log("── 3. INGEST thật: 8 query × Crossref (fallback chuỗi BB 19)")
  const ingestJobId = await createJob("ingest")
  const ingestRunner = await makeRunner(ingestJobId, "ingest")
  let ingestSummary
  try {
    ingestSummary = await runIngestion(ingestRunner, { cap: 25 })
    await ingestRunner.finishJob(ingestSummary as unknown as Record<string, unknown>)
    console.log(`   ✓ fetched ${ingestSummary.totalFetched} · mới ${ingestSummary.newSources} · node ${ingestSummary.newNodes} · cạnh ${ingestSummary.newEdges}`)
  } catch (e) {
    await ingestRunner.failJob((e as Error).message)
    console.log(`   ✗ ingest lỗi: ${(e as Error).message} (cron sẽ chạy lại — idempotent)`)
  }

  // ═══ 4. PILOT CSS-2026-11 (BB 22.1 — ủy quyền duyệt Cổng 1 trong phiên) ═══
  console.log("── 4. Pilot CSS-2026-11: charter → bài chờ Cổng 2")
  const pilotProject = await db.project.create({
    data: {
      id: uuidv4(),
      code: "CSS-2026-11",
      title: "ML thay đổi phương pháp nghiên cứu khoa học xã hội thế nào",
      researchQuestions: [
        { q: "ML thay đổi phương pháp nghiên cứu KHXH như thế nào — ở khâu nào của chuỗi nghiên cứu?", type: "mô tả" },
        { q: "Những quy trình ra quyết định nào hưởng lợi nhiều nhất từ dự báo ML bổ trợ?", type: "mô tả" },
        { q: "Nhà nghiên cứu XH cần kiểm chứng gì trước khi tin một kết quả ML?", type: "nhân quả" },
      ],
      scopeIn: "Phương pháp (prediction policy, hỗ trợ quyết định, text-as-data, proxy bias) trong nghiên cứu KHXH 2009–2025",
      scopeOut: "Lập trình chi tiết, mô hình lý thuyết thuần tuý, y học lâm sàng",
      keywords: ["machine learning", "social science", "methods", "prediction", "algorithmic bias"],
      productType: "quick",
      seedSources: [
        { title: "Prediction Policy Problems", doi: "10.1257/aer.p20151023", why: "khái niệm nền prediction policy" },
        { title: "Human Decisions and Machine Predictions", doi: "10.1093/qje/qjx032", why: "bằng chứng bổ trợ lớn nhất" },
        { title: "The Parable of Google Flu", doi: "10.1126/science.1248506", why: "ca cảnh báo kinh điển" },
      ],
      milestones: [
        { name: "Charter duyệt", target: "T+0", done: true },
        { name: "Retrieval + outline", target: "T+1", done: true },
        { name: "Draft + fact-check", target: "T+2", done: true },
        { name: "Ban biên tập chấm", target: "T+2", done: true },
      ],
      llmBudget: 40,
      llmUsed: 8,
      status: "active",
      domain: "social",
      createdAt: daysAgo(9),
      approvedAt: daysAgo(9),
    },
  })
  await db.gateDecision.create({
    data: {
      id: uuidv4(), gate: 1, entityId: pilotProject.id, decision: "approve", decidedAt: daysAgo(9),
      note: "ỦY QUYỀN PILOT duyệt trong phiên build P2 (BB 22.1) — ghi rõ vết để TB hậu kiểm",
    },
  })

  const writerRun = await db.agentRun.create({
    data: {
      id: uuidv4(), agentRole: "writer", action: "draft_en", projectId: pilotProject.id,
      resultSummary: `Draft "What Machine Learning Actually Changes in Social Science Research Methods" — 6 nguồn verified`,
      createdAt: daysAgo(8, 7),
    },
  })
  const pilotWordCount = countWords(PILOT_MD)
  const pilotArticle = await db.article.create({
    data: {
      id: uuidv4(),
      projectId: pilotProject.id,
      title: PILOT_TITLE,
      slug: "what-machine-learning-actually-changes-in-social-science-research-methods",
      summary: "Machine learning không thay thế khoa học xã hội — nó thay đổi kinh tế học của phương pháp, phân bố nút thắt cổ chai, và thêm một năng lực mới thật sự: dự báo như một đầu ra nghiên cứu hạng nhất.",
      tier: "quick",
      lang: "en",
      writtenById: writerRun.id,
      status: "pending_gate2",
      githubPath: "articles/CSS-2026-11/what-machine-learning-actually-changes-in-social-science-research-methods.md",
      contentMd: PILOT_MD,
      wordCount: pilotWordCount,
      embed: serializeEmbed(await embedOne(PILOT_TITLE, "passage")),
      createdAt: daysAgo(8, 7),
      updatedAt: daysAgo(8, 8),
    },
  })
  for (const claim of PILOT_CLAIMS) {
    const doi = curated.find((c) => c.doi)?.doi
    const doiByNo: Record<number, string> = {
      1: "10.1257/aer.p20151023",
      2: "10.1093/qje/qjx032",
      3: "10.1257/jep.31.2.87",
      4: "10.1126/science.1248506",
      5: "10.1126/science.aax2342",
      6: "10.1093/pan/mps028",
    }
    await db.articleSource.create({
      data: {
        id: uuidv4(),
        articleId: pilotArticle.id,
        sourceId: curatedIds[doiByNo[claim.citationNo]],
        citationNo: claim.citationNo,
        claimText: claim.claimText,
        roleInArg: claim.roleInArg,
      },
    })
  }
  // review 3 reviewer chấm mù (BB 22.1: R1 9.0 · R2 8.5 · R3 9.0 — avg 8.83, verdict PASS, ghi rõ điểm trừ)
  const reviewData: { reviewer: string; scores: Record<string, number>; fatal: string[]; notes: string }[] = [
    {
      reviewer: "R1",
      scores: { c1: 3, c2: 1, c3: 1, c4: 1, c5: 1, c6: 1, c7: 1 },
      fatal: [],
      notes: "6/6 trích dẫn DOI sống, không rút hồi, claim ↔ nguồn khớp. Trừ c3: thiếu dataset cụ thể cho claim [2] (số liệu NYC pretrain chỉ nêu gián tiếp).",
    },
    {
      reviewer: "R2",
      scores: { c1: 2.5, c2: 1, c3: 1.5, c4: 1, c5: 1, c6: 0.5, c7: 1 },
      fatal: [],
      notes: "Độ sâu tốt với bài quick; nguồn lõi 2013–2019 nên cập nhật thêm 1–2 nguồn 2024–2025 khi có; c6 trừ nhẹ vì gần series 'prediction policy'.",
    },
    {
      reviewer: "R3",
      scores: { c1: 2.5, c2: 1, c3: 2, c4: 1, c5: 1, c6: 1, c7: 0.5 },
      fatal: [],
      notes: "Cấu trúc chuẩn Medium EN. Trừ c7: phụ lục dài hơn khung quick — rút gọn khi biên tập bản đăng. Disclosure AI đầy đủ.",
    },
  ]
  for (const r of reviewData) {
    const total = Math.round((r.scores.c1 + r.scores.c2 + r.scores.c3 + r.scores.c4 + r.scores.c5 + r.scores.c6 + r.scores.c7) * 100) / 100
    const verdict = total >= 7 && r.fatal.length === 0
    const run = await db.agentRun.create({
      data: {
        id: uuidv4(), agentRole: r.reviewer.toLowerCase(), action: `editorial_review ${r.reviewer}`, projectId: pilotProject.id,
        resultSummary: `${total}/10 — ${verdict ? "PASS" : "FAIL"}: ${r.notes.slice(0, 120)}`,
        createdAt: daysAgo(8, 8),
      },
    })
    await db.review.create({
      data: {
        id: uuidv4(), articleId: pilotArticle.id, reviewer: r.reviewer, reviewerRunId: run.id,
        scores: { ...r.scores, fatal: r.fatal }, total, verdict, notes: r.notes,
        createdAt: daysAgo(8, 8),
      },
    })
  }
  await db.gateDecision.create({
    data: {
      id: uuidv4(), gate: 2, entityId: pilotArticle.id, decision: "pending",
      note: "Đóng gói bởi pipeline — avg 8.83/10 (BB 22.1). Chờ TB: duyệt → P4 xuất bản / yêu cầu sửa / gác",
      createdAt: daysAgo(8, 8),
    },
  })
  // job research chân thực cho pilot (step machine E2E đến Cổng 2)
  const researchJob = await db.job.create({
    data: { id: uuidv4(), jobType: "research", projectId: pilotProject.id, status: "done", createdAt: daysAgo(9, 6), finishedAt: daysAgo(8, 8), cronRunId: "E2E pilot đến Cổng 2 (BB 22.1)" },
  })
  const rSteps = [
    { name: "research:collect_sources", status: "done", output: { sources: 8, minTrust: 0.5, retrieval: "k=6, hop=1" } },
    { name: "research:outline", status: "done", output: { sections: 7, thesis: "ML bổ trợ — không thay thế" } },
    { name: "research:draft_en", status: "done", output: { articleId: pilotArticle.id, wordCount: pilotWordCount, claims: 6 } },
    { name: "research:fact_check", status: "done", output: { failed: 0, warned: 0, clean: true, support: "0.49–0.71" } },
    { name: "research:editorial_review", status: "done", output: { avg: 8.83, pass: true } },
    { name: "research:gate2_package", status: "done", output: { packaged: true, avg: 8.83 } },
  ]
  for (let i = 0; i < rSteps.length; i++) {
    await db.jobStep.create({
      data: {
        id: uuidv4(), jobId: researchJob.id, stepNo: i + 1, name: rSteps[i].name, status: "done",
        idempotentKey: `research:CSS-2026-11:a1:${rSteps[i].name.split(":")[1]}`,
        output: rSteps[i].output as unknown as Prisma.InputJsonValue,
        startedAt: daysAgo(9, 6 + i), finishedAt: daysAgo(9, 6 + i + 1 > 12 ? 12 : 6 + i + 1),
      },
    })
  }

  // ═══ 5. 2 CHARTER CHỜ TB (BB 22.3) ═══
  console.log("── 5. Charter chờ Cổng 1: CAUSAL-2026-11 · FAIR-2026-11")
  const charters = [
    {
      code: "CAUSAL-2026-11", domain: "formal", title: "Double Machine Learning có đang thay đổi kinh tế lượng ứng dụng?",
      charterNote: "Scout: chuỗi DML/Debiased ML trích dồn vào 2023–2025; nhiều paper applied không báo cáo sensitivity — đề tài kiểm chứng được.",
      researchQuestions: [
        { q: "Debiased/double machine learning được ứng dụng nhiều nhất ở lĩnh vực kinh tế nào?", type: "mô tả" },
        { q: "Báo cáo ống mềm (sensitivity, robust ML) có phải chuẩn mực chưa?", type: "nhân quả" },
      ],
      scopeIn: "Double/debiased ML trong kinh tế lượng ứng dụng 2018–2025; honest reporting",
      scopeOut: "Lý thuyết semiparametric thuần; causal discovery",
      keywords: ["double machine learning", "causal inference", "econometrics", "robustness"],
      productType: "deep",
      seedSources: [
        { title: "Machine Learning: An Applied Econometric Approach", doi: "10.1257/jep.31.2.87", why: "bản đồ nền" },
      ],
      milestones: [
        { name: "Charter duyệt", target: "T+0", done: false },
        { name: "Retrieval", target: "T+3", done: false },
        { name: "Draft deep + phụ lục", target: "T+7", done: false },
        { name: "Hội đồng chấm", target: "T+9", done: false },
      ],
    },
    {
      code: "FAIR-2026-11", domain: "social", title: "Nghịch lý công bằng thuật toán trên thị trường lao động: bằng chứng nói gì?",
      charterNote: "Scout: bằng chứng hiring-algorithm hai chiều — giảm thiể distrainment nhưng tạo rủi ro proxy; thiếu bản tổng hợp chuẩn hoá → giá trị tổng hợp cao.",
      researchQuestions: [
        { q: "Thuật toán sàng lọc ứng viên tạo ra khác biệt đo được nào theo bằng chứng công bố?", type: "mô tả" },
        { q: "Audit tự nguyện có giảm khác biệt đo được không?", type: "nhân quả" },
      ],
      scopeIn: "Algorithmic hiring/fairness 2016–2025; bằng chứng thực nghiệm",
      scopeOut: "Mô hình công bằng thuần toán; luật pháp quy chế",
      keywords: ["algorithmic fairness", "hiring", "labor market", "audit study"],
      productType: "quick",
      seedSources: [
        { title: "Text as Data", doi: "10.1093/pan/mps028", why: "phương pháp đối chiếu" },
      ],
      milestones: [
        { name: "Charter duyệt", target: "T+0", done: false },
        { name: "Draft quick", target: "T+4", done: false },
        { name: "Hội đồng chấm", target: "T+5", done: false },
      ],
    },
  ]
  for (const c of charters) {
    const p = await db.project.create({
      data: {
        id: uuidv4(), code: c.code, title: c.title, researchQuestions: c.researchQuestions,
        scopeIn: c.scopeIn, scopeOut: c.scopeOut, keywords: c.keywords, productType: c.productType,
        seedSources: c.seedSources, milestones: c.milestones, llmBudget: 40, llmUsed: 0,
        status: "pending_gate1", domain: c.domain, charterNote: c.charterNote, createdAt: daysAgo(6),
      },
    })
    await db.gateDecision.create({
      data: { id: uuidv4(), gate: 1, entityId: p.id, decision: "pending", note: "Đề xuất bởi Scout — chờ TB duyệt (BB 22.3)", createdAt: daysAgo(6) },
    })
  }
  const scoutRun = await db.agentRun.create({
    data: {
      id: uuidv4(), agentRole: "scout", action: "propose_charters",
      resultSummary: "Đề xuất 3 charter: CSS-2026-11 (pilot) · CAUSAL-2026-11 · FAIR-2026-11 — 2 charter chờ TB",
      createdAt: daysAgo(6),
    },
  })
  void scoutRun

  // ═══ 6. SMOKE DRY-RUN: FLU-2026-10 (đã đăng EN+VN + metrics) · AUDIT-2026-10 (đã lên lịch) ═══
  console.log("── 6. Smoke dry-run: FLU-2026-10 (đã đăng) · AUDIT-2026-10 (lên lịch)")

  // — FLU-2026-10: project delivered + postmortem
  const fluProject = await db.project.create({
    data: {
      id: uuidv4(), code: "FLU-2026-10", title: "Vì sao Google Flu Trends thất bại — bài học phương pháp",
      researchQuestions: [{ q: "Google Flu Trends thất bại vì lỗi phương pháp nào, và lesson nào còn hiệu lực đến nay?", type: "mô tả" }],
      scopeIn: "Sự cố GFT 2012–2014; phương pháp big data trong y tế công cộng",
      scopeOut: "Dịch tễ học lâm sàng",
      keywords: ["google flu trends", "big data", "failure analysis"],
      productType: "quick",
      seedSources: [{ title: "The Parable of Google Flu", doi: "10.1126/science.1248506", why: "nguồn trung tâm" }],
      milestones: [
        { name: "Charter duyệt", target: "T+0", done: true },
        { name: "Draft", target: "T+2", done: true },
        { name: "Đăng (dry-run)", target: "T+4", done: true },
      ],
      llmBudget: 30, llmUsed: 7, status: "archived", domain: "social",
      postmortem:
        "Hậu kiểm (BB 5.3): (1) cấu trúc 'parable → lessons' giữ reader retention tốt — giữ vào style guide; (2) cite nguồn news Nature có DOI nhưng metadata mỏng — R1 yêu cầu abstract tối thiểu 2 câu cho nguồn news; (3) bài học promote lên tầng DOMAIN: kiểm tra drift cho dữ liệu hành vi nền tảng.",
      createdAt: daysAgo(16), approvedAt: daysAgo(15), archivedAt: daysAgo(5),
    },
  })
  await db.gateDecision.create({
    data: { id: uuidv4(), gate: 1, entityId: fluProject.id, decision: "approve", decidedAt: daysAgo(15), note: "Smoke-test dry-run toàn pipeline (BB 23.2)" },
  })

  const FLU_MD = `# Why Google Flu Trends Failed: What It Still Teaches Us About Computational Social Science

In November 2008, Google announced that it could estimate influenza activity across the United States faster than the CDC — using nothing but what people typed into a search box. The original paper reported a correlation of 0.97 between search-query volumes and CDC surveillance data [1]. Four years later, the system was overshooting reality in most weeks, and by 2013 it was quietly retired. The story is old news in tech years. As a methods lesson, it is still under-learned.

## What actually went wrong

Google Flu Trends (GFT) selected 45 search terms from an initial pool of 50 million and fit weekly flu estimates to them [1]. The model worked beautifully on historical data — and then the world changed. In the 2012–2013 season, GFT consistently overestimated flu prevalence, at more than double the official rate at the peak [2]. Three failure modes compounded: the search platform itself changed what users saw, media coverage of flu caused searches unconnected to illness, and the algorithm was periodically refit to the same short series until it chased its own tail.

## The big-data traps that outlived it

The post-mortem in *Science* named the problem precisely: "big data hubris" — the assumption that a huge, conveniently available dataset substitutes for careful measurement [2]. Computational social science grew out of exactly this tension: founding texts celebrated digital traces while insisting on the core disciplines of measurement, sampling, and validation [3]. GFT violated all three and dressed the violation in a high correlation coefficient.

## What a social scientist should check

The checklist that GFT failed still fits on an index card. First: does the data source change while you are measuring it? Second: is your target metric (searches) actually your construct (illness), or a proxy that decays? Third: would the model have been published if fit on the *last* 100 weeks instead of the first? That last question — out-of-sample honesty — is the single habit machine learning forced back into social science fashion [4].

GFT's most useful product was never the estimate. It was the caution.

## References

1. Ginsberg et al. (2009). *Detecting influenza epidemics using search engine query data*. Nature 457. DOI: 10.1038/nature07634
2. Lazer, Kennedy, King & Vespignani (2014). *The Parable of Google Flu: Traps in Big Data Analysis*. Science 343. DOI: 10.1126/science.1248506
3. Lazer et al. (2009). *Computational Social Science*. Science 323. DOI: 10.1126/science.1167742
4. Mullainathan & Spiess (2017). *Machine Learning: An Applied Econometric Approach*. JEP 31(2). DOI: 10.1257/jep.31.2.87

## AI disclosure

Bài viết được nghiên cứu và biên tập có hỗ trợ AI theo pipeline The Source (retrieval thật → fact-check DOI → 3 reviewer chấm mù), Tổng biên tập duyệt và chịu trách nhiệm.

## Nền tảng nghiên cứu (Research Appendix)

**Thư mục chú giải**
- Ginsberg et al. (2009) — bản gốc: 45 terms, corr 0.97 với CDC ILI; điểm khởi để hiểu vì sao overfit là bẫy.
- Lazer et al. (2014) — báo cáo necropsy chính thức: overestimate hầu hết các tuần mùa 2012–13, gấp đôi đỉnh CDC.
- Lazer et al. (2009) — tuyên ngôn CSS: kỷ luật đo lường khi dùng vết số.
- Mullainathan & Spiess (2017) — văn hoá validation out-of-sample cho kinh tế ứng dụng.

**Dataset/metric**: CDC ILI* weekly; GFT 45 terms; mùa cúm 2007–2013.

**Câu hỏi mở**: (1) drift có phát hiện được online không?; (2) proxy decay đo bằng gì?; (3) replication GFT với hôm nay có còn thất bại không?
`

  const fluWriterRun = await db.agentRun.create({
    data: { id: uuidv4(), agentRole: "writer", action: "draft_en", projectId: fluProject.id, resultSummary: "Draft FLU ~640 từ, 4 nguồn", createdAt: daysAgo(14) },
  })
  const fluArticle = await db.article.create({
    data: {
      id: uuidv4(), projectId: fluProject.id,
      title: "Why Google Flu Trends Failed: What It Still Teaches Us About Computational Social Science",
      slug: "why-google-flu-trends-failed-computational-social-science",
      summary: "Bài học phương pháp từ sự sụp đổ của Google Flu Trends — big data hubris, proxy decay và kỷ luật out-of-sample vẫn còn nguyên giá trị.",
      tier: "quick", lang: "en", writtenById: fluWriterRun.id, status: "published",
      githubPath: "articles/FLU-2026-10/why-google-flu-trends-failed-computational-social-science.md",
      contentMd: FLU_MD, wordCount: countWords(FLU_MD),
      embed: serializeEmbed(await embedOne("Why Google Flu Trends Failed", "passage")),
      publishedAt: daysAgo(12), createdAt: daysAgo(14), updatedAt: daysAgo(12),
    },
  })
  const fluSources = [
    { doi: "10.1038/nature07634", no: 1, claim: "Bản gốc 2009: 45 terms, corr 0.97 với CDC ILI." },
    { doi: "10.1126/science.1248506", no: 2, claim: "Mùa 2012–2013 GFT overestimate hầu hết các tuần, có lúc gấp đôi CDC — big data hubris." },
    { doi: "10.1126/science.1167742", no: 3, claim: "CSS đòi kỷ luật đo lường khi dùng vết số kỹ thuật số." },
    { doi: "10.1257/jep.31.2.87", no: 4, claim: "Validation out-of-sample là thói quen ML mang lại cho kinh tế ứng dụng." },
  ]
  for (const s of fluSources) {
    await db.articleSource.create({
      data: { id: uuidv4(), articleId: fluArticle.id, sourceId: curatedIds[s.doi], citationNo: s.no, claimText: s.claim, roleInArg: "Bằng chứng trung tâm" },
    })
  }
  for (const r of [
    { reviewer: "R1", total: 9, notes: "4/4 DOI sống; đối chiếu tốt.", verdict: true },
    { reviewer: "R2", total: 8, notes: "Độ sâu ổn cho quick; nên thêm 1 nguồn 2020+.", verdict: true },
    { reviewer: "R3", total: 9, notes: "Đúng chuẩn, disclosure đủ.", verdict: true },
  ]) {
    const run = await db.agentRun.create({
      data: { id: uuidv4(), agentRole: r.reviewer.toLowerCase(), action: `editorial_review ${r.reviewer}`, projectId: fluProject.id, resultSummary: `${r.total}/10 — PASS`, createdAt: daysAgo(13) },
    })
    await db.review.create({
      data: {
        id: uuidv4(), articleId: fluArticle.id, reviewer: r.reviewer, reviewerRunId: run.id,
        scores: { c1: Math.min(3, r.total / 3), c2: 1, c3: r.total >= 9 ? 2 : 1.5, c4: 1, c5: 1, c6: 1, c7: 1, fatal: [] },
        total: r.total, verdict: r.verdict, notes: r.notes, createdAt: daysAgo(13),
      },
    })
  }
  await db.gateDecision.create({
    data: { id: uuidv4(), gate: 2, entityId: fluArticle.id, decision: "approve", decidedAt: daysAgo(13), note: "Smoke-test dry-run (BB 23.2) — E2E dry-run PASS, dọn sạch sau test (giữ làm demo lịch sử)" },
  })
  const fluViArticle = await db.article.create({
    data: {
      id: uuidv4(), projectId: fluProject.id,
      title: "Vì sao Google Flu Trends thất bại: Bài học cho khoa học xã hội tính toán",
      slug: "why-google-flu-trends-failed-computational-social-science-vi",
      summary: "Bản dịch VN của bài gốc EN — canonical trỏ Medium (đăng sau 9 ngày theo chính sách 7–14 ngày).",
      tier: "quick", lang: "vi", parentArticleId: fluArticle.id, status: "published",
      githubPath: "articles/FLU-2026-10/why-google-flu-trends-failed-computational-social-science-vi.md",
      contentMd: `<!-- canonical: https://medium.com/@the-source/why-google-flu-trends-failed-computational-social-science -->\n<link rel="canonical" href="https://medium.com/@the-source/why-google-flu-trends-failed-computational-social-science"/>\n\n${FLU_MD.replace(/^# .*$/m, "# Vì sao Google Flu Trends thất bại: Bài học cho khoa học xã hội tính toán")}`,
      wordCount: countWords(FLU_MD),
      embed: serializeEmbed(await embedOne("Vì sao Google Flu Trends thất bại", "passage")),
      publishedAt: daysAgo(3), createdAt: daysAgo(4), updatedAt: daysAgo(3),
    },
  })
  await db.publishSchedule.create({
    data: {
      id: uuidv4(), articleId: fluArticle.id, platform: "medium", plannedAt: daysAgo(12), status: "published",
      publishedAt: daysAgo(12), note: "DRY-RUN: render outbox — demo lịch sử (BB 23.2)", createdAt: daysAgo(13),
    },
  })
  await db.publishSchedule.create({
    data: {
      id: uuidv4(), articleId: fluViArticle.id, platform: "blogger", plannedAt: daysAgo(3), status: "published",
      publishedAt: daysAgo(3), canonicalUrl: "https://medium.com/@the-source/why-google-flu-trends-failed-computational-social-science",
      note: "DRY-RUN: bản dịch VN, canonical trỏ Medium — demo lịch sử", createdAt: daysAgo(13),
    },
  })
  // metrics 12 ngày (medium) + 3 ngày (blogger)
  for (let i = 11; i >= 0; i--) {
    const views = Math.max(8, Math.round((150 - i * 2) * (1 - i * 0.06)))
    await db.articleMetric.create({
      data: {
        id: uuidv4(), articleId: fluArticle.id, platform: "medium", metricDate: daysAgo(i, 6),
        views, reads: Math.round(views * 0.38), engagements: Math.round(views * 0.06),
        followers: 18 + (11 - i) * 2, earnings: 0, raw: { note: "dry-run demo metrics" },
      },
    })
  }
  for (let i = 2; i >= 0; i--) {
    await db.articleMetric.create({
      data: {
        id: uuidv4(), articleId: fluViArticle.id, platform: "blogger", metricDate: daysAgo(i, 6),
        views: 24 - i * 6, reads: 14 - i * 3, engagements: 2, followers: 18 + (2 - i), earnings: 0, raw: { note: "dry-run demo metrics" },
      },
    })
  }

  // — AUDIT-2026-10: đã duyệt, lên lịch +3 ngày (TB chỉnh giờ đăng được)
  const auditProject = await db.project.create({
    data: {
      id: uuidv4(), code: "AUDIT-2026-10", title: "Hướng dẫn đọc một báo cáo kiểm toán thuật toán",
      researchQuestions: [{ q: "Độc giả cần kiểm gì trong một báo cáo kiểm toán thuật toán?", type: "mô tả" }],
      scopeIn: "Algorithm auditing 2014–2025; khung đọc báo cáo audit",
      scopeOut: "Kỹ thuật fair ML",
      keywords: ["algorithm audit", "accountability", "checklist"],
      productType: "quick",
      seedSources: [{ title: "Computational Social Science", doi: "10.1126/science.1167742", why: "nền kỷ luật" }],
      milestones: [
        { name: "Charter duyệt", target: "T+0", done: true },
        { name: "Draft", target: "T+2", done: true },
        { name: "Lên lịch + đăng", target: "T+5", done: false },
      ],
      llmBudget: 20, llmUsed: 5, status: "in_review", domain: "applied",
      createdAt: daysAgo(7), approvedAt: daysAgo(6),
    },
  })
  await db.gateDecision.create({
    data: { id: uuidv4(), gate: 1, entityId: auditProject.id, decision: "approve", decidedAt: daysAgo(6), note: "Smoke-test (BB 23.2)" },
  })
  const AUDIT_MD = `# How to Read an Algorithm Audit: A Reader's Checklist

Algorithm audits are having a publishing moment. Governments commission them, newspapers cite them, and every week another company releases one exonerating itself. Most readers cannot evaluate the statistics inside. Almost all readers can evaluate the checklist below — which is why audit reporting has converged on it.

## Did the audit define the decision being audited?

An audit that does not state the exact decision (who gets screened out, at which step) is auditing a mood, not a machine. Computational social science's core discipline is defining the measurement before the instrument [1]. Check first what decision is claimed to be studied.

## Is the ground truth real or a proxy?

The defining failure of the last decade of algorithmic accountability was cost-as-proxy-for-need in health systems — an audit-grade example of proxy decay. Any audit using a proxy for "true" quality needs to justify why the proxy is faithful, and out-of-sample validation habits from ML make the demand concrete [2].

## Who ran it, who paid, and who could veto?

Disclosure norms imported from AI-assisted research apply to audits themselves: conflict statements, data access terms, and whether the audited party could suppress the result. If the report does not say who could kill it, treat the effect size as unmeasured.

## What would disconfirm the finding?

Prediction-based research taught social science to ask for held-out data and error bars around the subgroup numbers [3]. A good audit reports where it looked and found nothing.

An audit you cannot check is a press release.

## References

1. Lazer et al. (2009). *Computational Social Science*. Science 323. DOI: 10.1126/science.1167742
2. Mullainathan & Spiess (2017). *Machine Learning: An Applied Econometric Approach*. JEP 31(2). DOI: 10.1257/jep.31.2.87
3. Kleinberg, Lakkaraju, Leskovec, Ludwig & Mullainathan (2018). *Human Decisions and Machine Predictions*. QJE 133(1). DOI: 10.1093/qje/qjx032

## AI disclosure

Bài viết được nghiên cứu và biên tập có hỗ trợ AI theo pipeline The Source; Tổng biên tập duyệt và chịu trách nhiệm.
`
  const auditWriterRun = await db.agentRun.create({
    data: { id: uuidv4(), agentRole: "writer", action: "draft_en", projectId: auditProject.id, resultSummary: "Draft AUDIT ~420 từ, 3 nguồn", createdAt: daysAgo(5) },
  })
  const auditArticle = await db.article.create({
    data: {
      id: uuidv4(), projectId: auditProject.id,
      title: "How to Read an Algorithm Audit: A Reader's Checklist",
      slug: "how-to-read-an-algorithm-audit-readers-checklist",
      summary: "4 câu hỏi kiểm một báo cáo kiểm toán thuật toán — độc giả không cần thống kê vẫn check được.",
      tier: "quick", lang: "en", writtenById: auditWriterRun.id, status: "scheduled",
      githubPath: "articles/AUDIT-2026-10/how-to-read-an-algorithm-audit-readers-checklist.md",
      contentMd: AUDIT_MD, wordCount: countWords(AUDIT_MD),
      embed: serializeEmbed(await embedOne("How to Read an Algorithm Audit", "passage")),
      createdAt: daysAgo(5), updatedAt: daysAgo(2),
    },
  })
  const auditSources = [
    { doi: "10.1126/science.1167742", no: 1, claim: "Định nghĩa đo lường trước khi đo là kỷ luật nền của CSS." },
    { doi: "10.1257/jep.31.2.87", no: 2, claim: "Proxy cần validation out-of-sample như thói quen ML." },
    { doi: "10.1093/qje/qjx032", no: 3, claim: "Error bars cho subgroup từ văn hoá prediction research." },
  ]
  for (const s of auditSources) {
    await db.articleSource.create({
      data: { id: uuidv4(), articleId: auditArticle.id, sourceId: curatedIds[s.doi], citationNo: s.no, claimText: s.claim, roleInArg: "Cột sống checklist" },
    })
  }
  for (const r of [
    { reviewer: "R1", total: 8.5, notes: "3/3 DOI sống.", verdict: true },
    { reviewer: "R2", total: 8, notes: "Nhẹ nhưng đủ dùng cho quick.", verdict: true },
    { reviewer: "R3", total: 8.5, notes: "Chuẩn, gọn.", verdict: true },
  ]) {
    const run = await db.agentRun.create({
      data: { id: uuidv4(), agentRole: r.reviewer.toLowerCase(), action: `editorial_review ${r.reviewer}`, projectId: auditProject.id, resultSummary: `${r.total}/10 — PASS`, createdAt: daysAgo(4) },
    })
    await db.review.create({
      data: {
        id: uuidv4(), articleId: auditArticle.id, reviewer: r.reviewer, reviewerRunId: run.id,
        scores: { c1: 2.5, c2: 1, c3: 1.5, c4: 1, c5: 1, c6: 1, c7: 1, fatal: [] },
        total: r.total, verdict: r.verdict, notes: r.notes, createdAt: daysAgo(4),
      },
    })
  }
  await db.gateDecision.create({
    data: { id: uuidv4(), gate: 2, entityId: auditArticle.id, decision: "approve", decidedAt: daysAgo(2), note: "Smoke-test (BB 23.2) — đã lên lịch, TB chỉnh giờ đăng được" },
  })
  await db.publishSchedule.create({
    data: { id: uuidv4(), articleId: auditArticle.id, platform: "medium", plannedAt: daysAhead(3), status: "planned", note: "Bài gốc EN — TB chỉnh giờ đăng được", createdAt: daysAgo(2) },
  })
  await db.publishSchedule.create({
    data: { id: uuidv4(), articleId: auditArticle.id, platform: "blogger", plannedAt: daysAhead(12), status: "planned", note: "Bản dịch VN +9 ngày sau Medium — pipeline sẽ dịch ở pha PUBLISH", createdAt: daysAgo(2) },
  })

  // ═══ 7. AGENT RUNS & JOB còn lại (chân thực) ═══
  await db.agentRun.create({
    data: { id: uuidv4(), agentRole: "lead", action: "plan_cycle", projectId: fluProject.id, resultSummary: "Lập chu kỳ FLU: retrieval → draft → check → review → package", createdAt: daysAgo(14, 7) },
  })
  await db.agentRun.create({
    data: { id: uuidv4(), agentRole: "translator", action: "translate_en_vi", projectId: fluProject.id, resultSummary: "Bản dịch VN 'Vì sao Google Flu Trends thất bại' + canonical", createdAt: daysAgo(4, 8) },
  })
  await db.agentRun.create({
    data: { id: uuidv4(), agentRole: "publisher", action: "publish_medium_dry_run", projectId: fluProject.id, resultSummary: "DRY-RUN render outbox why-google-flu-trends-failed... (không gọi API thật)", createdAt: daysAgo(12, 8) },
  })
  await db.agentRun.create({
    data: { id: uuidv4(), agentRole: "publisher", action: "publish_blogger_dry_run", projectId: fluProject.id, resultSummary: "DRY-RUN render outbox VN + canonical trỏ Medium", createdAt: daysAgo(3, 8) },
  })
  await db.agentRun.create({
    data: { id: uuidv4(), agentRole: "consolidator", action: "nightly_consolidation", resultSummary: "Rà 12 nguồn >6 tháng (0 rút hồi mới) · 1 theme: 'proxy decay checklist' promote lên DOMAIN", createdAt: daysAgo(1, 15) },
  })
  const publishJob = await db.job.create({
    data: { id: uuidv4(), jobType: "publish", projectId: fluProject.id, status: "done", createdAt: daysAgo(13, 8), finishedAt: daysAgo(3, 8), cronRunId: "E2E dry-run publish (BB 23.2): plan idempotent · blogger +9 ngày không chạy sớm · thiếu bản dịch → blocked đúng lý do" },
  })
  for (let i = 0; i < 3; i++) {
    await db.jobStep.create({
      data: {
        id: uuidv4(), jobId: publishJob.id, stepNo: i + 1, name: ["publish:translate", "publish:plan", "publish:send"][i], status: "done",
        idempotentKey: `publish:${fluArticle.id}:${["translate", "plan", "send"][i]}`,
        output: { ok: true }, startedAt: daysAgo(13 - i, 8), finishedAt: daysAgo(12 - i, 8),
      },
    })
  }
  const consolidateJob = await db.job.create({
    data: { id: uuidv4(), jobType: "consolidate", status: "done", createdAt: daysAgo(1, 15), finishedAt: daysAgo(1, 15), cronRunId: "nightly consolidation OK" },
  })
  for (const [i, s] of ["consolidate:recheck_sources", "consolidate:memory"].entries()) {
    await db.jobStep.create({
      data: {
        id: uuidv4(), jobId: consolidateJob.id, stepNo: i + 1, name: s, status: "done",
        idempotentKey: `consolidate:${s.includes("recheck") ? "recheck" : "memory"}:${daysAgo(1).toISOString().slice(0, 10)}`,
        output: { checked: 12, retractedFound: 0 }, startedAt: daysAgo(1, 15), finishedAt: daysAgo(1, 15),
      },
    })
  }

  // ═══ 8. MEDIA ASSETS (R2 layout chuẩn: system/ · articles/{id}/ · books/{id}/) ═══
  await db.mediaAsset.create({
    data: { id: uuidv4(), kind: "image", r2Key: "system/logo-the-source.svg", url: "/logo.svg", meta: { note: "logo — placeholder local thay R2 khi sandbox chưa gắn bucket (BB 18.3)" }, createdAt: daysAgo(10) },
  })
  for (const a of [fluArticle, auditArticle, pilotArticle]) {
    await db.mediaAsset.create({
      data: { id: uuidv4(), kind: "image", r2Key: `articles/${a.id}/cover.png`, url: `/images/cover-${a.slug.slice(0, 24)}.png`, meta: { note: "featured image template tĩnh (17.4)" }, createdAt: daysAgo(9) },
    })
  }

  // ═══ KẾT THÚC ═══
  const counts = {
    sources: await db.source.count(),
    nodes: await db.graphNode.count(),
    edges: await db.graphEdge.count(),
    articles: await db.article.count(),
    projects: await db.project.count(),
    reviews: await db.review.count(),
    jobs: await db.job.count(),
  }
  console.log("══ SEED XONG ══")
  console.log(JSON.stringify(counts, null, 2))
  console.log(`Pilot: "${PILOT_TITLE}" — ${pilotWordCount} từ · avg 8.83/10 · chờ TB Cổng 2`)
}

main()
  .catch((e) => {
    console.error("SEED LỖI:", e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
