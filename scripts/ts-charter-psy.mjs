// Chuyển 3 phần thảo luận "Tâm lý học × ML" thành charter Cổng 1 (yêu cầu TB 16/11/2026).
// Charter CHỈ chèn với status pending_gate1 + GateDecision pending — KHÔNG duyệt thay TB.
import { PrismaClient } from "@prisma/client"
import { randomUUID } from "node:crypto"

const db = new PrismaClient()
const uuidv4 = () => randomUUID()

const MM = "2026-11"
const ORIGIN = "TB yêu cầu chuyển 3 phần thảo luận Tâm lý học × ML thành đề tài (phiên 16/11/2026)"

const charters = [
  {
    code: `PSYCH-${MM}`,
    title: "Gốc rễ tâm lý học của machine learning: từ Hebb và Skinner đến attention và RLHF",
    domain: "formal",
    part: "Phần 1 — nguồn gốc chung",
    researchQuestions: [
      { q: "Cơ chế học của Rescorla–Wagner (1972) được kế thừa và biến đổi như thế nào trong thuật toán học củng cố hiện đại, và qua đó trong RLHF dùng để hiệu chỉnh mô hình ngôn ngữ lớn?", type: "nhân quả" },
      { q: "Luật học Hebb (1949) và các mô hình chú ý của tâm lý học nhận thức được phản chiếu ra sao trong nguyên lý attention của kiến trúc Transformer?", type: "mô tả" },
    ],
    scopeIn:
      "Đối chiếu trực tiếp các nguyên lý tâm lý học hành vi và nhận thức (Hebb, Skinner, Rescorla–Wagner, mô hình chú ý) với thiết kế thuật toán trong ML hiện đại (ANN, RL, RLHF). Mọi khẳng định lịch sử–khái niệm cần bằng chứng truy vết được từ kho nguồn hiện có.",
    scopeOut:
      "Giải phẫu thần kinh chi tiết của sinh học; kiểm chứng thực nghiệm tự huấn luyện mô hình; các nhánh học củng cố không liên quan ngôn ngữ (robotics thuần kỹ thuật).",
    keywords: ["tâm lý học hành vi", "học củng cố", "Hebb", "Rescorla–Wagner", "attention", "RLHF", "mạng nơ-ron nhân tạo", "Skinner"],
    seedSources: [
      { title: "The Organization of Behavior (Hebb, 1949)", doi: null, why: "Luật học Hebb — nền tảng quy tắc học của ANN" },
      { title: "A theory of Pavlovian conditioning: Variations in the effectiveness of reinforcement and nonreinforcement (Rescorla & Wagner, 1972)", doi: null, why: "Mô hình học củng cố kinh điển trước ngưỡng của RL hiện đại" },
      { title: "Attention Is All You Need (Vaswani et al., 2017)", doi: null, why: "Kiến trúc Transformer — nơi nguyên lý attention được cơ giới hóa" },
      { title: "Training language models to follow instructions with human feedback (Ouyang et al., 2022 — InstructGPT)", doi: null, why: "RLHF — điểm gặp của học củng cố và phản hồi con người" },
    ],
    productType: "quick",
  },
  {
    code: `PSYCH-${MM}-2`,
    title: "Machine learning trong thực hành tâm lý học: digital phenotyping, trị liệu tính toán và network psychometrics",
    domain: "applied",
    part: "Phần 2 — tâm lý học dùng ML",
    researchQuestions: [
      { q: "Dấu hiệu số học (digital phenotyping) thu từ dữ liệu hành vi chủ động/bị động của điện thoại và cảm biến dự báo được giai đoạn tái phát trầm cảm hay tâm thần phân liệt với độ nhạy đủ dùng cho can thiệp lâm sàng?", type: "dự báo" },
      { q: "Network psychometrics (trường phái Borsboom) xem rối loạn tâm lý là mạng triệu chứng tương tác — những bằng chứng ủng hộ và phản bác đã đến đâu, và mô hình này thay đổi gì so với quan điểm bệnh tiềm ẩn?", type: "mô tả" },
      { q: "Mô hình dự báo rủi ro tâm thần trong y tế công cộng đòi hỏi những safeguards nào về sai số dương, phân biệt nhóm và quyền tự quyết của người bệnh?", type: "mô tả" },
    ],
    scopeIn:
      "Ứng dụng ML trong chẩn đoán, trị liệu và đo lường tâm lý: digital phenotyping, trị liệu tính toán (computational psychotherapy), network psychometrics, mô hình dự báo rủi ro. Ưu tiên nghiên cứu có kiểm định và truy vết được.",
    scopeOut:
      "Yoga/app sức khỏe tinh thần thương mại không có kiểm định; tranh luận đạo đức chung ngoài phạm vi lâm sàng; mô hình Y tế tổng quát ngoài tâm thần học.",
    keywords: ["digital phenotyping", "trị liệu tính toán", "network psychometrics", "Borsboom", "dự báo rủi ro tâm thần", "trầm cảm"],
    seedSources: [
      { title: "Digital phenotyping: technology for a new era of psychiatry (Torous et al.)", doi: null, why: "Trụ cột của hướng digital phenotyping" },
      { title: "A network view of psychiatric disorders (Borsboom)", doi: null, why: "Nền tảng network psychometrics" },
      { title: "Predicting treatment response with machine learning in depression (Chekroud et al., Lancet Psychiatry)", doi: null, why: "Đại diện mô hình dự báo lâm sàng có kiểm định" },
    ],
    productType: "quick",
  },
  {
    code: `PSYCH-${MM}-3`,
    title: "LLM như đối tượng đo lường: Theory of Mind và psychometrics cho mô hình ngôn ngữ",
    domain: "formal",
    part: "Phần 3a — LLM × tâm lý học (đo năng lực)",
    researchQuestions: [
      { q: "Tranh luận Kosinski (2023) và Ullman: năng lực Theory of Mind của LLM là năng lực tổng quát bền vững hay là học nhịp mâu thuẫn với dạng câu hỏi quen thuộc — với dữ liệu đến nay nghiêng về đâu?", type: "mô tả" },
      { q: "Áp dụng lý thuyết đáp ứng câu hỏi (IRT) và khung psychometrics cổ điển để đo năng lực LLM cho ra thông tin gì hơn các benchmark phẳng (điểm trung bình trên bộ đề cố định)?", type: "mô tả" },
    ],
    scopeIn:
      "Xem LLM là đối tượng của đo lường tâm lý: các thử nghiệm ToM (Sally–Anne, giả định sai), tranh luận Kosinski vs Ullman, và việc chuyển đổi bộ công cụ psychometrics (IRT, độ tin cậy, tính giá trị) sang đánh giá LLM.",
    scopeOut:
      "Trí tuệ chung AGI; an toàn–can thiệp đạo hàm mô hình (align bài riêng); benchmark lập trình/code không gắn khung tâm lý học.",
    keywords: ["Theory of Mind", "Kosinski", "Ullman", "psychometrics", "IRT", "đo năng lực LLM", "giả định sai"],
    seedSources: [
      { title: "Theory of mind may have spontaneously emerged in large language models (Kosinski, PNAS 2023)", doi: null, why: "Luận đề ToM của LLM" },
      { title: "Large language models fail on trivial alterations to theory-of-mind tasks (Ullman)", doi: null, why: "Phản luận trực tiếp Kosinski" },
    ],
    productType: "quick",
  },
  {
    code: `PSYCH-${MM}-4`,
    title: "LLM như mô phỏng con người: silicon sampling và cognitive offloading",
    domain: "social",
    part: "Phần 3b — LLM × tâm lý học (vai trò xã hội)",
    researchQuestions: [
      { q: "Silicon sampling (Argyle 2023): câu trả lời của LLM điều kiện theo persona phản ánh được phân phối quan điểm của con người ở mức nào, và những thiên lệch nào là hệ thống (lệch khung, đồng nhất hóa nhóm)?", type: "dự báo" },
      { q: "Cognitive offloading — chuyển việc nhớ và suy nghĩ sang LLM — ảnh hưởng thế nào tới trí nhớ và khả năng suy nghĩ độc lập của người dùng, và điều kiện nào làm ảnh hưởng nặng hoặc nhẹ?", type: "nhân quả" },
    ],
    scopeIn:
      "LLM trong vai mô phỏng chủ thể xã hội và công cụ nhận thức: silicon sampling cho nghiên cứu khảo sát, điều kiện theo persona; hiệu ứng cognitive offloading lên nhận thức người dùng (trí nhớ, phán đoán độc lập).",
    scopeOut:
      "Chiến dịch thay thế hoàn toàn khảo sát thực địa; tranh luận học thuật gia tong; ảnh hưởng nghề nghiệp dài hạn ngoài nhận thức cá nhân.",
    keywords: ["silicon sampling", "Argyle", "persona", "cognitive offloading", "trí nhớ", "khảo sát mô phỏng"],
    seedSources: [
      { title: "Out of One, Many: Using Language Models to Simulate Human Samples (Argyle et al., Political Analysis 2023)", doi: null, why: "Bài khai sinh khái niệm silicon sampling" },
    ],
    productType: "quick",
  },
]

