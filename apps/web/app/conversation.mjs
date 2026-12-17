// Only correct known query terms. Keep the original question for entity matching.
const corrections = new Map(
  Object.entries({
    revnue: "revenue",
    reveneu: "revenue",
    reveneue: "revenue",
    revenu: "revenue",
    reveune: "revenue",
    revenuw: "revenue",
    revenye: "revenue",
    reveue: "revenue",
    revinue: "revenue",
    reveunue: "revenue",
    profitt: "profit",
    proft: "profit",
    profiit: "profit",
    profut: "profit",
    profilts: "profits",
    porfit: "profit",
    margn: "margin",
    marign: "margin",
    margine: "margin",
    salse: "sales",
    saels: "sales",
    saless: "sales",
    prodcut: "product",
    produts: "products",
    produt: "product",
    catagory: "category",
    categoery: "category",
    increse: "increase",
    incraese: "increase",
    decrese: "decrease",
    prcie: "price",
    prise: "price",
    buisness: "business",
    bussiness: "business",
    buissness: "business",
    busines: "business",
    wat: "what",
    whats: "what is",
    abt: "about",
    lst: "last",
    dyas: "days",
    dys: "days",
    montth: "month",
  }),
);
export function normalizeQuestion(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/\b[a-z]+\b/g, (w) => corrections.get(w) ?? w)
    .replace(/\s+/g, " ")
    .replace(/^(?:hey+|hi+|hello|please)[,! ]+/, "")
    .replace(/\bwhat['’]s\b/g, "what is");
}
export function conversation(text) {
  const q = text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}%]+/gu, " ")
    .trim()
    .replace(/ (?:bro|buddy|mate|there|vyntora|man)$/, "");
  const definitions = {
    revenue:
      "Revenue is the total value of sales before costs. I calculate it by adding up units sold times selling price for each sale.",
    "gross profit":
      "Gross profit is revenue minus the cost of goods sold. It excludes operating expenses.",
    "gross margin":
      "Gross margin is gross profit divided by revenue, expressed as a percentage.",
  };
  const term = q.match(
    /^(?:what is|whats|what s|define|explain) (revenue|gross profit|gross margin)$/,
  )?.[1];
  if (term) return definitions[term];
  if (
    /^(hi+|hey+|he+y|hell+o+|helo|hlo|hii|hiya|good (morning|evening|afternoon)|yo|👋)$/.test(
      q,
    ) ||
    text.trim() === "👋"
  )
    return "Hey! What would you like to know about your business today?";
  if (
    /^(?:hey |hi |hello )?(how are (you|u)( doing)?|how s it going|how r u|what s up|whats up)$/.test(
      q,
    )
  )
    return "I’m doing well, thanks! How can I help?";
  if (
    /^(?:ok |okay )?(thank you|thanks+|thank u|thx|ty|tq|thankyou)( so much| a lot)?$/.test(
      q,
    )
  )
    return "You’re welcome!";
  if (/^(ok+|okay|cool|great|got it|nice|awesome|sounds good)$/.test(q))
    return "Got it. I’m here if you have another question.";
  if (/^(bye|goodbye|see you)$/.test(q)) return "See you later!";
  if (
    /^(help|who are you|what can you do|can you help me|how do i use this)$/.test(
      q,
    )
  )
    return "I’m Vyntora. I can compare sales, find answers in workspace documents, or test a pricing change. Try “Which product earned the most profit?”";
  if (q === "നമസ്കാരം")
    return "നമസ്കാരം! നിങ്ങളുടെ ബിസിനസിനെക്കുറിച്ച് എന്താണ് അറിയേണ്ടത്?";
  if (q === "नमस्ते") return "नमस्ते! अपने व्यवसाय के बारे में क्या जानना चाहेंगे?";
  if (q === "வணக்கம்")
    return "வணக்கம்! உங்கள் வணிகத்தைப் பற்றி என்ன தெரிந்துகொள்ள விரும்புகிறீர்கள்?";
  return null;
}
export function lastAnalysis(turns, current) {
  return turns
    .slice(Math.max(0, turns.indexOf(current)))
    .find((t) => t.params?.metric);
}

// Let the model explain concepts, but never substitute its prose for report totals.
export function canUseChat(q, params) {
  if (params.docs) return false;
  if (!params.metric) return true;
  if (
    /\b(my|our|report|total|last|this|today|yesterday|show|highest|lowest|compare|days?)\b/.test(
      q,
    )
  )
    return false;
  return /^(what (is|does)|define|explain|how (to|can|do|should)|give me tips|why is)\b/.test(
    q,
  );
}

// Keep broad coaching requests separate from requests for report figures.
export function businessHelp(text) {
  const q = normalizeQuestion(text).replace(/[^a-z0-9%]+/g, " ").trim();
  if (/^(?:(?:can|could|would) (?:you|u) |i (?:need|want|would like) |i m looking for )?(?:some |a little )?(?:help|advice|guidance|support|tips)(?: me)?(?: (?:in|with|on|for|about))?(?: (?:my|our|a|small|new|online))* business(?: please)?$/.test(q) ||
      /^(?:i (?:need|want) (?:some )?help|(?:i need )?business (?:help|advice|tips)|help me|how (?:can|do) i (?:grow|improve|start) (?:my|a) business)$/.test(q))
    return "Of course. What do you sell, and what’s your biggest challenge right now — finding customers, setting prices, or improving profit?";
  if (/^(?:finding|getting|attracting|find|get) (?:more |new )?customers$/.test(q))
    return "Start by asking your last five customers how they found you. Test one offer on the channel they mention most and track how many enquiries become sales. Where do you currently reach customers?";
  if (/^(?:setting prices|pricing|how to price my products)$/.test(q))
    return "Start with your cost per unit and the gross margin you want. For example, a ₹70 cost and a 30% gross margin mean a ₹100 price. What does one unit cost you?";
  if (/^(?:improving|improve|increasing|increase) (?:my |our )?profits?$/.test(q))
    return "Compare gross margin and units sold by product. A high-volume item with a thin margin is a good place to test a small price change. Which product should we look at?";
  return null;
}
