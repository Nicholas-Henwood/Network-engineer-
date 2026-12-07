/**
 * Content checks. `npm run content:check` runs this file before every build:
 * any problem here stops the build with a readable message.
 */
import { describe, expect, it } from 'vitest';
import { compileCodex } from '../build/vite-plugin-codex';
import { content } from './index';
import { sampleCodexSource, sampleMission, sampleQuiz } from './schema/fixtures';
import { objectiveCoverage, validateContent, type ContentBundle } from './schema/validate';

function bundleWithSamples(overrides: Partial<ContentBundle> = {}): ContentBundle {
  const page = compileCodex(sampleCodexSource);
  return {
    ...content,
    missions: [...content.missions, sampleMission],
    quiz: [...content.quiz, ...sampleQuiz],
    codex: [...content.codex, { path: 'sample.md', ...page }],
    ...overrides,
  };
}

describe('shipped content', () => {
  const result = validateContent(content);

  it('has no problems', () => {
    expect(result.issues).toEqual([]);
  });

  it('prints the objective coverage report', () => {
    expect(result.content).not.toBeNull();
    if (!result.content) return;
    const rows = objectiveCoverage(result.content);
    expect(rows).toHaveLength(content.objectives.objectives.length);
    const uncovered = rows.filter((r) => r.missions.length === 0).map((r) => r.id);
    console.info(
      `Objective coverage: ${rows.length - uncovered.length}/${rows.length} objectives have a mission.` +
        (uncovered.length ? ` Not yet covered: ${uncovered.join(', ')}` : ''),
    );
  });

  it('has five domains whose weights add up to 100', () => {
    expect(content.objectives.domains.reduce((s, d) => s + d.weight, 0)).toBe(100);
  });
});

describe('validator catches broken content', () => {
  it('accepts the sample content', () => {
    expect(validateContent(bundleWithSamples()).issues).toEqual([]);
  });

  it('rejects an unknown objective ID', () => {
    const bad = { ...sampleMission, objectives: ['9.9'] };
    const { issues } = validateContent(bundleWithSamples({ missions: [bad] }));
    expect(issues.join('\n')).toMatch(/objectives/);
  });

  it('rejects an objective that is valid in form but not in the map', () => {
    const bad = { ...sampleMission, objectives: ['5.9'] };
    const { issues } = validateContent(bundleWithSamples({ missions: [bad] }));
    expect(issues.join('\n')).toMatch(/unknown objective 5\.9/);
  });

  it('rejects a mission without sources', () => {
    const bad = { ...sampleMission, sources: [] };
    const { issues } = validateContent(bundleWithSamples({ missions: [bad] }));
    expect(issues.join('\n')).toMatch(/sources/);
  });

  it('rejects a missing codex page or quiz item', () => {
    const bad = { ...sampleMission, codex: 'nope', quiz: ['q.sample.1', 'q.missing'] };
    const { issues } = validateContent(bundleWithSamples({ missions: [bad] }));
    expect(issues.join('\n')).toMatch(/unknown codex page "nope"/);
    expect(issues.join('\n')).toMatch(/unknown quiz item "q.missing"/);
  });

  it('rejects checks that point at devices or ports that do not exist', () => {
    const bad = {
      ...sampleMission,
      checks: [
        { ...sampleMission.checks[0]!, device: 'ghost' } as (typeof sampleMission.checks)[number],
        {
          ...sampleMission.checks[1]!,
          port: 'srv-02:eth9',
        } as (typeof sampleMission.checks)[number],
      ],
    };
    const { issues } = validateContent(bundleWithSamples({ missions: [bad] }));
    expect(issues.join('\n')).toMatch(/unknown device "ghost"/);
    expect(issues.join('\n')).toMatch(/has no port "eth9"/);
  });

  it('rejects a check without exactly three hints', () => {
    const check = {
      ...sampleMission.checks[0]!,
      hints: ['only one'],
    } as unknown as (typeof sampleMission.checks)[number];
    const bad = { ...sampleMission, checks: [check] };
    const { issues } = validateContent(bundleWithSamples({ missions: [bad] }));
    expect(issues.join('\n')).toMatch(/hints/);
  });

  it('rejects a codex page over 400 words', () => {
    const long = sampleCodexSource + 'word '.repeat(450);
    const page = compileCodex(long);
    const { issues } = validateContent(
      bundleWithSamples({ codex: [{ path: 'long.md', ...page }] }),
    );
    expect(issues.join('\n')).toMatch(/over the 400-word limit/);
  });

  it('rejects a codex page without sources', () => {
    const page = compileCodex(
      sampleCodexSource.replace(/sources:[\s\S]*?verify: true\n/, 'sources: []\n'),
    );
    const { issues } = validateContent(
      bundleWithSamples({ codex: [{ path: 'nosrc.md', ...page }] }),
    );
    expect(issues.join('\n')).toMatch(/codex nosrc\.md: sources/);
  });

  it('rejects a quiz item whose answer is not an option', () => {
    const bad = { ...sampleQuiz[0]!, answer: 'z' };
    const { issues } = validateContent(bundleWithSamples({ quiz: [bad, sampleQuiz[1]!] }));
    expect(issues.join('\n')).toMatch(/answer z is not an option/);
  });

  it('rejects an unknown cast member in a briefing', () => {
    const bad = { ...sampleMission, briefing: { ...sampleMission.briefing, from: 'stranger' } };
    const { issues } = validateContent(bundleWithSamples({ missions: [bad] }));
    expect(issues.join('\n')).toMatch(/unknown cast member "stranger"/);
  });

  it('rejects scoring weights that do not add up to 100', () => {
    const { issues } = validateContent(
      bundleWithSamples({
        scoring: {
          weights: { core: 70, quiz: 20, tidiness: 20 },
          hintPenalty: [1, 2, 3],
          mastery: 80,
        },
      }),
    );
    expect(issues.join('\n')).toMatch(/add up to 100/);
  });
});

describe('codex compiler', () => {
  it('splits front matter, renders HTML and counts words', () => {
    const page = compileCodex(sampleCodexSource);
    expect(page.frontMatter).toMatchObject({ id: 'sample-racking', objectives: ['2.4'] });
    expect(page.html).toContain('<p>');
    // "A rack unit is a fixed height. Count units from the bottom of the rack." = 15 words
    expect(page.wordCount).toBe(15);
  });

  it('escapes raw HTML in the body', () => {
    const page = compileCodex('---\nid: x\n---\n<script>alert(1)</script>');
    expect(page.html).not.toContain('<script>');
  });
});
