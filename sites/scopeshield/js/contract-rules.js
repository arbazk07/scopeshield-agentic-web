// Deterministic 12-rule freelance & remote software contract risk scanner.
// Code decides every finding and quotes verbatim excerpts; the model only explains or drafts.

export const CONTRACT_RULES = [
  {
    id: "ip_before_payment",
    title: "IP Transfers Before Full Payment",
    severity: "critical",
    weight: 16,
    detect(text) {
      const hasIp = /(intellectual property|work made for hire|all rights,?\s*title,?\s*and interest|assigns?\s+all\s+(?:rights|ip|deliverables)|ownership of (?:all )?deliverables)/i.exec(text);
      const conditionedOnPayment = /(upon (?:receipt of )?full payment|conditioned (?:upon|on) (?:receipt of )?full payment|once paid in full|only after full payment)/i.test(text);
      if (hasIp && !conditionedOnPayment) {
        return {
          status: "flagged",
          quote: extractSentence(text, hasIp.index),
          summary: "IP ownership transfers without being conditioned on receipt of full payment.",
          suggestedRedline:
            "All intellectual property rights in the final deliverables shall assign to Client strictly upon Contractor's receipt of full and cleared payment for the applicable milestone.",
        };
      }
      return {
        status: "ok",
        quote: hasIp ? extractSentence(text, hasIp.index) : null,
        summary: hasIp
          ? "IP assignment is conditioned on receipt of full payment."
          : "No unconditional IP-before-payment clause detected.",
        suggestedRedline: null,
      };
    },
  },
  {
    id: "unlimited_revisions",
    title: "Unlimited Revisions or Subjective Acceptance",
    severity: "critical",
    weight: 14,
    detect(text) {
      const m = /(unlimited revisions?|as many revisions? as needed|until (?:client is )?(?:fully |completely )?satisfied|at client'?s sole (?:and absolute )?discretion)/i.exec(text);
      if (m) {
        return {
          status: "flagged",
          quote: extractSentence(text, m.index),
          summary: "Open-ended revision or subjective approval language can hold final payment hostage indefinitely.",
          suggestedRedline:
            "Each milestone includes up to two (2) consolidated rounds of revisions against the written specification; acceptance is deemed granted if Client provides no written defect notice within five (5) business days of delivery.",
        };
      }
      return {
        status: "ok",
        quote: null,
        summary: "No unlimited-revision or subjective-discretion trap found.",
        suggestedRedline: null,
      };
    },
  },
  {
    id: "long_payment_terms",
    title: "Delayed Payment Window (> 30 Days)",
    severity: "high",
    weight: 11,
    detect(text) {
      const m = /(net[\s-]*(?:45|60|90|120)|within\s+(?:45|60|90|120)\s+(?:calendar\s+|business\s+)?days\s+of\s+(?:invoice|receipt|acceptance))/i.exec(text);
      if (m) {
        return {
          status: "flagged",
          quote: extractSentence(text, m.index),
          summary: "Payment terms exceed 30 days, creating significant cash-flow and non-payment exposure.",
          suggestedRedline:
            "All invoices are due Net 15 (within 15 calendar days of invoice date) via the agreed payment rail.",
        };
      }
      return {
        status: "ok",
        quote: null,
        summary: "No >30-day Net payment window detected.",
        suggestedRedline: null,
      };
    },
  },
  {
    id: "missing_kill_fee",
    title: "Unilateral Termination Without Kill Fee",
    severity: "high",
    weight: 11,
    detect(text) {
      const term = /(terminate (?:this agreement )?(?:at any time|for convenience|without cause|immediately)|may cancel at any time)/i.exec(text);
      const protectedPay = /(kill fee|cancellation fee|all work (?:completed|performed) to date|pro[\s-]?rata|non[\s-]?refundable deposit)/i.test(text);
      if (term && !protectedPay) {
        return {
          status: "flagged",
          quote: extractSentence(text, term.index),
          summary: "Client can cancel mid-project without guaranteeing payment for completed work or a kill fee.",
          suggestedRedline:
            "If Client terminates for convenience, Client shall pay within 10 business days for all work completed to date plus a 20% kill fee on the remaining contracted milestone value.",
        };
      }
      return {
        status: "ok",
        quote: term ? extractSentence(text, term.index) : null,
        summary: term
          ? "Termination clause includes compensation for completed work or a kill fee."
          : "No unilateral uncompensated cancellation clause detected.",
        suggestedRedline: null,
      };
    },
  },
  {
    id: "broad_non_compete",
    title: "Broad Non-Compete or Exclusivity Restriction",
    severity: "high",
    weight: 11,
    detect(text) {
      const m = /(non[\s-]?compete|shall not (?:work for|provide services to|engage with) any (?:competitor|similar|competing)|exclusive services|exclusivity period)/i.exec(text);
      if (m) {
        return {
          status: "flagged",
          quote: extractSentence(text, m.index),
          summary: "Restricts taking other clients in the same industry—disproportionate for an independent contractor.",
          suggestedRedline:
            "Contractor remains free to perform services for other clients provided Contractor strictly protects Client's Confidential Information and does not reuse Client's proprietary code.",
        };
      }
      return {
        status: "ok",
        quote: null,
        summary: "No broad non-compete or contractor exclusivity trap detected.",
        suggestedRedline: null,
      };
    },
  },
  {
    id: "uncapped_liability",
    title: "Uncapped Liability or Broad Indemnification",
    severity: "high",
    weight: 10,
    detect(text) {
      const liab = /(indemnify,? defend,? and hold harmless|unlimited liability|liable for (?:all|any) (?:direct,?\s*)?(?:indirect|consequential|special) damages)/i.exec(text);
      const cap = /(liability (?:shall not exceed|is capped at|limited to) (?:the )?(?:total )?fees paid)/i.test(text);
      if (liab && !cap) {
        return {
          status: "flagged",
          quote: extractSentence(text, liab.index),
          summary: "Broad indemnification or consequential damage liability without a cap tied to fees actually paid.",
          suggestedRedline:
            "Neither party shall be liable for indirect or consequential damages, and Contractor's aggregate liability under this Agreement shall not exceed the total fees actually paid by Client in the preceding 3 months.",
        };
      }
      return {
        status: "ok",
        quote: liab ? extractSentence(text, liab.index) : null,
        summary: "Liability is either capped to fees paid or no uncapped indemnity clause was found.",
        suggestedRedline: null,
      };
    },
  },
  {
    id: "scope_creep_language",
    title: "Open-Ended Scope Creep Language",
    severity: "medium",
    weight: 7,
    detect(text) {
      const m = /(any other (?:tasks|duties|services) (?:as )?(?:requested|assigned)|all related (?:work|tasks|fixes)|including but not limited to anything needed)/i.exec(text);
      if (m) {
        return {
          status: "flagged",
          quote: extractSentence(text, m.index),
          summary: "Catch-all scope language allows adding unpriced features without a change order.",
          suggestedRedline:
            "Services are limited strictly to the written deliverables in Exhibit A. Any additional features or integrations require a mutually signed Change Order specifying updated timeline and fees.",
        };
      }
      return {
        status: "ok",
        quote: null,
        summary: "No open-ended catch-all scope language detected.",
        suggestedRedline: null,
      };
    },
  },
  {
    id: "auto_renewal_trap",
    title: "Automatic Renewal Lock-In",
    severity: "medium",
    weight: 6,
    detect(text) {
      const m = /(automatically renew|auto[\s-]?renew|evergreen term)/i.exec(text);
      if (m) {
        return {
          status: "flagged",
          quote: extractSentence(text, m.index),
          summary: "Contract renews automatically unless cancelled inside a narrow notice window.",
          suggestedRedline:
            "This Agreement shall not automatically renew; any extension requires written confirmation by both parties.",
        };
      }
      return {
        status: "ok",
        quote: null,
        summary: "No auto-renewal lock-in detected.",
        suggestedRedline: null,
      };
    },
  },
  {
    id: "unpaid_expenses_or_tools",
    title: "Contractor Bears All Third-Party & Transfer Fees",
    severity: "medium",
    weight: 5,
    detect(text) {
      const m = /(solely responsible for all (?:expenses|costs|software|api|cloud|bank|wire|transfer) fees|all (?:wire|bank|transfer|transaction) fees (?:shall be |are )?borne by contractor)/i.exec(text);
      if (m) {
        return {
          status: "flagged",
          quote: extractSentence(text, m.index),
          summary: "Shifts third-party cloud/API costs or outgoing wire/platform fees onto the contractor.",
          suggestedRedline:
            "Client provides or reimburses pre-approved third-party cloud/API costs, and each party pays its own bank or payment-rail sending fees (Client covers outgoing wire/platform initiation charges).",
        };
      }
      return {
        status: "ok",
        quote: null,
        summary: "No unfair expense or wire-fee pass-through clause found.",
        suggestedRedline: null,
      };
    },
  },
  {
    id: "mandatory_foreign_arbitration",
    title: "In-Person Foreign Jurisdiction or Arbitration",
    severity: "medium",
    weight: 4,
    detect(text) {
      const m = /(exclusive jurisdiction of the courts of|binding arbitration (?:held )?in\s+[A-Z][a-z]+)/.exec(text);
      const remoteOk = /(remote|video conference|online arbitration)/i.test(text);
      if (m && !remoteOk) {
        return {
          status: "flagged",
          quote: extractSentence(text, m.index),
          summary: "Requires litigating or arbitrating in a foreign venue without allowing remote proceedings.",
          suggestedRedline:
            "Any dispute shall first be addressed through good-faith mediation, and any binding arbitration may be conducted remotely via video conference.",
        };
      }
      return {
        status: "ok",
        quote: null,
        summary: "No restrictive in-person foreign venue clause detected.",
        suggestedRedline: null,
      };
    },
  },
  {
    id: "missing_late_fee",
    title: "Missing Late-Payment Interest & Pause Right",
    severity: "medium",
    weight: 3,
    detect(text) {
      const hasLate = /(late (?:fee|interest|charge)|interest (?:at|of) \d|suspend (?:work|services) if (?:an )?invoice is (?:overdue|unpaid|past due))/i.test(text);
      if (!hasLate && text.trim().length > 80) {
        return {
          status: "missing_protection",
          quote: null,
          summary: "Contract does not include a late-payment fee or right to pause work on overdue invoices.",
          suggestedRedline:
            "Overdue invoices accrue interest at 1.5% per month, and Contractor may pause ongoing services without penalty if any undisputed invoice remains unpaid 7 days past its due date.",
        };
      }
      return {
        status: "ok",
        quote: null,
        summary: "Late-payment protection is present.",
        suggestedRedline: null,
      };
    },
  },
  {
    id: "missing_milestone_deposit",
    title: "No Upfront Deposit or Milestone Schedule",
    severity: "medium",
    weight: 2,
    detect(text) {
      const hasDeposit = /(upfront deposit|\d+%\s*(?:upfront|deposit|upon signing)|milestone(?:s)?|retainer paid in advance)/i.test(text);
      if (!hasDeposit && text.trim().length > 80) {
        return {
          status: "missing_protection",
          quote: null,
          summary: "No upfront deposit or staged milestone billing found—risks working 100% on credit.",
          suggestedRedline:
            "Payment schedule: 30% non-refundable deposit upon signing, 40% upon staging delivery, and 30% upon final handoff prior to production transfer.",
        };
      }
      return {
        status: "ok",
        quote: null,
        summary: "Upfront deposit or milestone schedule is specified.",
        suggestedRedline: null,
      };
    },
  },
];

function extractSentence(text, index) {
  const startCandidates = [
    text.lastIndexOf("\n", index),
    text.lastIndexOf(". ", index),
  ].filter((i) => i >= 0);
  const start = startCandidates.length ? Math.max(...startCandidates) + 1 : 0;
  const endNewline = text.indexOf("\n", index);
  const endPeriod = text.indexOf(". ", index);
  const ends = [endNewline, endPeriod].filter((i) => i >= 0);
  const end = ends.length ? Math.min(...ends) + 1 : text.length;
  return text.slice(start, end).trim().slice(0, 280);
}

/**
 * Run all 12 deterministic risk checks on contract text.
 *
 * @param {string} contractText
 * @returns {{
 *   riskScore: number,
 *   grade: string,
 *   counts: { critical: number, high: number, medium: number, ok: number },
 *   findings: Array<{ id: string, title: string, severity: string, status: string, weight: number, summary: string, quote: string | null, suggestedRedline: string | null }>
 * }}
 */
export function auditContract(contractText) {
  const text = String(contractText ?? "").trim();
  const findings = CONTRACT_RULES.map((rule) => {
    const res = rule.detect(text);
    return {
      id: rule.id,
      title: rule.title,
      severity: rule.severity,
      weight: rule.weight,
      status: res.status,
      summary: res.summary,
      quote: res.quote,
      suggestedRedline: res.suggestedRedline,
    };
  });

  let riskPoints = 0;
  const counts = { critical: 0, high: 0, medium: 0, ok: 0 };
  for (const f of findings) {
    if (f.status === "ok") {
      counts.ok += 1;
    } else {
      riskPoints += f.weight;
      counts[f.severity] += 1;
    }
  }

  const riskScore = Math.min(100, riskPoints);
  let grade = "A";
  if (riskScore >= 70) grade = "F";
  else if (riskScore >= 50) grade = "D";
  else if (riskScore >= 30) grade = "C";
  else if (riskScore >= 15) grade = "B";

  return { riskScore, grade, counts, findings };
}

export const SAMPLE_CONTRACTS = {
  predatory_agency_sow: {
    id: "predatory_agency_sow",
    label: "High-Risk Fixed-Price SaaS SOW ($4,500)",
    defaultAmountUsd: 4500,
    defaultCurrency: "PKR",
    privateTerms: ["Northstar Digital LLC", "Sarah Jenkins", "Project Falcon"],
    text: `INDEPENDENT CONTRACTOR STATEMENT OF WORK — Project Falcon
Client: Northstar Digital LLC (Contact: Sarah Jenkins, sarah.jenkins@northstardigital.example, +1-415-555-0192)
Fee: $4,500 USD fixed price, payable Net 60 days of final acceptance.

1. Scope of Work: Contractor will build the FastAPI backend, RAG indexing pipeline, and any other tasks as requested by Client during launch.
2. Acceptance & Revisions: Contractor agrees to provide unlimited revisions until Client is completely satisfied at Client's sole discretion.
3. Intellectual Property: Contractor hereby assigns all rights, title, and interest in all deliverables and work made for hire immediately upon creation.
4. Termination: Client may terminate this Agreement at any time for convenience with zero further liability.
5. Fees & Costs: Contractor is solely responsible for all expenses, cloud API costs, and all wire transfer fees shall be borne by Contractor (IBAN DE89370400440532013000).
6. Liability: Contractor shall indemnify, defend, and hold harmless Client for all direct, indirect, and consequential damages.
7. Non-Compete: For 18 months following termination, Contractor shall not provide services to any competing AI or SaaS company.`,
  },
  startup_retainer: {
    id: "startup_retainer",
    label: "Mixed-Risk Startup Monthly Retainer ($3,200)",
    defaultAmountUsd: 3200,
    defaultCurrency: "AED",
    privateTerms: ["Velox Labs Inc.", "Marcus Vance"],
    text: `MONTHLY ENGINEERING RETAINER
Client: Velox Labs Inc. (Marcus Vance, marcus@veloxlabs.example)
Compensation: $3,200 USD per month paid Net 45 from invoice receipt.

1. Term: This Agreement shall automatically renew for successive 6-month terms unless cancelled 60 days prior.
2. Exclusivity: Contractor agrees to an exclusivity period covering all fintech automation tools during the term.
3. Ownership: Intellectual property in deliverables transfers upon receipt of full payment of the corresponding monthly invoice.
4. Termination: Either party may terminate for convenience with 15 days notice; Client pays for all work completed to date.
5. Governing Law: Disputes are subject to binding arbitration held in Delaware.`,
  },
  balanced_milestone: {
    id: "balanced_milestone",
    label: "Balanced Milestone Agreement ($2,500)",
    defaultAmountUsd: 2500,
    defaultCurrency: "EUR",
    privateTerms: ["Harborlight Studio", "Elena Novak"],
    text: `FREELANCE SOFTWARE MILESTONE AGREEMENT
Client: Harborlight Studio (Elena Novak, elena@harborlight.example)
Fee: $2,500 USD split as 30% upfront deposit upon signing, 40% upon staging delivery, and 30% upon final delivery (Net 15).

1. Deliverables: Scoped strictly to Exhibit A (PDF parser CLI and FastAPI endpoint). Up to 2 revision rounds included per milestone.
2. Intellectual Property: Ownership of deliverables assigns to Client strictly upon receipt of full payment.
3. Late Payments: Overdue invoices accrue interest at 1.5% per month and Contractor may suspend work if an invoice is overdue by 7 days.
4. Termination: Client may terminate for convenience by paying for all work completed to date plus a 15% kill fee.
5. Liability: Contractor's aggregate liability is limited to the total fees paid under this Agreement.
6. Disputes: Handled via remote video conference mediation first.`,
  },
};
