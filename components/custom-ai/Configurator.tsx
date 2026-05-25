'use client';

import { useEffect, useMemo, useState, useCallback, type CSSProperties } from 'react';
import { useTranslations } from 'next-intl';
import type { Feature, LocalizedFeature, Locale, CustomAISubmitPayload } from '@/lib/custom-ai/types';
import { localizeFeature, generateProjectReference } from '@/lib/custom-ai/types';
import { computeTotals, formatEuro, withVat, VAT_RATE } from '@/lib/custom-ai/pricing';
import styles from './Configurator.module.css';

interface ConfiguratorProps {
  locale: string;
}

const VOLUME_MIN = 20;
const VOLUME_MAX = 3000;
const VOLUME_DEFAULT = 1500;

type CostType = '' | 'free' | 'charge';
type SubmitStatus = 'idle' | 'submitting' | 'success' | 'error';

interface CostRow {
  label: string;
  value: string;
}

function Star({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill={filled ? 'var(--yellow)' : 'none'} stroke={filled ? 'var(--yellow)' : '#2b3346'} strokeWidth="2">
      <polygon points="12 2 15 9 22 9.5 17 14.5 18.5 21.5 12 17.5 5.5 21.5 7 14.5 2 9.5 9 9" />
    </svg>
  );
}

