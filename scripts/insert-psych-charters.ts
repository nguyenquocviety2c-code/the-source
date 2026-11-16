// Nhập 13 charter "Tâm lý học × ML" từ thảo luận TB × trợ lý (16/11/2026) vào Cổng 1
// Giữ nguyên logic của Scout.insertCharters: Project pending_gate1 + GateDecision pending (KHÔNG duyệt thay TB)
import { PrismaClient } from "@prisma/client"
import { randomUUID } from "crypto"

const db = new PrismaClient()

type RQ = { q: string; type: string }
type Seed = { title: string; doi: string | null; why: string }
type MS = { name: string; target: string; done: boolean }
type Proposal = {
  code: string; title: string; domain: string; charterNote: string;
  researchQuestions: RQ[]; scopeIn: string; scopeOut: string; keywords: string[];
  productType: "quick" | "deep"; seedSources: Seed[]; milestones: MS[]
}

const ms = (): MS[] => [
  { name: "Tổng quan tài liệu và chốt khung câu hỏi", target: "T+1 tuần", done: false },
  { name: "Bản nháp EN qua chuỗi agent", target: "T+2 tuần", done: false },
  { name: "Kiểm định trích dẫn + chấm + đóng gói Cổng 2", target: "T+3 tuần", done: false },
]

const NOTE = "Đề xuất từ thảo luận TB × trợ lý về Tâm lý học × ML (16/11/2026)"