const MILESTONES = [
  { name: "TB duyệt charter (Cổng 1)", target: "T+0", done: false },
  { name: "Nạp & chấm nguồn", target: "T+1 tuần", done: false },
  { name: "Viết & đóng gói bài quick", target: "T+2 tuần", done: false },
]

try {
  const created = []
  for (const c of charters) {
    const exists = await db.project.findUnique({ where: { code: c.code }, select: { id: true } })
    if (exists) {
      console.log(`BỎ QUA (đã có): ${c.code}`)
      continue
    }
    const project = await db.project.create({
      data: {
        id: uuidv4(),
        code: c.code,
        title: c.title,
        researchQuestions: c.researchQuestions,
        scopeIn: c.scopeIn,
        scopeOut: c.scopeOut,
        keywords: c.keywords,
        productType: c.productType,
        seedSources: c.seedSources,
        milestones: MILESTONES,
        llmBudget: 40,
        status: "pending_gate1",
        domain: c.domain,
        charterNote: `${ORIGIN} — ${c.part}. Charter soạn sẵn từ thảo luận với TB, chờ TB duyệt hoặc chỉnh sửa trước khi duyệt (KHÔNG tự duyệt).`,
      },
    })
    await db.gateDecision.create({
      data: {
        id: uuidv4(),
        gate: 1,
        entityId: project.id,
        decision: "pending",
        note: "Chuyển từ thảo luận Tâm lý học × ML với TB — soạn sẵn, chờ TB duyệt (Cổng 1)",
      },
    })
    created.push(c.code)
    console.log(`ĐÃ CHÈN: ${c.code} — ${c.title}`)
  }
  console.log(`Tổng: ${created.length} charter mới, ${charters.length - created.length} bỏ qua (idempotent)`)
} catch (e) {
  console.error("ERR", e.message?.slice(0, 400))
} finally {
  await db.$disconnect()
}