export default function Configurator({ locale }: ConfiguratorProps) {
  const t = useTranslations('customAI');
  const activeLocale: Locale = locale === 'en' ? 'en' : 'fr';

  const [rawFeatures, setRawFeatures] = useState<Feature[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [volume, setVolume] = useState(VOLUME_DEFAULT);

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterPhase, setFilterPhase] = useState('');
  const [filterType, setFilterType] = useState<CostType>('');

  const [modalOpen, setModalOpen] = useState(false);
  const [reference, setReference] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientCompany, setClientCompany] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<SubmitStatus>('idle');
  const [toast, setToast] = useState<string | null>(null);

  const eur = useCallback((value: number) => formatEuro(value, activeLocale), [activeLocale]);

  // Fetch the catalogue once (locale-independent). Localization is derived below.
  useEffect(() => {
    async function fetchFeatures() {
      try {
        const response = await fetch('/api/custom-ai/features');
        const data = await response.json();
        if (data.success) {
          const list = data.features as Feature[];
          setRawFeatures(list);
          // Default selection: Phase 1 modules + required ones (by id, locale-independent)
          setSelected(
            new Set(list.filter((feature) => feature.phase === 'Phase 1' || feature.required).map((feature) => feature.id))
          );
        } else {
          setLoadError(data.error || 'Failed to load features');
        }
      } catch (error) {
        console.error('Error fetching features:', error);
        setLoadError('Failed to load features');
      } finally {
        setIsLoading(false);
      }
    }
    fetchFeatures();
  }, []);

  // Localized view of the catalogue for the active locale (no re-fetch on locale change)
  const features = useMemo<LocalizedFeature[]>(
    () => rawFeatures.map((feature) => localizeFeature(feature, activeLocale)),
    [rawFeatures, activeLocale]
  );

  // Set preserves first-appearance order, so category/phase ordering follows the catalogue
  const categories = useMemo(() => [...new Set(features.map((feature) => feature.category))], [features]);
  const phases = useMemo(() => [...new Set(features.map((feature) => feature.phase))], [features]);

  const totals = useMemo(() => computeTotals(features, selected, volume), [features, selected, volume]);

  const selectedFeatures = useMemo(
    () => features.filter((feature) => selected.has(feature.id)),
    [features, selected]
  );

  function toggleFeature(feature: LocalizedFeature) {
    if (feature.required) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(feature.id)) next.delete(feature.id);
      else next.add(feature.id);
      return next;
    });
  }

  function applyPreset(preset: 'phase1' | 'phase12' | 'all' | 'reset') {
    const matchers: Record<typeof preset, (f: LocalizedFeature) => boolean> = {
      phase1: (f) => f.phase === 'Phase 1' || f.required,
      phase12: (f) => f.phase === 'Phase 1' || f.phase === 'Phase 2' || f.required,
      all: () => true,
      reset: (f) => f.required,
    };
    const matcher = matchers[preset];
    setSelected(new Set(features.filter((f) => matcher(f) || f.required).map((f) => f.id)));
  }

  function monthLabel(feature: LocalizedFeature): string {
    if (feature.fixedMonthly > 0) return t('monthly.socle', { amount: feature.fixedMonthly });
    if (feature.perRequest > 0) {
      const formatted = feature.perRequest.toFixed(2).replace('.', activeLocale === 'en' ? '.' : ',');
      return t('monthly.perRequest', { amount: formatted });
    }
    return t('monthly.free');
  }

  // Filtered + grouped features for display
  const groups = useMemo(() => {
    const query = search.toLowerCase().trim();
    return categories
      .filter((category) => !filterCategory || filterCategory === category)
      .map((category) => {
        const items = features.filter(
          (feature) =>
            feature.category === category &&
            (!filterPhase || feature.phase === filterPhase) &&
            (!filterType ||
              (filterType === 'free'
                ? feature.perRequest === 0 && feature.fixedMonthly === 0
                : feature.perRequest > 0 || feature.fixedMonthly > 0)) &&
            (!query || `${feature.name}${feature.description}`.toLowerCase().includes(query))
        );
        return { category, items };
      })
      .filter((group) => group.items.length > 0);
  }, [categories, features, search, filterCategory, filterPhase, filterType]);

  const visibleCount = useMemo(
    () => groups.reduce((sum, group) => sum + group.items.length, 0),
    [groups]
  );

  function buildPayload(): CustomAISubmitPayload {
    return {
      reference,
      locale: activeLocale,
      client: {
        name: clientName.trim(),
        company: clientCompany.trim(),
        email: clientEmail.trim(),
        phone: clientPhone.trim(),
      },
      volume,
      totalDev: totals.dev,
      totalMonthly: Math.round(totals.monthly),
      fixedMonthly: totals.fixed,
      perRequest: Number(totals.perRequest.toFixed(3)),
      features: selectedFeatures.map((feature) => ({
        id: feature.id,
        name: feature.name,
        phase: feature.phase,
        dev: feature.dev,
      })),
    };
  }

  function openModal() {
    setReference(generateProjectReference());
    setShowErrors(false);
    setSubmitStatus('idle');
    setModalOpen(true);
  }

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 2200);
  }

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail.trim());
  const isFormValid = clientName.trim().length > 0 && isEmailValid && clientPhone.trim().length > 0;

  function buildTextRecap(payload: CustomAISubmitPayload): string {
    const lines = payload.features.map((feature) => `- ${feature.name} (${eur(feature.dev)} € HT)`).join('\n');
    return `${t('recapText.project')} ${payload.reference}
${t('recapText.client')}: ${payload.client.name}${payload.client.company ? ` — ${payload.client.company}` : ''}
${t('recapText.contact')}: ${payload.client.email} / ${payload.client.phone}
${t('recapText.volume')}: ${payload.volume} ${t('volume.unit')}

${t('recapText.modules')}:
${lines}

${t('recapText.dev')}: ${eur(payload.totalDev)} € HT — ${eur(withVat(payload.totalDev))} € TTC
${t('recapText.monthly')}: ${eur(payload.totalMonthly)} € HT/${t('recapText.month')} — ${eur(withVat(payload.totalMonthly))} € TTC/${t('recapText.month')}`;
  }

  function handleCopy() {
    const text = buildTextRecap(buildPayload());
    navigator.clipboard
      .writeText(text)
      .then(() => showToast(t('toast.copied')))
      .catch(() => showToast(t('toast.copyError')));
  }

  function handleDownload() {
    const payload = buildPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${payload.reference}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    showToast(t('toast.downloaded'));
  }

  async function handleSend() {
    setShowErrors(true);
    if (!isFormValid) return;

    setSubmitStatus('submitting');
    try {
      const response = await fetch('/api/custom-ai/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload()),
      });
      const data = await response.json();
      if (data.success) {
        setSubmitStatus('success');
        showToast(t('toast.sent'));
      } else {
        setSubmitStatus('error');
      }
    } catch (error) {
      console.error('Error sending selection:', error);
      setSubmitStatus('error');
    }
  }

  const sliderStyle = {
    '--p': `${((volume - VOLUME_MIN) / (VOLUME_MAX - VOLUME_MIN)) * 100}%`,
  } as CSSProperties;

  const costRows = (t.raw('costDetail.rows') as CostRow[]) || [];

  return (
    <div className={styles.page}>
      <div className={styles.wrap}>
        <div className={styles.hero}>
          <div className={styles.pill}>
            <span className={styles.dot} />
            {t('pill')}
          </div>
          <h1>{t('title')}</h1>
          <p>{t('subtitle')}</p>
        </div>

        <div className={styles.search}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.3-4.3" />
          </svg>
          <input
            type="text"
            placeholder={t('searchPlaceholder')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <div className={styles.filters}>
          <div className={styles.field}>
            <label>{t('filters.category')}</label>
            <div className={styles.sel}>
              <select value={filterCategory} onChange={(event) => setFilterCategory(event.target.value)}>
                <option value="">{t('filters.allCategories')}</option>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className={styles.field}>
            <label>{t('filters.phase')}</label>
            <div className={styles.sel}>
              <select value={filterPhase} onChange={(event) => setFilterPhase(event.target.value)}>
                <option value="">{t('filters.allPhases')}</option>
                {phases.map((phase) => (
                  <option key={phase} value={phase}>
                    {phase}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className={styles.field}>
            <label>{t('filters.costType')}</label>
            <div className={styles.sel}>
              <select value={filterType} onChange={(event) => setFilterType(event.target.value as CostType)}>
                <option value="">{t('filters.allTypes')}</option>
                <option value="free">{t('filters.noMonthly')}</option>
                <option value="charge">{t('filters.withApi')}</option>
              </select>
            </div>
          </div>
        </div>

        <div className={styles.volcard}>
          <div className={styles.vtop}>
            <div className={styles.vlabel}>
              {t('volume.label')}
              <b>{t('volume.hint')}</b>
            </div>
            <div className={styles.vval}>
              <span>{volume}</span> <small>{t('volume.unit')}</small>
            </div>
          </div>
          <input
            className={styles.slider}
            type="range"
            min={VOLUME_MIN}
            max={VOLUME_MAX}
            step={10}
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
            style={sliderStyle}
          />
          <div className={styles.vscale}>
            <span>20</span>
            <span>1000</span>
            <span>2000</span>
            <span>3000</span>
          </div>
        </div>

        <div className={styles.toolbar}>
          <div className={styles.count}>
            <b>{visibleCount}</b> {t('featuresCount')}
          </div>
          <div className={styles.presets}>
            <button className={styles.preset} onClick={() => applyPreset('phase1')}>
              {t('presets.phase1')}
            </button>
            <button className={styles.preset} onClick={() => applyPreset('phase12')}>
              {t('presets.phase12')}
            </button>
            <button className={styles.preset} onClick={() => applyPreset('all')}>
              {t('presets.all')}
            </button>
            <button className={styles.preset} onClick={() => applyPreset('reset')}>
              {t('presets.reset')}
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className={styles.loading}>{t('loading')}</div>
        ) : loadError ? (
          <div className={styles.empty}>{t('loadError')}</div>
        ) : visibleCount === 0 ? (
          <div className={styles.empty}>{t('noResults')}</div>
        ) : (
          groups.map((group) => (
            <div key={group.category} className={styles.group}>
              <div className={styles.groupHead}>
                <h3>{group.category}</h3>
                <div className={styles.line} />
                <span className={styles.gcount}>{group.items.length}</span>
              </div>
              {group.items.map((feature) => {
                const on = selected.has(feature.id);
                const free = feature.perRequest === 0 && feature.fixedMonthly === 0;
                const rowClass = [styles.row, on ? styles.on : '', feature.required ? styles.req : '']
                  .filter(Boolean)
                  .join(' ');
                return (
                  <div
                    key={feature.id}
                    className={rowClass}
                    onClick={() => toggleFeature(feature)}
                    role="button"
                    aria-pressed={on}
                  >
                    <div className={styles.cbox}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3">
                        <path d="M20 6L9 17l-5-5" />
                      </svg>
                    </div>
                    <div className={styles.rMain}>
                      <div className={styles.rTitle}>
                        <span className={styles.name}>{feature.name}</span>
                        {feature.required ? (
                          <span className={`${styles.badge} ${styles.bReq}`}>{t('badges.required')}</span>
                        ) : (
                          <span className={`${styles.badge} ${styles.bPhase}`}>{feature.phase}</span>
                        )}
                        {feature.ai && <span className={`${styles.badge} ${styles.bIa}`}>{t('badges.ai')}</span>}
                        {free && !feature.required && (
                          <span className={`${styles.badge} ${styles.bFree}`}>{t('badges.free')}</span>
                        )}
                        <span className={styles.stars}>
                          {[1, 2, 3, 4, 5].map((index) => (
                            <Star key={index} filled={index <= feature.impact} />
                          ))}
                        </span>
                      </div>
                      <div className={styles.rDesc}>{feature.description}</div>
                    </div>
                    <div className={styles.rPrice}>
                      <div className={styles.rDev}>{eur(feature.dev)} € HT</div>
                      <div className={`${styles.rMonth} ${free ? '' : styles.charge}`}>{monthLabel(feature)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}

        <details className={styles.costnote}>
          <summary>{t('costDetail.title')}</summary>
          <div className={styles.cbody}>
            {t('costDetail.intro')}
            <table>
              <tbody>
                {costRows.map((row, index) => (
                  <tr key={index}>
                    <td>{row.label}</td>
                    <td>{row.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className={styles.src}>{t('costDetail.source')}</div>
          </div>
        </details>

        <footer className={styles.footer}>{t('footer')}</footer>
      </div>

      <div className={styles.summary}>
        <div className={styles.inner}>
          <div className={`${styles.sBlock} ${styles.hideM}`}>
            <span className={styles.lab}>{t('summary.selection')}</span>
            <span className={styles.num}>
              {selected.size}
              <small> {t('summary.modules')}</small>
            </span>
          </div>
          <div className={`${styles.sSep} ${styles.hideM}`} />
          <div className={styles.sBlock}>
            <span className={styles.lab}>{t('summary.development')}</span>
            <span className={`${styles.num} ${styles.blue}`}>
              {eur(totals.dev)} €<small> HT</small>
            </span>
          </div>
          <div className={styles.sSep} />
          <div className={styles.sBlock}>
            <span className={styles.lab}>{t('summary.monthly')}</span>
            <span className={`${styles.num} ${styles.green}`}>
              {eur(totals.monthly)} €<small> HT /{t('recapText.month')}</small>
            </span>
          </div>
          <div className={styles.sSpacer} />
          <button className={styles.cta} onClick={openModal} disabled={selected.size === 0}>
            {t('validate')}
          </button>
        </div>
      </div>

      <div
        className={`${styles.overlay} ${modalOpen ? styles.show : ''}`}
        onClick={(event) => {
          if (event.target === event.currentTarget) setModalOpen(false);
        }}
      >
        <div className={styles.modal}>
          <button className={styles.close} onClick={() => setModalOpen(false)} aria-label="Close">
            ×
          </button>
          <h2>{t('modal.title')}</h2>
          <div className={styles.ref}>{reference}</div>

          {submitStatus === 'success' ? (
            <div className={styles.successBox}>{t('modal.success')}</div>
          ) : (
            <>
              <div className={styles.mgrid}>
                <div className={styles.minput}>
                  <label>{t('modal.name')}</label>
                  <input
                    className={showErrors && clientName.trim() === '' ? styles.invalid : ''}
                    value={clientName}
                    onChange={(event) => setClientName(event.target.value)}
                    placeholder={t('modal.namePlaceholder')}
                  />
                </div>
                <div className={styles.minput}>
                  <label>{t('modal.company')}</label>
                  <input
                    value={clientCompany}
                    onChange={(event) => setClientCompany(event.target.value)}
                    placeholder={t('modal.companyPlaceholder')}
                  />
                </div>
              </div>
              <div className={styles.mgrid}>
                <div className={styles.minput}>
                  <label>{t('modal.email')}</label>
                  <input
                    type="email"
                    className={showErrors && !isEmailValid ? styles.invalid : ''}
                    value={clientEmail}
                    onChange={(event) => setClientEmail(event.target.value)}
                    placeholder={t('modal.emailPlaceholder')}
                  />
                </div>
                <div className={styles.minput}>
                  <label>{t('modal.phone')}</label>
                  <input
                    className={showErrors && clientPhone.trim() === '' ? styles.invalid : ''}
                    value={clientPhone}
                    onChange={(event) => setClientPhone(event.target.value)}
                    placeholder={t('modal.phonePlaceholder')}
                  />
                </div>
              </div>

              <div className={styles.recap}>
                <div className={styles.recapLine}>
                  <span>{t('modal.selectedModules')}</span>
                  <span className={styles.v}>
                    {selected.size} {t('summary.modules')}
                  </span>
                </div>
                <div className={styles.recapLine}>
                  <span>{t('modal.estimatedVolume')}</span>
                  <span className={styles.v}>
                    {volume} {t('volume.unit')}
                  </span>
                </div>
                <div className={styles.mfeatures}>
                  {selectedFeatures.map((feature) => (
                    <div key={feature.id}>
                      • {feature.name} <span style={{ color: 'var(--text-faint)' }}>({eur(feature.dev)} € HT)</span>
                    </div>
                  ))}
                </div>
                <div className={`${styles.recapLine} ${styles.tot}`}>
                  <span>{t('modal.devOneShot')}</span>
                  <span className={`${styles.v} ${styles.blue}`}>{eur(totals.dev)} € HT</span>
                </div>
                <div className={styles.recapLine}>
                  <span>{t('modal.devTtc', { rate: VAT_RATE * 100 })}</span>
                  <span className={styles.v}>{eur(withVat(totals.dev))} € TTC</span>
                </div>
                <div className={`${styles.recapLine} ${styles.tot}`}>
                  <span>{t('summary.monthly')}</span>
                  <span className={`${styles.v} ${styles.green}`}>
                    {eur(totals.monthly)} € HT/{t('recapText.month')}
                  </span>
                </div>
                <div className={styles.recapLine}>
                  <span>{t('modal.monthlyTtc', { rate: VAT_RATE * 100 })}</span>
                  <span className={styles.v}>
                    {eur(withVat(totals.monthly))} € TTC/{t('recapText.month')}
                  </span>
                </div>
              </div>

              {showErrors && !isFormValid && <div className={styles.formError}>{t('modal.formError')}</div>}
              {submitStatus === 'error' && <div className={styles.formError}>{t('modal.sendError')}</div>}

              <div className={styles.mactions}>
                <button className={styles.mbtn} onClick={handleCopy}>
                  {t('modal.copy')}
                </button>
                <button className={styles.mbtn} onClick={handleDownload}>
                  {t('modal.download')}
                </button>
                <button
                  className={`${styles.mbtn} ${styles.primary}`}
                  onClick={handleSend}
                  disabled={submitStatus === 'submitting'}
                >
                  {submitStatus === 'submitting' ? t('modal.sending') : t('modal.send')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className={`${styles.toast} ${toast ? styles.show : ''}`}>{toast}</div>
    </div>
  );
}
