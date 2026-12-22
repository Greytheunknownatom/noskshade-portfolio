// LEARN (Autopilot, a person to follow up with): a form application lands in a pile; a short note to a real
// person gets read. For each job, Autopilot looks for a named person in the job post itself ("You'll report to
// Ada Obi, Head of Design"). The server can't read LinkedIn, so when the post names nobody it gives you one-tap
// LinkedIn searches for the right people at that company, and you pick the person. It never guesses an email.
// Plain functions, no network, so the tests can check every rule.

export interface JobContact { name: string; title: string; from: 'the job post' }

const NAME = "([A-Z][a-z]+(?:[-'][A-Z]?[a-z]+)?(?: [A-Z][a-z]+(?:[-'][A-Z]?[a-z]+)?){1,2})";
const TITLE = '((?:our |the )?(?:(?:Senior |Lead |Principal |Staff |Founding )?(?:Head of [A-Z][\\w ]{2,24}|VP,? [A-Z][\\w ]{2,24}|Director of [A-Z][\\w ]{2,24}|(?:Design|Product|Engineering|Creative|Brand|UX|Talent) (?:Lead|Manager|Director)|Design Lead|Hiring Manager|Recruiter|Talent Partner|CEO|CTO|CPO|Co-?founder|Founder)))';
const PATTERNS: RegExp[] = [
  // "report to Ada Obi, our Head of Design" / "work closely with Ada Obi (Design Lead)"
  new RegExp(`(?:report(?:ing|s)? (?:directly )?to|work(?:ing)? (?:closely |directly )?with|hiring manager(?: is|:)?|reach out to|questions\\?? (?:email|contact)|led by|join)\\s+${NAME}\\s*[,(–-]\\s*${TITLE}`),
  // "Ada Obi, Head of Design, will ..." / "Ada Obi (Head of Design)"
  new RegExp(`${NAME}\\s*[,(–-]\\s*${TITLE}[),]`),
  // "our Head of Design, Ada Obi"
  new RegExp(`${TITLE},?\\s+${NAME}\\b`),
];
const NOT_A_NAME = /^(The|Our|You|We|Your|This|Remote|Senior|Lead|Product|Design|Head|About|Apply|Join|Please|Hiring|Team|Company)\b/;

/** A named person the job post itself mentions, with their title, or null. */
export function contactInPost(text: unknown): JobContact | null {
  const t = String(text || '').replace(/\s+/g, ' ').slice(0, 6000);
  for (const [i, rx] of PATTERNS.entries()) {
    const m = rx.exec(t);
    if (!m) continue;
    const [name, title] = i === 2 ? [m[2], m[1]] : [m[1], m[2]];
    if (!name || NOT_A_NAME.test(name)) continue;
    return { name: name.trim(), title: title.replace(/^(our|the) /i, '').trim(), from: 'the job post' };
  }
  return null;
}

/** One-tap searches for the people who'd read your note: LinkedIn people search and X, by company. */
export function peopleSearches(company: unknown, who: 'job' | 'founder' = 'job'): { label: string; url: string }[] {
  const co = String(company || '').replace(/[^\p{L}\p{N} .&'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!co) return [];
  const li = (q: string) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(q)}`;
  if (who === 'founder') return [
    { label: 'Founder on LinkedIn', url: li(`${co} founder`) },
    { label: 'Founder on X', url: `https://x.com/search?q=${encodeURIComponent(`${co} founder`)}&f=user` },
  ];
  return [
    { label: 'Design lead on LinkedIn', url: li(`${co} head of design OR design lead OR design manager`) },
    { label: 'Recruiter on LinkedIn', url: li(`${co} recruiter OR talent`) },
  ];
}

/** The 3-line note to send the person after you apply: the role, why you fit (your closest case study), the link. */
export function followUpNote(o: { title: string; company: string; contactName?: string; caseTitle?: string; caseUrl?: string; siteUrl: string; firstName: string }): string {
  const hi = o.contactName ? `Hi ${o.contactName.split(' ')[0]},` : 'Hi,';
  const role = o.title || 'the design role';
  const work = o.caseTitle && o.caseUrl ? `My closest work to it is ${o.caseTitle}: ${o.caseUrl}` : `My work is here: ${o.siteUrl}`;
  return [
    `${hi} I've just applied for the ${role} role at ${o.company || 'your team'} and wanted to say hello directly.`,
    work,
    `Happy to walk you through it whenever suits. Thanks, ${o.firstName}`,
  ].join('\n');
}
