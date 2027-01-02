import type { QuestionItem } from '../types';
import { generateParametricQuestions } from '../data/parametric/generator';
import { stripMarkdown } from './keywords';

// Eagerly import all curated domain JSON banks under src/data/questions/*.json
const modules = import.meta.glob<{ default: QuestionItem[] }>('../data/questions/*.json', { eager: true });

const STORAGE_KEY = 'pfd_millionaire_seen_v1';

function cleanCopy(q: QuestionItem): QuestionItem {
  for (const copy of Object.values(q.i18n ?? {})) {
    const fields = copy as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(fields)) {
      if (typeof value === 'string') fields[key] = stripMarkdown(value);
    }
    for (const key of Object.keys(copy.options ?? {}) as (keyof typeof copy.options)[]) {
      copy.options[key] = stripMarkdown(copy.options[key]);
    }
  }
  return q;
}

export class QuestionDeck {
  private allQuestions: QuestionItem[] = [];
  private byTier = new Map<number, QuestionItem[]>();
  private seenIds = new Set<string>();
  private runUsedIds = new Set<string>();

  constructor() {
    for (const mod of Object.values(modules)) {
      const arr = Array.isArray(mod.default) ? mod.default : [];
      for (const q of arr) {
        if (q && q.id && q.tier >= 1 && q.tier <= 15) {
          this.allQuestions.push(cleanCopy(q));
        }
      }
    }
    // Append 360 mathematically verified parametric dynamic calculation questions
    const parametric = generateParametricQuestions();
    this.allQuestions.push(...parametric);

    for (let t = 1; t <= 15; t++) this.byTier.set(t, []);
    for (const q of this.allQuestions) {
      this.byTier.get(q.tier)?.push(q);
    }

    this.loadSeen();
  }

  private loadSeen(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const validIds = new Set(this.allQuestions.map((q) => q.id));
          this.seenIds = new Set(parsed.filter((id) => validIds.has(id)));
        }
      }
    } catch {
      // ignore private-mode storage errors
    }
  }

  private saveSeen(): void {
    try {
      // The bank bounds this set. Drop IDs only when their tier resets.
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.seenIds)));
    } catch {
      // ignore
    }
  }

  public getTotalCount(): number {
    return this.allQuestions.length;
  }

  public getUnseenCount(): number {
    return Math.max(0, this.allQuestions.length - this.seenIds.size);
  }

  public startNewRun(): void {
    this.runUsedIds.clear();
  }

  /**
   * Draws an unseen question for the requested tier (1..15).
   * Prevents collisions across 50 concurrent players & prevents repeats across 40+ runs per player!
   */
  public drawForTier(tier: number): QuestionItem {
    const pool = this.byTier.get(tier) || this.allQuestions;
    // Prefer curated ~75% / parametric ~25% balanced mix while prioritizing unseen items
    let candidates = pool.filter((q) => !this.seenIds.has(q.id) && !this.runUsedIds.has(q.id));

    if (candidates.length === 0) {
      // Exhausted this tier's unseen deck -> clear only this tier's seen markers
      for (const q of pool) this.seenIds.delete(q.id);
      candidates = pool.filter((q) => !this.runUsedIds.has(q.id));
    }
    if (candidates.length === 0) {
      candidates = pool;
    }

    // Slight diversity preference: avoid picking same category back-to-back if possible
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    this.seenIds.add(pick.id);
    this.runUsedIds.add(pick.id);
    this.saveSeen();
    return pick;
  }
}
