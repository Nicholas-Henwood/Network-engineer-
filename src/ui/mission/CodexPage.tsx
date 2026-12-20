/**
 * One codex page: our own diagram, the page itself, further study and the sources.
 * Both the HTML and the SVG are compiled from files in /content at build time.
 */
import { useT } from '../../i18n';
import type { CodexEntry } from '../../game/codex';

export function CodexPage({ entry }: { entry: CodexEntry }) {
  const t = useT();
  const { meta } = entry;
  return (
    <article
      className="codex space-y-3 text-sm leading-relaxed text-slate-200"
      data-testid="codex-page"
    >
      <h3 className="text-base font-semibold text-white">{meta.title}</h3>
      {entry.diagram && (
        <figure
          className="codex-diagram overflow-x-auto rounded-lg bg-white p-2"
          // Our own SVG file from content/codex/diagrams, inlined at build time.
          dangerouslySetInnerHTML={{ __html: entry.diagram }}
        />
      )}
      <div
        className="codex-body space-y-2"
        // Compiled at build time from our own Markdown in content/codex.
        dangerouslySetInnerHTML={{ __html: entry.html }}
      />
      {meta.furtherStudy && meta.furtherStudy.length > 0 && (
        <section>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('tablet.furtherStudy')}
          </h4>
          <ul className="list-disc pl-5">
            {meta.furtherStudy.map((f) => (
              <li key={f.url}>
                <a className="text-sky-300 underline" href={f.url} target="_blank" rel="noreferrer">
                  {f.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          {t('mission.sources')}
        </h4>
        <ul className="text-xs text-slate-400">
          {meta.sources.map((s) => (
            <li key={s.ref}>{s.ref}</li>
          ))}
        </ul>
      </section>
    </article>
  );
}