const proposals: Proposal[] = [
  {
    code: "CSS-2026-11-2",
    title: "Từ quy tắc Hebb đến backpropagation: di sản tâm lý học sống trong mạng nơ-ron nhân tạo",
    domain: "social",
    productType: "quick",
    charterNote: `${NOTE} — truy lại mạch ý tưởng: mạng nơ-ron nhân tạo khởi nguồn từ quy tắc Hebb 1949 và mô hình thị giác; tách biệt phần nào là di sản tâm lý học thật, phần nào đã rời khỏi logic sinh học.`,
    researchQuestions: [
      { q: "Quy tắc Hebb (1949) và backpropagation hội tụ ở nguyên lý nào khi học biểu diễn, và khác nhau ở điểm mấu chốt nào — khác biệt đó mang tính kỹ thuật hay nguyên lý?", type: "mô tả" },
      { q: "Vì sao các nỗ lực thay backprop bằng học Hebbian thuần túy (học cục bộ) chậm được theo dõi — giới hạn của tính cục bộ nằm ở đâu?", type: "nhân quả" },
    ],
    scopeIn: "Lịch sử ý tưởng Hebb → Perceptron → backprop → feedback alignment; so sánh cơ chế học cục bộ và toàn cục",
    scopeOut: "Kỹ thuật huấn luyện cụ thể của các model ngôn ngữ hiện đại; thần kinh học tính toán chi tiết",
    keywords: ["hebbian learning", "backpropagation", "perceptron", "local learning", "feedback alignment", "lịch sử AI", "khoa học nhận thức"],
    seedSources: [
      { title: "The Perceptron: A Probabilistic Model for Information Storage and Organization in the Brain (Rosenblatt, 1958)", doi: "10.1037/h0042519", why: "Mốc đầu tiên mô hình hoá học theo tâm lý học thị giác" },
      { title: "Random synaptic feedback weights support error backpropagation for deep learning (Lillicrap et al., 2016)", doi: "10.1038/ncomms13276", why: "Cầu nối học cục bộ kiểu Hebb và backprop" },
      { title: "The Organization of Behavior (Hebb, 1949)", doi: null, why: "Văn bản gốc quy tắc Hebb" },
    ],
    milestones: ms(),
  },
  {
    code: "CSS-2026-11-3",
    title: "Học củng cố và học tăng cường: hai cái tên, một bài toán phần thưởng?",
    domain: "social",
    productType: "deep",
    charterNote: `${NOTE} — xuất phát từ thắc mắc của TB về hai thuật ngữ; làm rõ mối quan hệ cha–con giữa điều kiện hoá hành vi (Skinner, Rescorla–Wagner) và RL hiện đại, chỗ nào hội tụ, chỗ nào RL đã ra ngoài phạm vi tâm lý học.`,
    researchQuestions: [
      { q: "Rescorla–Wagner và TD-learning khác nhau về giả định dự báo phần thưởng ở đâu, và cùng tái hiện được hiện tượng học nào của động vật?", type: "mô tả" },
      { q: "Khi phần thưởng đến trễ, từng mô hình dự báo hành vi tích luỹ khác nhau ra sao — bằng chứng thực nghiệm nào phân biệt được hai truyền thống?", type: "nhân quả" },
      { q: "Off-policy learning và function approximation đưa RL ra ngoài phạm vi điều kiện hoá có thể kiểm chứng ở chỗ nào?", type: "dự báo" },
    ],
    scopeIn: "Điều kiện hoá cổ điển/tiện operant, Rescorla–Wagner, TD-learning, Q-learning; bằng chứng thực nghiệm trên động vật và người",
    scopeOut: "Ứng dụng RL cho robot/game ở khía cạnh kỹ thuật điều khiển thuần túy",
    keywords: ["operant conditioning", "reinforcement learning", "rescorla-wagner", "temporal difference", "skinner", "phần thưởng", "học dự đoán"],
    seedSources: [
      { title: "A theory of Pavlovian conditioning: Variations in the effectiveness of reinforcement (Rescorla & Wagner, 1972)", doi: null, why: "Nền tảng toán học của học dự đoán phần thưởng" },
      { title: "Learning to predict by the methods of temporal differences (Sutton, 1988)", doi: null, why: "Cột mốc TD-learning kế thừa trực tiếp" },
      { title: "Reinforcement Learning: An Introduction (Sutton & Barto, 2018)", doi: null, why: "Tổng quan chuẩn gồm chương lịch sử tâm lý học" },
    ],
    milestones: ms(),
  },
  {
    code: "CSS-2026-11-4",
    title: "Chú ý của con người và attention của Transformer: cùng chữ, khác cơ chế",
    domain: "social",
    productType: "quick",
    charterNote: `${NOTE} — khái niệm attention được vay từ tâm lý học nhận thức rồi bị đổi nghĩa; đối chiếu hai cơ chế để thấy cùng một chữ nhưng bản chất khác nhau.`,
    researchQuestions: [
      { q: "Cơ chế attention của Transformer tái tạo được hiện tượng chú ý chọn lọc nào của con người, và hiện tượng nào về nguyên lý không thể mô phỏng (chú ý có mục đích, điều tiết từ nhiệm vụ)?", type: "nhân quả" },
      { q: "Cuộc vay mượn khái niệm 'attention' từ tâm lý học sang ML làm thay đổi nghĩa khái niệm gốc theo cách nào?", type: "mô tả" },
    ],
    scopeIn: "Chú ý chọn lọc/tập trung/chia sẻ trong tâm lý học nhận thức; self-attention, multi-head; nghiên cứu đối chiếu hai bên",
    scopeOut: "Kiến trúc Transformer chi tiết phục vụ kỹ thuật triển khai",
    keywords: ["selective attention", "transformer", "self-attention", "tâm lý học nhận thức", "vay mượn khái niệm", "cognitive modeling"],
    seedSources: [
      { title: "Attention Is All You Need (Vaswani et al., 2017)", doi: "10.48550/arXiv.1706.03762", why: "Bài gốc cơ chế attention của Transformer" },
      { title: "A taxonomy of external and internal attention (Chun, Golomb & Turk-Browne, 2011)", doi: null, why: "Khung phân loại chú ý của tâm lý học" },
    ],
    milestones: ms(),
  },
  {
    code: "CSS-2026-11-5",
    title: "RLHF: nhúng tâm lý học ưa thích của con người vào trong AI",
    domain: "social",
    productType: "quick",
    charterNote: `${NOTE} — RLHF về bản chất là mô hình hoá sự ưa thích người; soi chiếu bằng tâm lý học quyết định thì thấy reward model đứng trên những giả định dễ gãy (bắc cầu, bất biến framing).`,
    researchQuestions: [
      { q: "Sự ưa thích của con người vi phạm tính bắc cầu và phụ thuộc framing — những vi phạm đó làm méo reward model của RLHF qua cơ chế nào?", type: "nhân quả" },
      { q: "Điều gì xảy ra với hành vi model khi reward model học từ người đánh giá không nhất quán — goodhart là hệ quả tất nhiên hay có thể neo giữ?", type: "dự báo" },
    ],
    scopeIn: "InstructGPT/RLHF, học ưa thích, tâm lý học quyết định (framing, bắc cầu), goodhart",
    scopeOut: "Chi tiết hạ tầng huấn luyện thang lớn; alignment ở khía cạnh an toàn vĩ mô",
    keywords: ["RLHF", "reward model", "human preference", "framing effect", "goodhart", "preference learning", "tâm lý học quyết định"],
    seedSources: [
      { title: "Training language models to follow instructions with human feedback (Ouyang et al., 2022)", doi: "10.48550/arXiv.2203.02155", why: "Bài gốc RLHF cho ngôn ngữ" },
      { title: "Deep reinforcement learning from human preferences (Christiano et al., 2017)", doi: "10.48550/arXiv.1706.03741", why: "Khung học ưa thích sớm nhất" },
      { title: "Prospect Theory: An Analysis of Decision under Risk (Kahneman & Tversky, 1979)", doi: null, why: "Nền tảng tâm lý học về lệch framing" },
    ],
    milestones: ms(),
  },
  {
    code: "HEALTH-2026-11",
    title: "Digital phenotyping: điện thoại đọc vị sức khoẻ tâm thần được đến đâu?",
    domain: "life",
    productType: "deep",
    charterNote: `${NOTE} — hướng lớn nhất của tâm lý học dùng ML: cảm biến thụ động dự báo trầm cảm/lo âu; đánh giá bằng chứng dự báo và giới hạn triển khai thật (độ trễ, cá nhân biệt hóa).`,
    researchQuestions: [
      { q: "Tín hiệu cảm biến thụ động nào (vận động, giấc ngủ, kiểu dùng máy) dự báo tái phát trầm cảm ổn nhất trong các nghiên cứu theo dõi dọc, và ổn đến đâu giữa các cá nhân?", type: "dự báo" },
      { q: "Độ trễ tín hiệu so với trạng thái lâm sàng làm méo dự báo thế nào — mô hình phải học sớm bao nhiêu ngày trước để còn giá trị can thiệp thật?", type: "nhân quả" },
    ],
    scopeIn: "Cảm biến smartphone/wearable, dự báo trầm cảm-lo âu, nghiên cứu dọc, độ trễ và giá trị can thiệp",
    scopeOut: "Chẩn đoán lâm sàng chính thức; can thiệp điều trị bằng app",
    keywords: ["digital phenotyping", "trầm cảm", "smartphone sensing", "passive sensing", "mental health prediction", "longitudinal"],
    seedSources: [
      { title: "Digital Phenotyping: Technology for a New Science of Behavior (Insel, 2017)", doi: null, why: "Bài định khung digital phenotyping như một ngành mới" },
      { title: "Digital phenotyping: scaling the scientific study of behavior (Onnela & Rauch)", doi: null, why: "Tổng quan phương pháp cảm biến hành vi" },
    ],
    milestones: ms(),
  },
  {
    code: "HEALTH-2026-11-2",
    title: "Lời nói trong phòng trị liệu dưới kính lúp NLP: đặc trưng ngôn ngữ nào dự báo kết cục?",
    domain: "life",
    productType: "quick",
    charterNote: `${NOTE} — phân tích hàng trăm nghìn phiên trị liệu bằng NLP là mảng computational psychiatry đang lớn; tìm hiểu đặc trưng ngôn ngữ nào bền và kết cục nào dự báo được.`,
    researchQuestions: [
      { q: "Đặc trưng ngôn ngữ nào ở phiên trị liệu đầu tiên (đại nhân xưng, chức năng từ, liên kết từ) dự báo gắn bó và kết cục trị liệu?", type: "dự báo" },
      { q: "Bằng chứng từ liệu pháp trò chuyện thuần túy có khác trị liệu nhận thức-hành vi không — đặc trưng dự báo khác nhau ở nhóm nào?", type: "nhân quả" },
    ],
    scopeIn: "NLP hội thoại trị liệu, đại nhân xưng, liên kết ngôn ngữ, dự báo gắn bó/kết cục",
    scopeOut: "Chatbot trị liệu bằng AI; đạo đức lâm sàng sâu",
    keywords: ["psycholinguistics", "trị liệu", "NLP", "alliance prediction", "conversation analysis", "computational psychiatry"],
    seedSources: [
      { title: "Computational analysis of therapeutic language (Imel et al.)", doi: null, why: "Tổng quan mảng phân tích ngôn ngữ trị liệu" },
      { title: "Linguistic and word use markers of depression (Rude et al.)", doi: null, why: "Bằng chứng sớm về ngôn ngữ và trầm cảm" },
    ],
    milestones: ms(),
  },
  {
    code: "HEALTH-2026-11-3",
    title: "Mô hình dự báo rủi ro lâm sàng chính xác mà vô dụng: bài toán tỷ lệ nền và ngưỡng",
    domain: "life",
    productType: "quick",
    charterNote: `${NOTE} — nghịch lý AUC cao nhưng vô dụng phòng khám: tỷ lệ nền thấp làm precision sụp; dùng dự báo tự sát làm ca điển hình cho mọi mô hình rủi ro lâm sàng.`,
    researchQuestions: [
      { q: "Vì sao mô hình dự báo đạt AUC cao vẫn dịch thành giá trị lâm sàng thấp — tỷ lệ nền và ngưỡng quyết định kẹt ở cấp nào của bài toán?", type: "nhân quả" },
      { q: "Điều kiện nào về ngưỡng, thời điểm, chi phí giả âm/giả dương khiến mô hình rủi ro lâm sàng trở nên có ích thay vì chỉ chính xác thống kê?", type: "dự báo" },
    ],
    scopeIn: "Dự báo rủi ro tự sát, xác định lại ngưỡng, tỷ lệ nền, decision curve analysis",
    scopeOut: "Mô hình hoá chi tiết từng thuật toán dự báo",
    keywords: ["suicide prediction", "base rate", "threshold", "clinical decision making", "AUC", "calibration", "decision curve"],
    seedSources: [
      { title: "Prediction Models of Suicide Attempts and Deaths: A Systematic Review and Meta-analysis (Belsher et al., 2019)", doi: null, why: "Tổng quan hệ thống về dự báo tự sát" },
      { title: "Risk factors for suicidal thoughts and behaviors: A meta-analysis of 50 years of research (Franklin et al., 2017)", doi: null, why: "Tổng hợp 50 năm nghiên cứu rủi ro" },
    ],
    milestones: ms(),
  },
  {
    code: "CAUSAL-2026-11-2",
    title: "Tâm thần như mạng triệu chứng: mạng nhân quả và bài toán can thiệp đỉnh trung tâm",
    domain: "formal",
    productType: "deep",
    charterNote: `${NOTE} — network psychometrics (Borsboom) thay đổi cách nghĩ về chẩn đoán tâm thần: từ 'bệnh ẩn underneath' sang mạng triệu chứng nhân quả; câu hỏi lớn nhất là liệu can thiệp vào đỉnh trung tâm có làm sập mạng không.`,
    researchQuestions: [
      { q: "Nếu triệu chứng là mạng nhân quả, can thiệp vào đỉnh trung tâm nhất có thực sự làm sụp mạng không — bằng chứng nhân quả (thử nghiệm, công cụ biến) ủng hộ đến đâu so với thuần tương quan?", type: "nhân quả" },
      { q: "Mạng triệu chứng và mô hình biến tiềm ẩn (reflective) khác nhau ở giả định nào, và giả định đó được kiểm tra thế nào bằng dữ liệu bảng và can thiệp?", type: "mô tả" },
    ],
    scopeIn: "Network psychometrics, centrality, mạng nhân quả triệu chứng, thử nghiệm can thiệp triệu chứng",
    scopeOut: "Chẩn đoán lâm sàng quy trình; DSM tranh luận phân loại chi tiết",
    keywords: ["network psychometrics", "Borsboom", "psychopathology", "centrality", "causal graph", "triệu chứng", "intervention"],
    seedSources: [
      { title: "Network analysis of multivariate data in psychological science (Borsboom et al., 2021)", doi: "10.1038/s43586-021-00055-w", why: "Tổng quan chuẩn của mạng tâm lý học" },
      { title: "Comorbidity: A network perspective (Cramer et al., 2010)", doi: null, why: "Bài gốc xem bệnh đồng diễn qua lăng kính mạng" },
    ],
    milestones: ms(),
  },
  {
    code: "CSS-2026-12-2",
    title: "Lý thuyết tâm trí của LLM: năng lực thật hay artifact của phép đo tâm lý?",
    domain: "social",
    productType: "deep",
    charterNote: `${NOTE} — tranh cãi sống: Kosinski cho rằng GPT có lý thuyết tâm trí, Ullman chỉ cần đổi vài từ là gãy bài đo; đào sâu xem đường ranh giới vượt/gãy nói lên điều gì về năng lực và về chính phép đo tâm lý học.`,
    researchQuestions: [
      { q: "Những biến đổi ngôn ngữ nào làm LLM vượt hoặc gãy bài đo lý thuyết tâm trí — đường ranh giới đó nói về năng lực model hay về việc phép đo tâm lý bị rò rỉ vào dữ liệu huấn luyện?", type: "nhân quả" },
      { q: "Cách nào về nguyên lý phân biệt được 'mô phỏng suy luận về tâm trí người khác' và 'có cơ chế suy luận về tâm trí' ở hệ thống ngôn ngữ?", type: "mô tả" },
    ],
    scopeIn: "Bài đo ToM (Sally-Anne, false belief, FauxPas), các biến đổi nhiễu của Ullman, tranh cãi Kosinski; cơ chế tổng quát hoá",
    scopeOut: "Ý thức máy; triết lý tâm trí thuần túy",
    keywords: ["theory of mind", "LLM", "false belief", "Kosinski", "Ullman", "measurement artifact", "benchmark contamination"],
    seedSources: [
      { title: "Evaluating Large Language Models in Theory of Mind Tasks (Kosinski, 2023, arXiv:2302.02083)", doi: null, why: "Bài báo gốc mở đầu tranh cãi" },
      { title: "Large Language Models Fail on Trivial Alterations to Theory-of-Mind Tasks (Ullman, 2023, arXiv:2302.08399)", doi: null, why: "Phê phán bằng biến đổi nhiễu" },
    ],
    milestones: ms(),
  },
  {
    code: "CSS-2026-12-3",
    title: "Silicon sampling: LLM mô phỏng người trả lời khảo sát — thay được mẫu thật ở đâu?",
    domain: "social",
    productType: "deep",
    charterNote: `${NOTE} — hướng đang được tranh luận mạnh trong computational social science: dùng LLM làm 'mẫu người giả'; xác định loại câu hỏi thay được và loại không, và điều kiện thu hẹp khoảng cách.`,
    researchQuestions: [
      { q: "Câu trả lời của LLM khi vào vai người khảo sát lệch theo nhân khẩu học theo quy luật nào, và điều kiện tạo mẫu (prompt, nhiệt độ, persona) thu hẹp được bao nhiêu khoảng cách với mẫu người thật?", type: "nhân quả" },
      { q: "Loại câu hỏi khảo sát nào silicon sample thay được (điều tra mô tả quan điểm) và loại nào không (cảm xúc, hành vi nhạy cảm, thiểu số)?", type: "dự báo" },
    ],
    scopeIn: "Argyle 'Out of One, Many', mô phỏng nhân khẩu học, so sánh với dữ liệu khảo sát thật (ANES, GSS)",
    scopeOut: "Dùng LLM thay người trong thử nghiệm lâm sàng; tổng quát hoá ra mọi loại khảo sát",
    keywords: ["silicon sampling", "LLM simulation", "survey methodology", "persona prompting", "computational social science", "ANES"],
    seedSources: [
      { title: "Out of One, Many: Using Language Models to Simulate Human Samples (Argyle et al., 2023)", doi: "10.1017/pan.2023.6", why: "Bài gốc silicon sampling" },
      { title: "Homo Silicus: Large Language Models as simulated economic agents (Horton, 2023)", doi: null, why: "Mở rộng sang kinh tế học hành vi" },
    ],
    milestones: ms(),
  },
  {
    code: "EDU-2026-11",
    title: "Cognitive offloading: giao việc ghi nhớ cho AI thì nhận thức con người mất gì, giữ gì?",
    domain: "applied",
    productType: "quick",
    charterNote: `${NOTE} — kế thừa dòng 'Google effect' (Sparrow 2011), giờ đặt câu hỏi cho thời AI: loại giao việc nào làm suy giảm năng lực, loại nào chỉ tăng hiệu suất mà không mất nền tảng.`,
    researchQuestions: [
      { q: "Giao việc ghi nhớ/suy luận cho AI làm suy giảm năng lực nào của người dùng, và suy giảm phụ thuộc kiểu dùng (tra cứu vs làm thay toàn bộ) ra sao?", type: "nhân quả" },
      { q: "Điều kiện thiết kế nào (ép giải thích trước khi nhận đáp án, tắt công cụ sau khi học) dự báo được việc giữ năng lực?", type: "dự báo" },
    ],
    scopeIn: "Cognitive offloading, Google effect, thí nghiệm trí nhớ có/không có công cụ, thiết kế công cụ học tập",
    scopeOut: "Chính sách giáo dục vĩ mô; đánh giá học sinh quy mô quốc gia",
    keywords: ["cognitive offloading", "google effect", "transactive memory", "AI in education", "retrieval practice", "tool design"],
    seedSources: [
      { title: "Google Effects on Memory: Cognitive Consequences of Having Information at Our Fingertips (Sparrow, Liu & Wegner, 2011)", doi: "10.1126/science.1207745", why: "Thí nghiệm gốc về offloading thông tin" },
      { title: "Cognitive offloading (Risko & Gilbert, 2016)", doi: null, why: "Khung lý thuyết tổng quan offloading" },
    ],
    milestones: ms(),
  },
  {
    code: "AUDIT-2026-11",
    title: "Đo LLM bằng trắc nghiệm học: lý thuyết IRT thay điểm benchmark phẳng",
    domain: "applied",
    productType: "quick",
    charterNote: `${NOTE} — dùng psychometrics 100 năm tuổi (IRT) để chấm LLM thay cho điểm benchmark phẳng; hướng rất hợp tinh thần các đề tài AUDIT của THE SOURCE — soi cấu trúc năng lực thay vì chỉ tổng điểm.`,
    researchQuestions: [
      { q: "Chấm LLM theo thang IRT làm lộ thứ bậc năng lực và cấu trúc lỗi gì mà điểm benchmark phẳng che khuất?", type: "nhân quả" },
      { q: "Bộ năng lực đo bằng IRT có ổn định qua các phiên bản model không — và dự báo được gì về model sau trước khi ra mắt?", type: "dự báo" },
    ],
    scopeIn: "Item Response Theory, chấm năng lực theo thang, so sánh với benchmark, độ ổn định qua phiên bản",
    scopeOut: "Xây dựng bộ đề thi cho người; đánh giá con người bằng AI",
    keywords: ["IRT", "psychometrics", "LLM evaluation", "benchmark", "item difficulty", "ability estimation", "model comparison"],
    seedSources: [
      { title: "Item Response Theory for Psychologists (Embretson & Reise, 2000)", doi: null, why: "Tài liệu chuẩn IRT" },
      { title: "AI and the Everything in the Whole Wide World Benchmark (Raji et al., 2021)", doi: null, why: "Phê phán tư duy benchmark phẳng" },
    ],
    milestones: ms(),
  },
  {
    code: "CSS-2026-12-4",
    title: "Tin máy hơn người: algorithm aversion, calibration và anthropomorphism",
    domain: "social",
    productType: "quick",
    charterNote: `${NOTE} — hướng 'đứng giữa': tâm lý học của chính người dùng AI — vì sao tin/nghi lời máy khác lời người ở cùng độ chính xác, và anthropomorphism khi nào có lợi khi nào hại.`,
    researchQuestions: [
      { q: "Ở độ chính xác bằng nhau, tín hiệu nào (giọng tự nhiên, thừa nhận sai, nhãn 'AI') làm tăng hoặc giảm niềm tin vào lời máy so với lời người?", type: "nhân quả" },
      { q: "Anthropomorphism dự báo hành vi tin cậy nào có lợi và cái nào có hại cho người dùng — biên nào nên được thiết kế chặn lại?", type: "dự báo" },
    ],
    scopeIn: "Algorithm aversion/appreciation, niềm tin calibrate, anthropomorphism, thí nghiệm A/B tín hiệu",
    scopeOut: "Quy định pháp lý về AI; an toàn hệ thống cấp hạ tầng",
    keywords: ["algorithm aversion", "trust in AI", "anthropomorphism", "calibration", "human-AI interaction", "decision confidence"],
    seedSources: [
      { title: "Algorithm Aversion: People Erroneously Avoid Algorithms After Seeing Them Err (Dietvorst et al., 2015)", doi: "10.1037/xge0000033", why: "Bài gốc về né tránh thuật toán" },
      { title: "Algorithm appreciation: People rely on algorithms more as they err more (Logg et al., 2019)", doi: null, why: "Bằng chứng ngược chiều: tin máy nhiều hơn" },
    ],
    milestones: ms(),
  },
]

async function main() {
  const runId = randomUUID()
  await db.agentRun.create({
    data: {
      id: runId,
      agentRole: "scout",
      action: "propose_charters",
      resultSummary: `13 charter "Tâm lý học × ML" từ thảo luận TB × trợ lý (16/11): ${proposals.map((p) => p.code).join(", ")}`,
    },
  })
  const inserted: string[] = []
  for (const p of proposals) {
    const exists = await db.project.findUnique({ where: { code: p.code } })
    if (exists) continue // idempotent theo code
    const project = await db.project.create({
      data: {
        id: randomUUID(),
        code: p.code,
        title: p.title,
        researchQuestions: p.researchQuestions,
        scopeIn: p.scopeIn,
        scopeOut: p.scopeOut,
        keywords: p.keywords,
        seedSources: p.seedSources,
        milestones: p.milestones,
        llmBudget: 40,
        productType: p.productType,
        status: "pending_gate1",
        domain: p.domain,
        charterNote: p.charterNote,
      },
    })
    await db.gateDecision.create({
      data: { id: randomUUID(), gate: 1, entityId: project.id, decision: "pending", note: `Đề xuất từ thảo luận TB × trợ lý (16/11) — run ${runId.slice(0, 8)}` },
    })
    inserted.push(p.code)
  }
  console.log(`Đã chèn ${inserted.length}/13 charter vào Cổng 1:`)
  for (const c of inserted) console.log(" -", c)
  const pending = await db.gateDecision.count({ where: { gate: 1, decision: "pending" } })
  console.log("Tổng chờ Cổng 1:", pending)
  await db.$disconnect()
}
main()
